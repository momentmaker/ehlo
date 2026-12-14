import type { TabRequest, WhoReply } from '../background/tab-protocol';

export type SendToTab = (tabId: number, request: TabRequest) => Promise<unknown>;

const TAB_ANSWER_MS = 1_000;

function isWhoReply(value: unknown): value is WhoReply {
  if (typeof value !== 'object' || value === null) return false;
  const { gmailAccount, sentAvailable } = value as Record<string, unknown>;
  return (
    (gmailAccount === null || typeof gmailAccount === 'string') &&
    typeof sentAvailable === 'boolean'
  );
}

// Null means the tab has no working ehlo in it: it did not answer, or not in time.
export function askTab(
  send: SendToTab,
  tabId: number,
  waitMs = TAB_ANSWER_MS,
): Promise<WhoReply | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), waitMs);
    send(tabId, { type: 'ehlo/who' }).then(
      (reply) => {
        clearTimeout(timer);
        resolve(isWhoReply(reply) ? reply : null);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}
