import type { WhoReply } from '../background/tab-protocol';
import type { DomainCheck } from '../domain/domain-check';
import { sameAddress } from '../settings/schema';
import { groupByAccount } from '../status/groups';
import { addressHealth, domainHealth, summaryChip } from '../status/health';
import type { Connection, GmailAlias, Identity, TestOutcome } from '../types';

export interface PanelTab {
  id: number | null;
  isGmail: boolean;
  // Null when the tab was not asked or did not answer.
  reply: WhoReply | null;
}

export interface PanelInput {
  tab: PanelTab;
  identities: Identity[];
  connections: Connection[];
  lastTests: Record<string, TestOutcome>;
  domainChecks: Record<string, DomainCheck>;
  aliases: Record<string, GmailAlias[]>;
  now: number;
}

export interface PanelRow {
  identity: Identity;
  // The most serious thing about the address.
  chip: { label: string; level: 'ok' | 'warn' | 'bad' | 'none' };
}

export interface PanelGroup {
  gmailAccount: string;
  rows: PanelRow[];
  awaiting: GmailAlias[];
}

export interface PanelModel {
  // The Gmail account of the tab in front, when it is known.
  account: string | null;
  needsReload: boolean;
  firstRun: boolean;
  groups: PanelGroup[];
  showSent: boolean;
}

export function buildPanel(input: PanelInput): PanelModel {
  const { tab, identities, connections, lastTests, domainChecks, aliases, now } = input;
  const account = tab.reply?.gmailAccount ?? null;
  const all = groupByAccount({ identities, aliases, now });
  const shown =
    account === null ? all : all.filter((group) => sameAddress(group.gmailAccount, account));

  return {
    account,
    needsReload: tab.isGmail && tab.reply === null,
    firstRun: identities.length === 0,
    groups: shown.map((group) => ({
      gmailAccount: group.gmailAccount,
      rows: group.identities.map((identity) => ({
        identity,
        chip: summaryChip(
          addressHealth({
            connection: connections.find((connection) => connection.id === identity.connectionId),
            lastTest: lastTests[identity.id],
            now,
          }),
          domainHealth(domainChecks[identity.id]),
        ),
      })),
      awaiting: group.awaiting,
    })),
    showSent: tab.reply?.sentAvailable ?? false,
  };
}
