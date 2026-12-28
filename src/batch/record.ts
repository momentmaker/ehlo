import type { BatchDraft, BatchProposal } from './types';

// unknown: the request went out and no answer came back, so the message may have been sent.
export type MessageState = 'waiting' | 'sending' | 'sent' | 'failed' | 'unknown' | 'skipped';

// discarded: the person said no, or stopped it and let the rest go.
export type BatchState = 'review' | 'sending' | 'paused' | 'done' | 'discarded' | 'expired';

export interface BatchMessage extends BatchDraft {
  state: MessageState;
  detail: string | null;
  at: number | null;
  edited: boolean;
  // Part of the key that keeps Resend from sending a message twice.
  attempt: number;
  // When a try whose outcome is still unknown was made.
  unsureSince: number | null;
}

export interface BatchRecord {
  id: string;
  name: string;
  agent: string;
  // Goes up with every change, so an approval can say exactly what it approves.
  revision: number;
  createdAt: number;
  changedAt: number;
  state: BatchState;
  note: string | null;
  approvedBy: 'browser' | 'terminal' | null;
  // When the next message goes out, while the batch is being sent.
  nextAt: number | null;
  messages: BatchMessage[];
}

export const MAX_BATCHES = 50;
export const UNSENT_FOR_MS = 7 * 24 * 60 * 60 * 1000;
// Resend recognizes a repeated key for 24 hours. The hour is for clocks that disagree.
export const REPEAT_IS_SAFE_FOR_MS = 23 * 60 * 60 * 1000;

const OVER: ReadonlySet<BatchState> = new Set(['done', 'discarded', 'expired']);

export function isOver(record: BatchRecord): boolean {
  return OVER.has(record.state);
}

export function newRecord(proposal: BatchProposal, now: number): BatchRecord {
  return {
    id: proposal.id,
    name: proposal.name,
    agent: proposal.agent,
    revision: 1,
    createdAt: now,
    changedAt: now,
    state: 'review',
    note: null,
    approvedBy: null,
    nextAt: null,
    messages: proposal.messages.map((draft) => ({
      ...draft,
      state: 'waiting',
      detail: null,
      at: null,
      edited: false,
      attempt: 1,
      unsureSince: null,
    })),
  };
}

export function changeMessage(
  record: BatchRecord,
  messageId: string,
  change: Partial<BatchMessage>,
): BatchRecord {
  return {
    ...record,
    messages: record.messages.map((message) =>
      message.id === messageId ? { ...message, ...change } : message,
    ),
  };
}

// The log keeps who was written to and what became of it, not what was said.
export function withoutText(record: BatchRecord): BatchRecord {
  return { ...record, messages: record.messages.map((message) => ({ ...message, body: '' })) };
}

export function idempotencyKey(batchId: string, message: BatchMessage): string {
  return `ehlo-batch/${batchId}/${message.id}/${message.attempt}`;
}

export interface BatchView {
  id: string;
  name: string;
  state: BatchState;
  note: string | null;
  nextAt: number | null;
  messages: {
    id: string;
    to: string[];
    subject: string;
    state: MessageState;
    detail: string | null;
    at: number | null;
    edited: boolean;
  }[];
}

// What the command is told about its batch.
export function viewOf(record: BatchRecord): BatchView {
  const { id, name, state, note, nextAt } = record;
  return {
    id,
    name,
    state,
    note,
    nextAt,
    messages: record.messages.map((message) => ({
      id: message.id,
      to: message.to.map((contact) => contact.address),
      subject: message.subject,
      state: message.state,
      detail: message.detail,
      at: message.at,
      edited: message.edited,
    })),
  };
}
