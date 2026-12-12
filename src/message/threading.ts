import type { ReplyContext } from '../types';

export function buildThreadingHeaders(reply: ReplyContext | null): Record<string, string> {
  if (reply === null) return {};
  const earlier = reply.references ?? reply.inReplyTo ?? '';
  const references = `${earlier} ${reply.messageId}`.trim().split(/\s+/).join(' ');
  return { 'In-Reply-To': reply.messageId, References: references };
}
