export type TabRequest = { type: 'ehlo/who' } | { type: 'ehlo/show-sent' };

export interface WhoReply {
  // Null until Gmail has said who is signed in.
  gmailAccount: string | null;
  sentAvailable: boolean;
}

const REQUEST_TYPES: ReadonlySet<unknown> = new Set(['ehlo/who', 'ehlo/show-sent']);

export function isTabRequest(value: unknown): value is TabRequest {
  return (
    typeof value === 'object' &&
    value !== null &&
    REQUEST_TYPES.has((value as { type?: unknown }).type)
  );
}
