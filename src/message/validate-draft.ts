import type { Draft } from '../types';

export const MAX_RECIPIENTS = 50;

export type DraftProblemKind =
  'no_api_key' | 'no_recipients' | 'too_many_recipients' | 'uploading' | 'already_sent';

export interface DraftProblem {
  kind: DraftProblemKind;
  message: string;
}

export interface DraftContext {
  hasApiKey: boolean;
  alreadySent: boolean;
  blindCopy: boolean;
}

export function validateDraft(draft: Draft, context: DraftContext): DraftProblem | null {
  if (!context.hasApiKey) {
    return {
      kind: 'no_api_key',
      message: "This address has no API key in ehlo's options yet. Add one before sending.",
    };
  }
  if (draft.to.length === 0) {
    return { kind: 'no_recipients', message: 'Add at least one recipient in To.' };
  }
  const recipients =
    draft.to.length + draft.cc.length + draft.bcc.length + (context.blindCopy ? 1 : 0);
  if (recipients > MAX_RECIPIENTS) {
    return {
      kind: 'too_many_recipients',
      message: `Resend accepts at most ${MAX_RECIPIENTS} recipients per message, counting the blind copy.`,
    };
  }
  if (draft.pendingUploads > 0) {
    return {
      kind: 'uploading',
      message: 'Wait for attachments to finish uploading, then send again.',
    };
  }
  if (context.alreadySent) {
    return { kind: 'already_sent', message: 'This draft was already sent through ehlo.' };
  }
  return null;
}
