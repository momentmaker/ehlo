import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../settings/store';
import { draftWith, GMAIL, WORK } from '../testing/fixtures';
import { memoryArea } from '../testing/memory-area';
import type { SendPayload, SendResult } from '../types';
import { createRouter } from './router';

const OTHER = { ...WORK, id: 'id-other', gmailAccount: 'other@gmail.com' };

function setup() {
  const store = createStore(
    memoryArea({ identities: [WORK, OTHER], resendApiKey: 're_secret_key' }),
  );
  const send = vi.fn<(payload: SendPayload) => Promise<SendResult>>(async () => ({
    ok: true,
    providerId: 're_1',
  }));
  return { store, send, route: createRouter({ store, send }) };
}

describe('router', () => {
  it('returns only the identities of the requesting Gmail account', async () => {
    const { route } = setup();
    const config = await route({ type: 'ehlo/get-compose-config', gmailAccount: 'ME@gmail.com' });
    expect(config).toEqual({
      identities: [WORK],
      settings: { undoSeconds: 5, blindCopy: true },
      hasApiKey: true,
    });
  });

  it('never includes the API key in the compose config', async () => {
    const { route } = setup();
    const config = await route({ type: 'ehlo/get-compose-config', gmailAccount: GMAIL });
    expect(JSON.stringify(config)).not.toContain('re_secret_key');
  });

  it('answers whether a draft was sent', async () => {
    const { store, route } = setup();
    await store.recordSentDraft('r1');
    expect(await route({ type: 'ehlo/was-draft-sent', draftId: 'r1' })).toBe(true);
    expect(await route({ type: 'ehlo/was-draft-sent', draftId: 'r2' })).toBe(false);
  });

  it('hands a send request to the send handler', async () => {
    const { send, route } = setup();
    const payload: SendPayload = {
      draft: draftWith(),
      identityId: WORK.id,
      gmailAccount: GMAIL,
      reply: null,
      idempotencyKey: 'key-1',
    };
    expect(await route({ type: 'ehlo/send', payload })).toEqual({ ok: true, providerId: 're_1' });
    expect(send).toHaveBeenCalledWith(payload);
  });
});
