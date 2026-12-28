import { isValidAddress, sameAddress } from '../settings/schema';
import { MAX_FIELD } from './proposal';
import type { BatchDraft } from './types';

export interface Problem {
  level: 'error' | 'warning';
  // Null when it is about the batch as a whole.
  draftId: string | null;
  message: string;
}

export interface CheckContext {
  // The addresses the command may send from. Null when ehlo could not be asked.
  from: string[] | null;
  // Whether each message also carries a copy to the person's own Gmail.
  copies: boolean;
  // How many recipients are left of the day's limit. Null when ehlo could not be asked.
  leftToday: number | null;
}

export const MAX_TO = 3;
// Chrome drops a message of more than 1 MB from a program outside it.
export const MAX_BATCH_BYTES = 900_000;

const SIMILAR = 0.6;
const SIMILAR_MESSAGES = 3;
const SHINGLE = 3;
const TOO_SHORT_TO_COMPARE = 8;

const FILL_IN = 'your|insert|first|last|full|recipient|company|name|date|link|title|placeholder';
const PLACEHOLDERS = [
  // Not a link, whose text may well be in capitals.
  /\[[A-Z][A-Z0-9 _-]+\](?![([])/,
  new RegExp(`\\[(?:${FILL_IN})\\b[^\\]\\n]{0,40}\\](?![([])`, 'i'),
  new RegExp(`<(?:${FILL_IN})(?:[ _-][a-z _-]{1,30})?>`, 'i'),
  /\{\{[^{}\n]*\}\}/,
  /\{[a-z][a-z0-9_]*\}/i,
  /%[A-Z][A-Z_]+%/,
  /\bTODO\s*:/,
  /^\s*TODO\s*$/m,
  /\bX{3,}\b/,
  /\blorem ipsum\b/i,
];

function placeholderIn(text: string): string | null {
  for (const pattern of PLACEHOLDERS) {
    const found = pattern.exec(text);
    if (found) return found[0].trim();
  }
  return null;
}

export function recipientsOf(drafts: Pick<BatchDraft, 'to'>[], copies: boolean): number {
  return drafts.reduce((total, draft) => total + draft.to.length + (copies ? 1 : 0), 0);
}

function shingles(body: string): Set<string> {
  const words = body.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  if (words.length < TOO_SHORT_TO_COMPARE) return new Set();
  return new Set(
    words.slice(0, 1 - SHINGLE).map((_, at) => words.slice(at, at + SHINGLE).join(' ')),
  );
}

function alike(a: Set<string>, b: Set<string>): boolean {
  if (a.size === 0 || b.size === 0) return false;
  const shared = [...a].filter((shingle) => b.has(shingle)).length;
  return shared / (a.size + b.size - shared) >= SIMILAR;
}

function nearlyTheSame(drafts: BatchDraft[]): number {
  const all = drafts.map((draft) => shingles(draft.body));
  return all.filter((one, at) => all.some((other, index) => index !== at && alike(one, other)))
    .length;
}

function checkDraft(draft: BatchDraft, context: CheckContext): string[] {
  const problems: string[] = [];
  if (!isValidAddress(draft.from)) {
    problems.push(`from is not an address: "${draft.from}".`);
  } else if (
    context.from !== null &&
    !context.from.some((address) => sameAddress(address, draft.from))
  ) {
    const allowed = context.from.length === 0 ? 'none yet' : context.from.join(', ');
    problems.push(
      `${draft.from} is not an address the command may send from. It may use: ${allowed}.`,
    );
  }
  if (draft.to.length === 0) problems.push('There is nobody in to.');
  if (draft.to.length > MAX_TO) {
    problems.push(
      `A message goes to at most ${MAX_TO} people, and this one has ${draft.to.length}.`,
    );
  }
  for (const { address } of draft.to) {
    if (!isValidAddress(address)) problems.push(`"${address}" is not an address.`);
  }
  if (draft.subject.length > MAX_FIELD) {
    problems.push(
      `The subject is too long: ${draft.subject.length} characters, where ${MAX_FIELD} fit.`,
    );
  }
  if (draft.to.some(({ name }) => name.length > MAX_FIELD)) {
    problems.push('The name of a recipient is too long.');
  }
  for (const [what, text] of [
    ['subject', draft.subject],
    ['message', draft.body],
  ] as const) {
    const left = placeholderIn(text);
    if (text.trim() === '') problems.push(`The ${what} is empty.`);
    else if (left !== null) {
      problems.push(`The ${what} still has something left to fill in: "${left}".`);
    }
  }
  return problems;
}

export function checkBatch(drafts: BatchDraft[], context: CheckContext): Problem[] {
  if (drafts.length === 0) {
    return [{ level: 'error', draftId: null, message: 'There is no message in this batch.' }];
  }
  const problems: Problem[] = [];
  const writtenTo = new Map<string, string>();
  for (const draft of drafts) {
    const error = (message: string): void => {
      problems.push({ level: 'error', draftId: draft.id, message });
    };
    checkDraft(draft, context).forEach(error);
    for (const { address } of draft.to) {
      const person = address.trim().toLowerCase();
      const earlier = writtenTo.get(person);
      if (earlier !== undefined) error(`${address} is already written to in ${earlier}.`);
      else writtenTo.set(person, draft.id);
    }
  }

  const recipients = recipientsOf(drafts, context.copies);
  if (context.leftToday !== null && recipients > context.leftToday) {
    const copies = context.copies ? ' with the copies kept in Gmail' : '';
    problems.push({
      level: 'error',
      draftId: null,
      message: `This batch counts as ${recipients} recipients${copies}, and ${context.leftToday} are left of today's limit. Split it, or raise the limit in ehlo's options.`,
    });
  }

  const same = nearlyTheSame(drafts);
  if (same >= SIMILAR_MESSAGES) {
    problems.push({
      level: 'warning',
      draftId: null,
      message: `${same} of these messages are nearly the same. Mail services treat that as bulk mail, and it can get your domain marked as spam.`,
    });
  }
  return problems;
}

export function sizeOf(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

export function checkSize(drafts: BatchDraft[]): string | null {
  const bytes = sizeOf(drafts);
  if (bytes <= MAX_BATCH_BYTES) return null;
  return `This batch is too large to hand to Chrome at once (${Math.ceil(bytes / 1000)} KB of ${MAX_BATCH_BYTES / 1000}). Split it in two.`;
}
