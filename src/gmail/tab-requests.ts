import { isTabRequest } from '../background/tab-protocol';
import type { WhoReply } from '../background/tab-protocol';
import type { SentPlace } from './sent-place';

export interface TabPage {
  gmailAccount(): string | null;
  sentPlace(): SentPlace | null;
}

// Null means the message was not one of ehlo's questions for a tab.
export function answerTabRequest(request: unknown, page: TabPage): WhoReply | null {
  if (!isTabRequest(request)) return null;
  const sent = page.sentPlace();
  if (request.type === 'ehlo/show-sent') sent?.open();
  return { gmailAccount: page.gmailAccount(), sentAvailable: sent?.available() ?? false };
}
