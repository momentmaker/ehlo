import { formatAddress } from '../message/format-address';
import { isValidAddress } from '../settings/schema';
import type { Contact } from '../types';
import type { DraftFields } from './types';

export type ParsedDraft = { ok: true; draft: DraftFields } | { ok: false; problems: string[] };

const FIELDS = ['from', 'to', 'subject'] as const;
const FENCE = '---';

function splitList(value: string): string[] {
  const parts: string[] = [];
  let part = '';
  let quoted = false;
  let escaped = false;
  for (const character of value) {
    if (character === ',' && !quoted) {
      parts.push(part);
      part = '';
      continue;
    }
    if (character === '"' && !escaped) quoted = !quoted;
    escaped = character === '\\' && !escaped;
    part += character;
  }
  return [...parts, part];
}

function unquote(value: string): string {
  const inner = /^"((?:[^"\\]|\\.)*)"$/.exec(value)?.[1];
  return inner === undefined ? value : inner.replace(/\\(.)/g, '$1');
}

function parseContact(value: string): Contact | null {
  const text = value.trim();
  const named = /^(.*)<([^<>]+)>$/.exec(text);
  const address = (named?.[2] ?? text).trim();
  if (!isValidAddress(address)) return null;
  return { name: unquote((named?.[1] ?? '').trim()), address };
}

export function parseContacts(value: string): Contact[] | null {
  const contacts = splitList(value).map(parseContact);
  return contacts.every((contact) => contact !== null) ? contacts : null;
}

export function formatContacts(contacts: Contact[]): string {
  return contacts.map(formatAddress).join(', ');
}

export function parseDraftFile(text: string): ParsedDraft {
  const lines = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  if (lines[0]?.trim() !== FENCE) {
    return {
      ok: false,
      problems: [`A draft has to start with a line of ${FENCE}, then from, to and subject.`],
    };
  }
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === FENCE);
  if (end === -1) {
    return {
      ok: false,
      problems: [`The fields at the top are never closed with a second ${FENCE}.`],
    };
  }

  const problems: string[] = [];
  const values = new Map<string, string>();
  for (const line of lines.slice(1, end)) {
    if (line.trim() === '') continue;
    const colon = line.indexOf(':');
    const name = (colon === -1 ? line : line.slice(0, colon)).trim();
    if (colon === -1) {
      problems.push(`"${name}" is not a field. Write it as "subject: Hello".`);
    } else if (!(FIELDS as readonly string[]).includes(name)) {
      problems.push(`There is no field "${name}". A draft has from, to and subject.`);
    } else if (values.has(name)) {
      problems.push(`${name} is given twice.`);
    } else {
      values.set(name, line.slice(colon + 1).trim());
    }
  }
  for (const name of FIELDS) if (!values.has(name)) problems.push(`${name} is missing.`);

  const toText = values.get('to');
  const to = toText === undefined ? null : parseContacts(toText);
  if (toText !== undefined && to === null) {
    problems.push(`to is not an address ehlo can read: "${toText}".`);
  }
  if (problems.length > 0 || to === null) return { ok: false, problems };
  return {
    ok: true,
    draft: {
      from: values.get('from') ?? '',
      to,
      subject: unquote(values.get('subject') ?? ''),
      body: lines
        .slice(end + 1)
        .join('\n')
        .trim(),
    },
  };
}

function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export function formatDraftFile(draft: DraftFields): string {
  const subject = oneLine(draft.subject);
  // Quoted only when it would otherwise be read back without its own quotes.
  const written = subject === unquote(subject) ? subject : JSON.stringify(subject);
  return [
    FENCE,
    `from: ${oneLine(draft.from)}`,
    `to: ${formatContacts(draft.to)}`,
    `subject: ${written}`,
    FENCE,
    '',
    draft.body.trim(),
    '',
  ].join('\n');
}
