import type { AgentSettings } from '../batch/agent-settings';
import { checkBatch } from '../batch/checks';
import { isOver } from '../batch/record';
import type { BatchMessage, BatchRecord, MessageState } from '../batch/record';
import { sameAddress } from '../settings/schema';
import type { Contact, Identity } from '../types';

export interface ReviewContext {
  settings: AgentSettings;
  // The addresses the command may send from.
  identities: Identity[];
  copies: boolean;
  leftToday: number;
}

export type RowLook = MessageState | 'unread' | 'read' | 'wrong' | 'next';

export interface Row {
  id: string;
  who: string;
  subject: string;
  look: RowLook;
  selected: boolean;
}

export interface Letter {
  message: BatchMessage;
  // Null when the command may not send from the address.
  identity: Identity | null;
  problems: string[];
  position: number;
}

export type Bar =
  | { kind: 'review'; canSend: boolean; sendLabel: string; hint: string }
  | { kind: 'sending'; done: number; total: number; next: string | null; nextAt: number | null }
  | { kind: 'paused'; note: string; failed: boolean; left: number }
  | { kind: 'over'; title: string; summary: string; copies: boolean };

export interface Review {
  rows: Row[];
  selected: Letter | null;
  // About the batch as a whole.
  notes: string[];
  bar: Bar;
}

// What the page is about while a batch is on its way or stuck.
const IN_QUESTION: ReadonlySet<MessageState> = new Set(['sending', 'failed', 'unknown']);

export function nameOf(contacts: Contact[]): string {
  return contacts.map(({ name, address }) => name || address).join(', ');
}

// What was on screen when a message was read. Other words are another message, and so is one the
// agent put there again.
export function fingerprint(message: BatchMessage): string {
  const { id, since, from, to, subject, body } = message;
  return JSON.stringify([id, since, from, to, subject, body]);
}

export function lasting(messages: number, pauseSeconds: number): string {
  const minutes = Math.floor(((messages - 1) * pauseSeconds) / 60);
  if (minutes < 1) return 'under a minute';
  if (minutes === 1) return 'about a minute';
  if (minutes < 60) return `about ${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  return hours === 1 ? 'about an hour' : `about ${hours} hours`;
}

function every(pauseSeconds: number): string {
  if (pauseSeconds < 120) return `${pauseSeconds} seconds`;
  return `${Math.round(pauseSeconds / 60)} minutes`;
}

function summaryOf(messages: BatchMessage[]): string {
  const words: [MessageState, string][] = [
    ['sent', 'sent'],
    ['unknown', 'may have been sent'],
    ['failed', 'failed'],
    ['skipped', 'skipped'],
  ];
  const parts = words
    .map(([state, word]) => ({
      word,
      count: messages.filter((message) => message.state === state).length,
    }))
    .filter(({ count }) => count > 0)
    .map(({ word, count }) => `${count} ${word}`);
  return `${parts.join(', ')}.`;
}

const OVER_TITLES: Partial<Record<BatchRecord['state'], string>> = {
  done: 'Finished.',
  expired: 'Left for seven days.',
};

function overBar(record: BatchRecord, copies: boolean): Bar {
  const { messages } = record;
  const went = messages.some(({ state }) => state === 'sent' || state === 'unknown');
  const title = OVER_TITLES[record.state] ?? (went ? 'Stopped.' : 'Turned down.');
  return {
    kind: 'over',
    title,
    summary: went ? summaryOf(messages) : 'Nothing was sent.',
    copies: copies && went,
  };
}

export function buildReview(input: {
  record: BatchRecord;
  context: ReviewContext;
  read: ReadonlySet<string>;
  selected: string | null;
}): Review {
  const { record, context, read } = input;
  const { messages } = record;
  const reviewing = record.state === 'review';
  const over = isOver(record);
  const sending = messages.filter((message) => message.state !== 'skipped');
  const waiting = messages.filter((message) => message.state === 'waiting');

  const problems = reviewing
    ? checkBatch(sending, {
        from: context.identities.map((identity) => identity.address),
        copies: context.copies,
        leftToday: context.leftToday,
      })
    : [];
  const errorsIn = (id: string): string[] =>
    problems
      .filter(({ level, draftId }) => level === 'error' && draftId === id)
      .map(({ message }) => message);

  const current =
    messages.find(({ id }) => id === input.selected) ??
    (over ? undefined : messages.find(({ state }) => IN_QUESTION.has(state))) ??
    (reviewing || over ? undefined : waiting[0]) ??
    messages[0];

  function lookOf(message: BatchMessage): RowLook {
    if (message.state !== 'waiting') return message.state;
    if (!reviewing) return message === waiting[0] ? 'next' : 'waiting';
    if (errorsIn(message.id).length > 0) return 'wrong';
    return read.has(fingerprint(message)) ? 'read' : 'unread';
  }

  function bar(): Bar {
    if (over) return overBar(record, context.copies);
    if (record.state === 'paused') {
      const failed = messages.some(({ state }) => state === 'failed' || state === 'unknown');
      return { kind: 'paused', note: record.note ?? '', failed, left: waiting.length };
    }
    if (record.state === 'sending') {
      const next = messages.find(({ state }) => state === 'sending') ?? waiting[0];
      return {
        kind: 'sending',
        done: messages.filter(({ state }) => state === 'sent').length,
        total: sending.length,
        next: next ? nameOf(next.to) : null,
        nextAt: record.nextAt,
      };
    }

    const count = sending.length;
    const readCount = sending.filter((message) => read.has(fingerprint(message))).length;
    const wrong = sending.filter((message) => errorsIn(message.id).length > 0).length;
    const { pauseSeconds } = context.settings;
    const pace =
      count === 1
        ? 'It goes out after a short countdown.'
        : `They go out one at a time, ${every(pauseSeconds)} apart. That takes ${lasting(count, pauseSeconds)}.`;
    const hint =
      count === 0
        ? 'Every message is skipped.'
        : wrong > 0
          ? wrong === 1
            ? 'One message needs a change.'
            : `${wrong} messages need a change.`
          : readCount < count
            ? `${readCount} of ${count} read`
            : pace;
    return {
      kind: 'review',
      canSend: count > 0 && readCount === count && !problems.some(({ level }) => level === 'error'),
      sendLabel: `Send ${count} ${count === 1 ? 'message' : 'messages'}`,
      hint,
    };
  }

  return {
    rows: messages.map((message) => ({
      id: message.id,
      who: nameOf(message.to),
      subject: message.subject,
      look: lookOf(message),
      selected: message === current,
    })),
    selected: current
      ? {
          message: current,
          identity:
            context.identities.find(({ address }) => sameAddress(address, current.from)) ?? null,
          problems: errorsIn(current.id),
          position: messages.indexOf(current),
        }
      : null,
    notes: problems.filter(({ draftId }) => draftId === null).map(({ message }) => message),
    bar: bar(),
  };
}
