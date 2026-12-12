import type { Identity } from '../types';

export function pickInitialFrom(input: {
  identities: Identity[];
  gmailAccount: string;
  originalRecipients: string[];
}): string {
  const addressed = input.originalRecipients.map((address) => address.toLowerCase());
  const matched = input.identities.find((identity) =>
    addressed.includes(identity.address.toLowerCase()),
  );
  if (matched) return matched.address;
  const fallback = input.identities.find((identity) => identity.isDefault);
  return fallback ? fallback.address : input.gmailAccount;
}
