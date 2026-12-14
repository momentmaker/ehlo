import { describe, expect, it, vi } from 'vitest';
import { createTxtLookup } from './dns-google';

function answering(status: number, body: unknown) {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
}

describe('createTxtLookup', () => {
  it('asks the DNS service for the TXT records of a name', async () => {
    const fetchFn = answering(200, {
      Status: 0,
      Answer: [{ type: 16, data: 'v=DMARC1; p=none;' }],
    });
    expect(await createTxtLookup(fetchFn)('_dmarc.example.com')).toEqual(['v=DMARC1; p=none;']);
    expect(String(fetchFn.mock.calls[0]?.[0])).toBe(
      'https://dns.google/resolve?name=_dmarc.example.com&type=TXT',
    );
  });

  it('sends nothing but the name', async () => {
    const fetchFn = answering(200, { Status: 3 });
    await createTxtLookup(fetchFn)('send.example.com');
    const init = fetchFn.mock.calls[0]?.[1];
    expect(init?.method ?? 'GET').toBe('GET');
    expect(init?.body).toBeUndefined();
    expect(init?.headers).toBeUndefined();
  });

  it('has no answer when the service replies with something else', async () => {
    expect(await createTxtLookup(answering(200, { hello: 'world' }))('x.example.com')).toBeNull();
  });

  it('fails when the service answers with an error status', async () => {
    await expect(createTxtLookup(answering(503, {}))('x.example.com')).rejects.toThrow('503');
  });

  it('fails when the service cannot be reached', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(createTxtLookup(fetchFn)('x.example.com')).rejects.toThrow('Failed to fetch');
  });

  it('fails when the reply is not JSON', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => new Response('<html>', { status: 200 }));
    await expect(createTxtLookup(fetchFn)('x.example.com')).rejects.toThrow();
  });

  it('never accepts an answer from the browser cache, so a record just added is seen', async () => {
    const fetchFn = answering(200, { Status: 3 });
    await createTxtLookup(fetchFn)('_dmarc.example.com');
    expect(fetchFn.mock.calls[0]?.[1]?.cache).toBe('no-store');
  });
});
