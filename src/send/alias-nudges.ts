import type { GmailAlias } from '../types';
import { aliasesAwaitingSetup } from './from-entries';

export interface AliasNudge {
  keys: string[];
  aliases: GmailAlias[];
  text: string;
}

function listed(addresses: string[]): string {
  if (addresses.length <= 1) return addresses.join('');
  return `${addresses.slice(0, -1).join(', ')} and ${addresses[addresses.length - 1]}`;
}

export function aliasNudge(input: {
  gmailAccount: string;
  addresses: string[];
  gmailAliases: GmailAlias[];
  dismissed: string[];
  now: number;
}): AliasNudge | null {
  const keyOf = (alias: GmailAlias): string =>
    `${input.gmailAccount.toLowerCase()}|${alias.address.toLowerCase()}`;
  const aliases = aliasesAwaitingSetup(input).filter(
    (alias) => !input.dismissed.includes(keyOf(alias)),
  );
  if (aliases.length === 0) return null;

  const several = aliases.length > 1;
  return {
    keys: aliases.map(keyOf),
    aliases,
    text: `Gmail may stop sending as ${listed(aliases.map((alias) => alias.address))} in January 2027. Set ${several ? 'them' : 'it'} up in ehlo to keep using ${several ? 'them' : 'it'}.`,
  };
}
