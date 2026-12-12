import type { Identity, Settings } from '../types';

export const DEFAULT_SETTINGS: Settings = { undoSeconds: 5, blindCopy: true };
export const MAX_UNDO_SECONDS = 30;

const ADDRESS_PATTERN = /^[^\s@<>",;:()[\]\\]+@[^\s@<>",;:()[\]\\]+\.[^\s@<>",;:()[\]\\.]+$/;

export interface IdentityInput {
  gmailAccount: string;
  address: string;
  displayName: string;
  replyTo: string | null;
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
  const duplicate = existing.some(
    (identity) =>
      sameAddress(identity.gmailAccount, input.gmailAccount) &&
      sameAddress(identity.address, input.address),
  );
  if (duplicate) return 'That address is already set up for this Gmail account.';
  return null;
}

export function createIdentity(input: IdentityInput, id: string): Identity {
  return { id, ...input, isDefault: false };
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
