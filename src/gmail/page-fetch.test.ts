import { describe, expect, it, vi } from 'vitest';
import { createPageFetcher } from './page-fetch';

const URL_IN_GMAIL = 'https://mail.google.com/mail/u/0/?view=om';

function answering(response: Partial<Response>) {
  return vi.fn<typeof fetch>(async () => response as Response);
}

function okResponse(overrides: Partial<Response> = {}): Partial<Response> {
  return {
    ok: true,
    status: 200,
    url: URL_IN_GMAIL,
    headers: new Headers({ 'content-type': 'Image/PNG; charset=binary' }),
    text: async () => 'page text',
    arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer as ArrayBuffer,
    ...overrides,
  };
}

describe('page fetcher', () => {
  it('fetches with the session and a time limit', async () => {
    const fetchFn = answering(okResponse());
    await createPageFetcher(fetchFn).text(URL_IN_GMAIL);
    expect(fetchFn).toHaveBeenCalledWith(URL_IN_GMAIL, {
      credentials: 'include',
      signal: expect.any(AbortSignal),
    });
  });

  it('returns text', async () => {
    expect(await createPageFetcher(answering(okResponse())).text(URL_IN_GMAIL)).toBe('page text');
  });

  it('returns bytes with a bare, lower-case content type', async () => {
    const fetched = await createPageFetcher(answering(okResponse())).bytes(URL_IN_GMAIL);
    expect([...fetched.bytes]).toEqual([1, 2, 3]);
    expect(fetched.contentType).toBe('image/png');
  });

  it('reports an empty content type when Gmail declares none', async () => {
    const fetchFn = answering(okResponse({ headers: new Headers() }));
    expect((await createPageFetcher(fetchFn).bytes(URL_IN_GMAIL)).contentType).toBe('');
  });

  it('fails when Gmail redirects to the sign-in page', async () => {
    const fetchFn = answering(okResponse({ url: 'https://accounts.google.com/ServiceLogin' }));
    await expect(createPageFetcher(fetchFn).text(URL_IN_GMAIL)).rejects.toThrow('sign in');
  });

  it('fails on an error status', async () => {
    const fetchFn = answering(okResponse({ ok: false, status: 404 }));
    await expect(createPageFetcher(fetchFn).bytes(URL_IN_GMAIL)).rejects.toThrow('404');
  });
});
