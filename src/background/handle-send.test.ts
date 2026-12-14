import { describe, expect, it, vi } from 'vitest';
import { MAX_ATTACHMENT_BYTES } from '../message/size';
import type { Provider } from '../providers/provider';
import { createStore } from '../settings/store';
import { CONNECTION, draftWith, GMAIL, WORK } from '../testing/fixtures';
import { memoryArea } from '../testing/memory-area';
import type { AttachmentRef, Draft, OutgoingAttachment, SendPayload } from '../types';
import { handleSend } from './handle-send';

const OVERSIZED = 'A'.repeat(Math.ceil((MAX_ATTACHMENT_BYTES + 3) / 3) * 4);

function setup() {
  const store = createStore(
    memoryArea({
      identities: [WORK],
      connections: [CONNECTION],
      settings: { undoSeconds: 5, blindCopy: true },
    }),
  );
  const send = vi.fn<Provider['send']>(async () => ({ ok: true, providerId: 're_1' }));
  const providerFor = vi.fn(() => ({ send }));
  const fetchAttachment = vi.fn<(ref: AttachmentRef) => Promise<OutgoingAttachment>>(
    async (ref) => ({
      filename: ref.filename,
      contentType: 'application/pdf',
      base64: 'AAAA',
      contentId: null,
    }),
  );
  return {
    store,
    send,
    providerFor,
    fetchAttachment,
    deps: { store, providerFor, fetchAttachment },
  };
}

function payloadFor(draft: Draft = draftWith(), gmailAccount = GMAIL): SendPayload {
  return { draft, identityId: WORK.id, gmailAccount, reply: null, idempotencyKey: 'key-1' };
}

describe('handleSend', () => {
  it('sends the assembled message with the stored key and the idempotency key', async () => {
    const { send, deps } = setup();
    const result = await handleSend(payloadFor(), deps);
    expect(result).toEqual({ ok: true, providerId: 're_1' });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ from: 'Me Example <me@example.com>', bcc: ['me+ehlo@gmail.com'] }),
      CONNECTION.apiKey,
      'key-1',
    );
  });

  it('downloads each attachment and includes it', async () => {
    const { send, deps } = setup();
    const draft = draftWith({
      attachments: [{ filename: 'a.pdf', url: 'https://mail.google.com/mail/u/0/?view=att' }],
    });
    await handleSend(payloadFor(draft), deps);
    expect(send.mock.calls[0]?.[0].attachments).toEqual([
      { filename: 'a.pdf', contentType: 'application/pdf', base64: 'AAAA', contentId: null },
    ]);
  });

  it('omits the blind copy when the setting is off', async () => {
    const { store, send, deps } = setup();
    await store.saveSettings({ undoSeconds: 5, blindCopy: false });
    await handleSend(payloadFor(), deps);
    expect(send.mock.calls[0]?.[0].bcc).toEqual([]);
  });

  it('records the draft as sent on success', async () => {
    const { store, deps } = setup();
    await handleSend(payloadFor(), deps);
    expect(await store.wasDraftSent('r1')).toBe(true);
  });

  it('does not record the draft when the provider fails', async () => {
    const { store, send, deps } = setup();
    send.mockResolvedValueOnce({ ok: false, kind: 'auth', detail: 'nope' });
    expect(await handleSend(payloadFor(), deps)).toMatchObject({ ok: false, kind: 'auth' });
    expect(await store.wasDraftSent('r1')).toBe(false);
  });

  it('refuses an identity that belongs to another Gmail account', async () => {
    const { send, deps } = setup();
    const result = await handleSend(payloadFor(draftWith(), 'other@gmail.com'), deps);
    expect(result).toMatchObject({ ok: false, kind: 'not_configured' });
    expect(send).not.toHaveBeenCalled();
  });

  it('refuses to send when the address has no connection', async () => {
    const { store, send, deps } = setup();
    await store.saveConnections([]);
    expect(await handleSend(payloadFor(), deps)).toMatchObject({ kind: 'not_configured' });
    expect(send).not.toHaveBeenCalled();
  });

  it('refuses to send when the connection has no key', async () => {
    const { store, send, deps } = setup();
    await store.saveConnections([{ ...CONNECTION, apiKey: '' }]);
    expect(await handleSend(payloadFor(), deps)).toMatchObject({ kind: 'not_configured' });
    expect(send).not.toHaveBeenCalled();
  });

  it("uses the key of the address's own connection", async () => {
    const { store, send, providerFor, deps } = setup();
    await store.saveConnections([{ ...CONNECTION, id: 'c0', apiKey: 're_other' }, CONNECTION]);
    await handleSend(payloadFor(), deps);
    expect(send.mock.calls[0]?.[1]).toBe(CONNECTION.apiKey);
    expect(providerFor).toHaveBeenCalledWith('resend');
  });

  it("never falls back to another connection's key", async () => {
    const { store, send, deps } = setup();
    await store.saveConnections([{ ...CONNECTION, id: 'c0', apiKey: 're_other' }]);
    expect(await handleSend(payloadFor(), deps)).toMatchObject({ kind: 'not_configured' });
    expect(send).not.toHaveBeenCalled();
  });

  it('reports a failed attachment download without sending', async () => {
    const { send, fetchAttachment, deps } = setup();
    fetchAttachment.mockRejectedValueOnce(new Error('Gmail answered 404 for a.pdf'));
    const draft = draftWith({
      attachments: [{ filename: 'a.pdf', url: 'https://mail.google.com/x' }],
    });
    expect(await handleSend(payloadFor(draft), deps)).toEqual({
      ok: false,
      kind: 'attachment_read',
      detail: 'Gmail answered 404 for a.pdf',
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('refuses attachments over 25 MB without sending', async () => {
    const { send, fetchAttachment, deps } = setup();
    fetchAttachment.mockResolvedValueOnce({
      filename: 'big.bin',
      contentType: 'application/octet-stream',
      base64: OVERSIZED,
      contentId: null,
    });
    const draft = draftWith({
      attachments: [{ filename: 'big.bin', url: 'https://mail.google.com/x' }],
    });
    expect(await handleSend(payloadFor(draft), deps)).toMatchObject({ kind: 'too_large' });
    expect(send).not.toHaveBeenCalled();
  });

  it('counts inline images toward the 25 MB limit', async () => {
    const { deps } = setup();
    const draft = draftWith({
      bodyHtml: '<img src="blob:https://mail.google.com/abc">',
      inlineImages: [
        {
          contentId: 'ii_1',
          blobUrl: 'blob:https://mail.google.com/abc',
          filename: 'big.jpg',
          contentType: 'image/jpeg',
          base64: OVERSIZED,
        },
      ],
    });
    expect(await handleSend(payloadFor(draft), deps)).toMatchObject({ kind: 'too_large' });
  });

  it('reports a draft that cannot be assembled without sending', async () => {
    const { send, deps } = setup();
    const draft = draftWith({ bodyHtml: '<img src="blob:https://mail.google.com/missing">' });
    expect(await handleSend(payloadFor(draft), deps)).toMatchObject({ kind: 'invalid_draft' });
    expect(send).not.toHaveBeenCalled();
  });
});
