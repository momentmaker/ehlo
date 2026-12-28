import type { Contact } from '../types';

export interface DraftFields {
  from: string;
  to: Contact[];
  subject: string;
  // Markdown, as it was written.
  body: string;
}

export interface BatchDraft extends DraftFields {
  id: string;
}

export interface BatchProposal {
  id: string;
  name: string;
  // What the agent calls itself. A label, not a proof.
  agent: string;
  messages: BatchDraft[];
}
