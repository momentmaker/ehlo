import type { OutgoingMessage, SendResult } from '../types';
import type { Provider } from './provider';

const ENDPOINT = 'https://api.resend.com/emails';
const REQUEST_TIMEOUT_MS = 120_000;
const AUTH_ERROR_NAMES = new Set(['missing_api_key', 'invalid_api_key', 'restricted_api_key']);

export function toResendBody(message: OutgoingMessage): Record<string, unknown> {
  const body: Record<string, unknown> = {
    from: message.from,
    to: message.to,
    subject: message.subject,
    html: message.html,
    text: message.text,
  };
  if (message.cc.length > 0) body.cc = message.cc;
  if (message.bcc.length > 0) body.bcc = message.bcc;
  if (message.replyTo !== null) body.reply_to = [message.replyTo];
  if (Object.keys(message.headers).length > 0) body.headers = message.headers;
  if (message.attachments.length > 0) {
    body.attachments = message.attachments.map((attachment) => ({
      filename: attachment.filename,
      content: attachment.base64,
      content_type: attachment.contentType,
      ...(attachment.contentId === null ? {} : { content_id: attachment.contentId }),
    }));
  }
  return body;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const parsed: unknown = await response.json();
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function classifyRejection(status: number, name: string, detail: string): SendResult {
  if (name === 'concurrent_idempotent_requests') return { ok: false, kind: 'network', detail };
  if (status === 401 || AUTH_ERROR_NAMES.has(name)) return { ok: false, kind: 'auth', detail };
  if (/domain is not verified/i.test(detail)) return { ok: false, kind: 'domain', detail };
  if (status === 429) return { ok: false, kind: 'rate_limited', detail };
  return { ok: false, kind: 'rejected', detail };
}

export function createResendProvider(fetchFn: typeof fetch): Provider {
  return {
    async send(message, apiKey, idempotencyKey) {
      let response: Response;
      try {
        response = await fetchFn(ENDPOINT, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify(toResendBody(message)),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        return { ok: false, kind: 'network', detail: String(error) };
      }

      const payload = await readJson(response);
      if (response.ok && typeof payload.id === 'string') {
        return { ok: true, providerId: payload.id };
      }

      const detail =
        typeof payload.message === 'string'
          ? payload.message
          : `Resend answered with status ${response.status}.`;
      if (response.ok || response.status >= 500) return { ok: false, kind: 'network', detail };
      return classifyRejection(
        response.status,
        typeof payload.name === 'string' ? payload.name : '',
        detail,
      );
    },
  };
}
