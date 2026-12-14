import type { Connection, GmailAlias, Identity, Settings } from '../types';

export const DEFAULT_SETTINGS: Settings = { undoSeconds: 5, blindCopy: true };
export const MAX_UNDO_SECONDS = 30;
export const MAX_SIGNATURE_HTML = 20_000;
export const SIGNATURE_TOO_LONG =
  'That signature is too long for ehlo to keep. Shorten it and save again.';

export const ADDRESS_COLORS = [
  '#1a73e8',
  '#d93025',
  '#188038',
  '#e37400',
  '#9334e6',
  '#12b5cb',
  '#e52592',
  '#795548',
] as const;
export const LEGACY_CONNECTION_ID = 'legacy';

export interface ConnectionInput {
  label: string;
  apiKey: string;
}

export function pickColor(used: string[]): string {
  const free = ADDRESS_COLORS.find((color) => !used.includes(color));
  return free ?? (ADDRESS_COLORS[used.length % ADDRESS_COLORS.length] as string);
}

export function validateConnection(input: ConnectionInput): string | null {
  return input.apiKey.trim() === '' ? 'Enter an API key.' : null;
}

export function createConnection(input: ConnectionInput, id: string): Connection {
  return {
    id,
    provider: 'resend',
    label: input.label.trim() || 'Resend',
    apiKey: input.apiKey.trim(),
  };
}

export function maskKey(apiKey: string): string {
  return apiKey.length > 4 ? `…${apiKey.slice(-4)}` : '…';
}

const ADDRESS_PATTERN = /^[^\s@<>",;:()[\]\\]+@[^\s@<>",;:()[\]\\]+\.[^\s@<>",;:()[\]\\.]+$/;

export interface IdentityInput {
  gmailAccount: string;
  address: string;
  displayName: string;
  replyTo: string | null;
  signatureHtml: string | null;
}

export function isValidAddress(value: string): boolean {
  return ADDRESS_PATTERN.test(value);
}

export function sameAddress(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function normalizeSettings(input: unknown): Settings {
  const candidate = (typeof input === 'object' && input !== null ? input : {}) as Record<
    string,
    unknown
  >;
  const seconds =
    typeof candidate.undoSeconds === 'number' && Number.isFinite(candidate.undoSeconds)
      ? Math.round(candidate.undoSeconds)
      : DEFAULT_SETTINGS.undoSeconds;
  return {
    undoSeconds: Math.min(MAX_UNDO_SECONDS, Math.max(0, seconds)),
    blindCopy:
      typeof candidate.blindCopy === 'boolean' ? candidate.blindCopy : DEFAULT_SETTINGS.blindCopy,
  };
}

export function validateIdentity(input: IdentityInput, existing: Identity[]): string | null {
  if (!isValidAddress(input.gmailAccount)) {
    return 'Enter the Gmail address this identity belongs to.';
  }
  if (!isValidAddress(input.address)) return 'Enter a valid sending address.';
  if (sameAddress(input.address, input.gmailAccount)) {
    return 'The sending address must differ from the Gmail address.';
  }
  if (input.displayName.trim() === '') return 'Enter a display name.';
  if (input.replyTo !== null && !isValidAddress(input.replyTo)) {
    return 'Enter a valid reply-to address or leave it empty.';
  }
  if (input.signatureHtml !== null && input.signatureHtml.length > MAX_SIGNATURE_HTML) {
    return SIGNATURE_TOO_LONG;
  }
  const duplicate = existing.some(
    (identity) =>
      sameAddress(identity.gmailAccount, input.gmailAccount) &&
      sameAddress(identity.address, input.address),
  );
  if (duplicate) return 'That address is already set up for this Gmail account.';
  return null;
}

export function createIdentity(
  input: IdentityInput,
  id: string,
  link: { connectionId: string; color: string },
): Identity {
  return { id, ...input, isDefault: false, ...link };
}

export function markDefault(identities: Identity[], id: string, isDefault: boolean): Identity[] {
  const target = identities.find((identity) => identity.id === id);
  if (!target) return identities;
  return identities.map((identity) => {
    if (identity.id === id) return { ...identity, isDefault };
    if (isDefault && sameAddress(identity.gmailAccount, target.gmailAccount)) {
      return { ...identity, isDefault: false };
    }
    return identity;
  });
}

export const MAX_STORED_ALIASES = 50;
const MAX_ALIAS_NAME = 100;

export function cleanAliases(value: unknown): GmailAlias[] {
  if (!Array.isArray(value)) return [];
  const cleaned: GmailAlias[] = [];
  for (const item of value as unknown[]) {
    if (cleaned.length === MAX_STORED_ALIASES) break;
    if (typeof item !== 'object' || item === null) continue;
    const { address, name } = item as { address?: unknown; name?: unknown };
    if (typeof address !== 'string' || !isValidAddress(address)) continue;
    cleaned.push({
      address,
      name: typeof name === 'string' ? name.trim().slice(0, MAX_ALIAS_NAME) : '',
    });
  }
  return cleaned;
}

export function replaceConnectionKey(
  connections: Connection[],
  id: string,
  apiKey: string,
): Connection[] {
  return connections.map((connection) =>
    connection.id === id ? { ...connection, apiKey: apiKey.trim() } : connection,
  );
}

export function repointIdentity(
  identities: Identity[],
  id: string,
  connectionId: string,
): Identity[] {
  return identities.map((identity) =>
    identity.id === id ? { ...identity, connectionId } : identity,
  );
}

export function connectionInUse(identities: Identity[], connectionId: string): boolean {
  return identities.some((identity) => identity.connectionId === connectionId);
}
