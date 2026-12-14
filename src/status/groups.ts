import { aliasesAwaitingSetup } from '../send/from-entries';
import { sameAddress } from '../settings/schema';
import type { GmailAlias, Identity } from '../types';

export interface AccountGroup {
  gmailAccount: string;
  identities: Identity[];
  awaiting: GmailAlias[];
}

export interface GroupInput {
  identities: Identity[];
  // Keyed by Gmail account in lower case, as the store keeps them.
  aliases: Record<string, GmailAlias[]>;
  now: number;
}

export function groupByAccount({ identities, aliases, now }: GroupInput): AccountGroup[] {
  const accounts: string[] = [];
  for (const account of [
    ...identities.map((identity) => identity.gmailAccount),
    ...Object.keys(aliases),
  ]) {
    if (!accounts.some((known) => sameAddress(known, account))) accounts.push(account);
  }

  return accounts
    .map((gmailAccount) => {
      const own = identities.filter((identity) => sameAddress(identity.gmailAccount, gmailAccount));
      const awaiting = aliasesAwaitingSetup({
        gmailAccount,
        addresses: own.map((identity) => identity.address),
        gmailAliases: aliases[gmailAccount.toLowerCase()] ?? [],
        now,
      });
      return { gmailAccount, identities: own, awaiting };
    })
    .filter((group) => group.identities.length > 0 || group.awaiting.length > 0);
}
