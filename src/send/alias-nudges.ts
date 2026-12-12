import type { GmailAlias } from '../types';
import { aliasesAwaitingSetup } from './from-entries';

export interface AliasNudge {
  key: string;
  alias: GmailAlias;
  text: string;
}

export function aliasNudges(input: {
  gmailAccount: string;
  addresses: string[];
  gmailAliases: GmailAlias[];
  dismissed: string[];
  now: number;
}): AliasNudge[] {
  return aliasesAwaitingSetup(input)
    .map((alias) => ({
      key: `${input.gmailAccount.toLowerCase()}|${alias.address.toLowerCase()}`,
      alias,
      text: `Gmail may stop sending as ${alias.address} in January 2027. Set it up in ehlo to keep using it.`,
    }))
    .filter((nudge) => !input.dismissed.includes(nudge.key));
}
