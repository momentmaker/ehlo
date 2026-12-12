import { describe, expect, it, vi } from 'vitest';
import type { OutgoingMessage } from '../types';
import { createResendProvider, toResendBody } from './resend';

const MESSAGE: OutgoingMessage = {
  from: 'Me Example <me@example.com>',
  to: ['bob@example.org'],
  cc: [],
  bcc: [],
  replyTo: null,
  subject: 'Hi',
  html: '<p>Hi</p>',
  text: 'Hi',
  headers: {},
  attachments: [],
};

function answering(status: number, body: unknown) {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
}

async function sendWith(fetchFn: typeof fetch) {
  return createResendProvider(fetchFn).send(MESSAGE, 're_key', 'key-1');
}

describe('toResendBody', () => {
  it('omits optional fields that are empty', () => {
    expect(toResendBody(MESSAGE)).toEqual({
      from: 'Me Example <me@example.com>',
      to: ['bob@example.org'],
      subject: 'Hi',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
  });

  it('maps every populated field to its Resend name', () => {
    const body = toResendBody({
      ...MESSAGE,
      cc: ['carol@example.org'],
      bcc: ['me@gmail.com'],
      replyTo: 'help@example.com',
      headers: { 'In-Reply-To': '<a@x>' },
      attachments: [
        { filename: 'a.jpg', contentType: 'image/jpeg', base64: 'AAAA', contentId: 'ii_1' },
        { filename: 'a.pdf', contentType: 'application/pdf', base64: 'BBBB', contentId: null },
      ],
    });
    expect(body).toMatchObject({
      cc: ['carol@example.org'],
      bcc: ['me@gmail.com'],
      reply_to: ['help@example.com'],
      headers: { 'In-Reply-To': '<a@x>' },
      attachments: [
        { filename: 'a.jpg', content: 'AAAA', content_type: 'image/jpeg', content_id: 'ii_1' },
        { filename: 'a.pdf', content: 'BBBB', content_type: 'application/pdf' },
      ],
    });
  });
});

describe('Resend provider', () => {
  it('posts the message with the key and the idempotency key', async () => {
    const fetchFn = answering(200, { id: 're_1' });
    await sendWith(fetchFn);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    const headers = new Headers(init?.headers);
    expect(url).toBe('https://api.resend.com/emails');
    expect(init?.method).toBe('POST');
    expect(headers.get('Authorization')).toBe('Bearer re_key');
    expect(headers.get('Idempotency-Key')).toBe('key-1');
    expect(JSON.parse(String(init?.body))).toEqual(toResendBody(MESSAGE));
  });

  it('returns the provider id on success', async () => {
    expect(await sendWith(answering(200, { id: 're_1' }))).toEqual({
      ok: true,
      providerId: 're_1',
    });
  });

  it('reports a missing key as an auth failure', async () => {
    const result = await sendWith(
      answering(401, { statusCode: 401, name: 'missing_api_key', message: 'Missing API Key' }),
    );
    expect(result).toEqual({ ok: false, kind: 'auth', detail: 'Missing API Key' });
  });

  it('reports an inactive key as an auth failure', async () => {
    const result = await sendWith(
      answering(403, {
        statusCode: 403,
        name: 'restricted_api_key',
        message: 'API key is not active',
      }),
    );
    expect(result).toMatchObject({ ok: false, kind: 'auth' });
  });

  it('reports an unverified domain', async () => {
    const result = await sendWith(
      answering(403, {
        statusCode: 403,
        name: 'validation_error',
        message: 'The example.com domain is not verified. Please, add and verify your domain.',
      }),
    );
    expect(result).toMatchObject({ ok: false, kind: 'domain' });
  });

  it('reports a rate limit', async () => {
    const result = await sendWith(
      answering(429, { statusCode: 429, name: 'rate_limit_exceeded', message: 'Too many' }),
    );
    expect(result).toMatchObject({ ok: false, kind: 'rate_limited' });
  });

  it("passes on Resend's reason for any other rejection", async () => {
    const result = await sendWith(
      answering(422, { statusCode: 422, name: 'validation_error', message: 'Invalid `to`.' }),
    );
    expect(result).toEqual({ ok: false, kind: 'rejected', detail: 'Invalid `to`.' });
  });

  it('treats a server error with a non-JSON body as a retryable network failure', async () => {
    const fetchFn = vi.fn<typeof fetch>(
      async () => new Response('<html>Bad gateway</html>', { status: 502 }),
    );
    expect(await sendWith(fetchFn)).toEqual({
      ok: false,
      kind: 'network',
      detail: 'Resend answered with status 502.',
    });
  });

  it('treats a request that fails outright as a network failure', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await sendWith(fetchFn)).toEqual({
      ok: false,
      kind: 'network',
      detail: 'TypeError: Failed to fetch',
    });
  });

  it('puts a time limit on the request so a hung connection cannot wait forever', async () => {
    const fetchFn = answering(200, { id: 're_1' });
    await sendWith(fetchFn);
    expect(fetchFn.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('treats a success status without an id as uncertain, so it can be retried', async () => {
    expect(await sendWith(answering(200, {}))).toMatchObject({ ok: false, kind: 'network' });
  });

  it('treats a request still in progress under the same key as retryable', async () => {
    const result = await sendWith(
      answering(409, {
        statusCode: 409,
        name: 'concurrent_idempotent_requests',
        message: 'There is another request in progress with the same idempotency key.',
      }),
    );
    expect(result).toMatchObject({ ok: false, kind: 'network' });
  });

  it('treats a reused key with a different body as a rejection', async () => {
    const result = await sendWith(
      answering(409, {
        statusCode: 409,
        name: 'invalid_idempotent_request',
        message: 'This idempotency key has been used with a different request body.',
      }),
    );
    expect(result).toMatchObject({ ok: false, kind: 'rejected' });
  });
});
