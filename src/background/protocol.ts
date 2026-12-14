import type { SendPayload } from '../types';

export type BackgroundRequest =
  | { type: 'ehlo/get-compose-config'; gmailAccount: string }
  | { type: 'ehlo/was-draft-sent'; draftId: string }
  | { type: 'ehlo/send'; payload: SendPayload }
  | { type: 'ehlo/read-ik' }
  | { type: 'ehlo/remember-from'; draftId: string; address: string }
  | { type: 'ehlo/recall-from'; draftId: string }
  | { type: 'ehlo/open-setup'; gmailAccount: string; address: string; name: string }
  | { type: 'ehlo/report-aliases'; gmailAccount: string; aliases: unknown }
  | { type: 'ehlo/report-signature'; gmailAccount: string; address: string; html: unknown }
  | { type: 'ehlo/dismiss-nudge'; key: string }
  | { type: 'ehlo/hello' };

export type BackgroundReply = { status: 'ok'; value: unknown } | { status: 'error'; error: string };

const REQUEST_TYPES: ReadonlySet<unknown> = new Set([
  'ehlo/get-compose-config',
  'ehlo/was-draft-sent',
  'ehlo/send',
  'ehlo/read-ik',
  'ehlo/remember-from',
  'ehlo/recall-from',
  'ehlo/open-setup',
  'ehlo/report-aliases',
  'ehlo/report-signature',
  'ehlo/dismiss-nudge',
  'ehlo/hello',
]);

export function isBackgroundRequest(value: unknown): value is BackgroundRequest {
  return (
    typeof value === 'object' &&
    value !== null &&
    REQUEST_TYPES.has((value as { type?: unknown }).type)
  );
}
