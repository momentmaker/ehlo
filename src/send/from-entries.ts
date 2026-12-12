import { sameAddress } from '../settings/schema';
import type { ComposeIdentity, GmailAlias } from '../types';

export const SEND_AS_CUTOFF = Date.UTC(2027, 1, 1);

const GOOGLE_MAIL_DOMAINS = ['gmail.com', 'googlemail.com'];

export interface FromEntry {
  address: string;
  name: string;
  route: 'gmail' | 'ehlo';
  color: string | null;
  marker: string;
  offersSetup: boolean;
}

export function entryLabel(entry: { name: string; address: string }): string {
  return entry.name === '' ? entry.address : `${entry.name} <${entry.address}>`;
}

export function isGoogleMailbox(address: string): boolean {
  const domain = address.slice(address.lastIndexOf('@') + 1).toLowerCase();
  return GOOGLE_MAIL_DOMAINS.includes(domain);
}

export function aliasesAwaitingSetup(input: {
  gmailAccount: string;
  addresses: string[];
  gmailAliases: GmailAlias[];
  now: number;
}): GmailAlias[] {
  if (input.now >= SEND_AS_CUTOFF) return [];
  return input.gmailAliases.filter(
    (alias) =>
      !isGoogleMailbox(alias.address) &&
      !sameAddress(alias.address, input.gmailAccount) &&
      !input.addresses.some((address) => sameAddress(address, alias.address)),
  );
}

export function buildFromEntries(input: {
  gmailAccount: string;
  identities: ComposeIdentity[];
  gmailAliases: GmailAlias[];
  now: number;
}): FromEntry[] {
  const { gmailAccount, identities, gmailAliases } = input;
  const addresses = identities.map((identity) => identity.address);
  const awaiting = aliasesAwaitingSetup({ gmailAccount, addresses, gmailAliases, now: input.now });

  const own: FromEntry = {
    address: gmailAccount,
    name: gmailAliases.find((alias) => sameAddress(alias.address, gmailAccount))?.name ?? '',
    route: 'gmail',
    color: null,
    marker: 'Gmail',
    offersSetup: false,
  };

  const ehlo: FromEntry[] = identities.map((identity) => ({
    address: identity.address,
    name: identity.displayName,
    route: 'ehlo',
    color: identity.color,
    marker: identity.providerLabel === '' ? 'ehlo · no key' : `ehlo · ${identity.providerLabel}`,
    offersSetup: false,
  }));

  const others: FromEntry[] = gmailAliases
    .filter(
      (alias) =>
        !sameAddress(alias.address, gmailAccount) &&
        !addresses.some((address) => sameAddress(address, alias.address)),
    )
    .map((alias) => {
      const mayEnd = awaiting.includes(alias);
      return {
        address: alias.address,
        name: alias.name,
        route: 'gmail',
        color: null,
        marker: mayEnd ? 'Gmail · may end Jan 2027' : 'Gmail',
        offersSetup: mayEnd,
      };
    });

  return [own, ...ehlo, ...others];
}

export function findEntry(entries: FromEntry[], address: string | null): FromEntry | undefined {
  if (address === null) return undefined;
  return entries.find((entry) => sameAddress(entry.address, address));
}

export function pickStartingAddress(input: {
  entries: FromEntry[];
  identities: ComposeIdentity[];
  gmailAccount: string;
  originalRecipients: string[];
  gmailFrom: string;
}): string {
  const { entries, identities, gmailAccount } = input;

  const addressed = entries.find(
    (entry) =>
      entry.route === 'ehlo' &&
      input.originalRecipients.some((recipient) => sameAddress(recipient, entry.address)),
  );
  if (addressed) return addressed.address;

  if (!sameAddress(input.gmailFrom, gmailAccount)) {
    const chosenByGmail = findEntry(entries, input.gmailFrom);
    if (chosenByGmail) return chosenByGmail.address;
  }

  const fallback = identities.find((identity) => identity.isDefault);
  return fallback ? fallback.address : gmailAccount;
}
