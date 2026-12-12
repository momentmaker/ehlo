import { describe, expect, it, vi } from 'vitest';
import { createAttachmentFetcher } from './attachments';

const REF = { filename: 'a.pdf', url: 'https://mail.google.com/mail/u/0/?view=att&attid=0.1' };

function answering(response: Partial<Response>) {
  return vi.fn<typeof fetch>(async () => response as Response);
}

function pdfResponse(overrides: Partial<Response> = {}): Partial<Response> {
  return {
    ok: true,
    status: 200,
    url: 'https://mail-attachment.googleusercontent.com/attachment/u/0/',
    headers: new Headers({ 'content-type': 'application/pdf; name="a.pdf"' }),
    arrayBuffer: async () => new TextEncoder().encode('ehlo').buffer as ArrayBuffer,
    ...overrides,
  };
}

describe('attachment fetcher', () => {
  it('downloads the file with the session and encodes it', async () => {
    const fetchFn = answering(pdfResponse());
    const attachment = await createAttachmentFetcher(fetchFn)(REF);
    expect(fetchFn).toHaveBeenCalledWith(REF.url, { credentials: 'include' });
    expect(attachment).toEqual({
      filename: 'a.pdf',
      contentType: 'application/pdf',
      base64: 'ZWhsbw==',
      contentId: null,
    });
  });

  it('falls back to a generic content type', async () => {
    const fetchFn = answering(pdfResponse({ headers: new Headers() }));
    const attachment = await createAttachmentFetcher(fetchFn)(REF);
    expect(attachment.contentType).toBe('application/octet-stream');
  });

  it('refuses a URL that is not on Gmail, without fetching it', async () => {
    const fetchFn = answering(pdfResponse());
    const fetchAttachment = createAttachmentFetcher(fetchFn);
    await expect(
      fetchAttachment({ filename: 'x', url: 'https://evil.example/steal' }),
    ).rejects.toThrow('outside Gmail');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('refuses a malformed URL', async () => {
    const fetchAttachment = createAttachmentFetcher(answering(pdfResponse()));
    await expect(fetchAttachment({ filename: 'x', url: 'not a url' })).rejects.toThrow();
  });

  it('fails when Gmail answers with an error status', async () => {
    const fetchAttachment = createAttachmentFetcher(
      answering(pdfResponse({ ok: false, status: 404 })),
    );
    await expect(fetchAttachment(REF)).rejects.toThrow('404');
  });

  it('fails when Gmail redirects to its sign-in page', async () => {
    const fetchAttachment = createAttachmentFetcher(
      answering(pdfResponse({ url: 'https://accounts.google.com/ServiceLogin?x=1' })),
    );
    await expect(fetchAttachment(REF)).rejects.toThrow('sign in');
  });
});
