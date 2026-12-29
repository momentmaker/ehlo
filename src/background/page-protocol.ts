import type { AgentSettings } from '../batch/agent-settings';
import type { EditedFields } from './batch-runner';

// What ehlo's own pages may ask of the worker. These are kept apart from the requests of the
// script inside Gmail's page, which must never be able to approve a batch.
export type PageRequest =
  | { type: 'ehlo/batch-context' }
  | {
      type: 'ehlo/batch-edit';
      batchId: string;
      revision: number;
      messageId: string;
      fields: EditedFields;
    }
  | {
      type: 'ehlo/batch-skip';
      batchId: string;
      revision: number;
      messageId: string;
      skipped: boolean;
    }
  | { type: 'ehlo/batch-approve'; batchId: string; revision: number }
  | { type: 'ehlo/batch-stop'; batchId: string }
  | { type: 'ehlo/batch-resume'; batchId: string; skipFailed: boolean }
  | { type: 'ehlo/batch-discard'; batchId: string }
  | { type: 'ehlo/agents-change'; change: Partial<AgentSettings> }
  | { type: 'ehlo/agents-close-terminal' }
  | { type: 'ehlo/agents-link' }
  | { type: 'ehlo/restart' };

const MAY_ASK: Record<PageRequest['type'], string[]> = {
  'ehlo/batch-context': ['review.html'],
  'ehlo/batch-edit': ['review.html'],
  'ehlo/batch-skip': ['review.html'],
  'ehlo/batch-approve': ['review.html'],
  'ehlo/batch-stop': ['review.html'],
  'ehlo/batch-resume': ['review.html'],
  'ehlo/batch-discard': ['review.html'],
  'ehlo/agents-change': ['options.html'],
  'ehlo/agents-close-terminal': ['options.html', 'popup.html'],
  'ehlo/agents-link': ['options.html'],
  'ehlo/restart': ['options.html'],
};

export function isPageRequest(value: unknown): value is PageRequest {
  const type = (value as { type?: unknown } | null | undefined)?.type;
  return typeof type === 'string' && Object.hasOwn(MAY_ASK, type);
}

// `senderUrl` comes from Chrome, not from the message.
export function mayAsk(
  request: PageRequest,
  senderUrl: string | undefined,
  extensionUrl: string,
): boolean {
  if (senderUrl === undefined) return false;
  const address = senderUrl.split(/[?#]/)[0];
  return MAY_ASK[request.type].some((page) => address === `${extensionUrl}${page}`);
}
