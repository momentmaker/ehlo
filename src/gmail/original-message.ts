import { DraftReadError } from '../send/compose-handle';
import type { ReplyContext } from '../types';

export interface OriginalMessage {
  recipients: string[];
  reply: ReplyContext | null;
}

export interface OriginalMessageDeps {
  base: string;
  readIk(): Promise<string | null>;
  fetchText(url: string): Promise<string>;
}

const ENTITIES: Record<string, string> = {
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&amp;': '&',
};
const ADDRESS = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const MESSAGE_ID = /<[^<>\s@]+@[^<>\s@]+>/g;

function decodeEntities(text: string): string {
  return text.replace(/&(?:lt|gt|quot|#39|amp);/g, (entity) => ENTITIES[entity] ?? entity);
}

function headerBlock(page: string): string {
  const rawMessageStart = /<pre[^>]*>/i.exec(page);
  const source = decodeEntities(
    rawMessageStart ? page.slice(rawMessageStart.index + rawMessageStart[0].length) : page,
  );
  const start = source.search(/^Message-ID:/im);
  if (start === -1) return '';
  const length = source.slice(start).search(/\r?\n\r?\n/);
  return length === -1 ? source : source.slice(0, start + length);
}

function headerValues(headers: string, name: string): string[] {
  const pattern = new RegExp(`^${name}:[ \\t]*(.+)$`, 'gim');
  return [...headers.matchAll(pattern)].map((match) => match[1] ?? '');
}

function firstMessageIds(headers: string, name: string): string[] {
  for (const value of headerValues(headers, name)) {
    const ids = value.match(MESSAGE_ID);
    if (ids) return ids;
  }
  return [];
}

export function parseOriginalMessage(page: string): OriginalMessage {
  const headers = headerBlock(page).replace(/\r?\n[ \t]+/g, ' ');
  const addresses = [...headerValues(headers, 'To'), ...headerValues(headers, 'Cc')].flatMap(
    (value) => value.match(ADDRESS) ?? [],
  );
  const recipients = [...new Set(addresses.map((address) => address.toLowerCase()))];

  const messageId = firstMessageIds(headers, 'Message-ID')[0];
  if (messageId === undefined) return { recipients, reply: null };

  const references = firstMessageIds(headers, 'References');
  return {
    recipients,
    reply: {
      messageId,
      inReplyTo: firstMessageIds(headers, 'In-Reply-To')[0] ?? null,
      references: references.length > 0 ? references.join(' ') : null,
    },
  };
}

export function originalMessageUrl(base: string, ik: string, messageId: string): string {
  const query = new URLSearchParams({ ik, permmsgid: messageId, view: 'om' });
  return `${base}?${query.toString()}`;
}

export function createOriginalMessageLoader(
  deps: OriginalMessageDeps,
): (messageId: string) => Promise<OriginalMessage> {
  const loads = new Map<string, Promise<OriginalMessage>>();

  async function load(messageId: string): Promise<OriginalMessage> {
    const ik = await deps.readIk();
    if (ik === null) {
      throw new DraftReadError("the original message, because Gmail's account key was not found");
    }
    return parseOriginalMessage(await deps.fetchText(originalMessageUrl(deps.base, ik, messageId)));
  }

  return (messageId) => {
    const known = loads.get(messageId);
    if (known) return known;
    const loading = load(messageId);
    loads.set(messageId, loading);
    loading.catch(() => loads.delete(messageId));
    return loading;
  };
}
