import { isDomainCheck } from '../domain/domain-check';
import type { DomainCheck } from '../domain/domain-check';
import type { Connection, GmailAlias, Identity, Settings, TestOutcome } from '../types';
import { LEGACY_CONNECTION_ID, normalizeSettings, pickColor, sameAddress } from './schema';

export interface KeyValueArea {
  get(keys: string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export const MAX_SENT_DRAFT_IDS = 50;
export const MAX_REMEMBERED_FROM = 50;
export const MAX_DISMISSED_NUDGES = 200;
export const MAX_GMAIL_SIGNATURES = 50;

type SignaturesByAccount = Record<string, Record<string, string>>;

type FromChoice = [draftId: string, address: string];

export function createStore(area: KeyValueArea) {
  async function read(key: string): Promise<unknown> {
    return (await area.get([key]))[key];
  }

  async function readRecord<T>(key: string): Promise<Record<string, T>> {
    const stored = await read(key);
    return typeof stored === 'object' && stored !== null && !Array.isArray(stored)
      ? (stored as Record<string, T>)
      : {};
  }

  async function readDomainChecks(): Promise<Record<string, DomainCheck>> {
    const stored = await readRecord<unknown>('domainChecks');
    const known: Record<string, DomainCheck> = {};
    for (const [id, check] of Object.entries(stored)) if (isDomainCheck(check)) known[id] = check;
    return known;
  }

  async function readGmailSignatures(): Promise<SignaturesByAccount> {
    const stored = await readRecord<unknown>('gmailSignatures');
    const known: SignaturesByAccount = {};
    for (const [account, byAddress] of Object.entries(stored)) {
      if (typeof byAddress !== 'object' || byAddress === null || Array.isArray(byAddress)) continue;
      known[account] = Object.fromEntries(
        Object.entries(byAddress as Record<string, unknown>).filter(
          (entry): entry is [string, string] => typeof entry[1] === 'string',
        ),
      );
    }
    return known;
  }

  let conversion: Promise<void> | null = null;

  async function convertLegacyData(): Promise<void> {
    const stored = await area.get(['resendApiKey', 'connections', 'identities']);
    const legacyKey = typeof stored.resendApiKey === 'string' ? stored.resendApiKey : '';
    const connections = Array.isArray(stored.connections)
      ? (stored.connections as Connection[])
      : [];
    const identities = Array.isArray(stored.identities)
      ? (stored.identities as (Omit<Identity, 'connectionId' | 'color'> & Partial<Identity>)[])
      : [];
    const incomplete = identities.some(
      (identity) => identity.connectionId === undefined || identity.color === undefined,
    );
    if (legacyKey === '' && !incomplete) return;

    const converted: Connection[] =
      legacyKey !== '' && connections.length === 0
        ? [{ id: LEGACY_CONNECTION_ID, provider: 'resend', label: 'Resend', apiKey: legacyKey }]
        : connections;
    const fallbackConnection = converted[0]?.id ?? '';

    const completed: Identity[] = [];
    for (const identity of identities) {
      const usedInAccount = completed
        .filter((other) => sameAddress(other.gmailAccount, identity.gmailAccount))
        .map((other) => other.color);
      completed.push({
        ...identity,
        connectionId: identity.connectionId ?? fallbackConnection,
        color: identity.color ?? pickColor(usedInAccount),
      });
    }

    await area.set({ connections: converted, identities: completed, resendApiKey: '' });
  }

  function converted(): Promise<void> {
    conversion ??= convertLegacyData();
    return conversion;
  }

  async function sentDraftIds(): Promise<string[]> {
    const stored = await read('sentDraftIds');
    return Array.isArray(stored) ? (stored as string[]) : [];
  }

  async function fromChoices(): Promise<FromChoice[]> {
    const stored = await read('fromByDraft');
    return Array.isArray(stored) ? (stored as FromChoice[]) : [];
  }

  return {
    async getIdentities(): Promise<Identity[]> {
      await converted();
      const stored = await read('identities');
      return Array.isArray(stored) ? (stored as Identity[]) : [];
    },

    saveIdentities(identities: Identity[]): Promise<void> {
      return area.set({ identities });
    },

    async getSettings(): Promise<Settings> {
      return normalizeSettings(await read('settings'));
    },

    saveSettings(settings: Settings): Promise<void> {
      return area.set({ settings: normalizeSettings(settings) });
    },

    async getConnections(): Promise<Connection[]> {
      await converted();
      const stored = await read('connections');
      return Array.isArray(stored) ? (stored as Connection[]) : [];
    },

    saveConnections(connections: Connection[]): Promise<void> {
      return area.set({ connections });
    },

    async wasDraftSent(draftId: string): Promise<boolean> {
      return (await sentDraftIds()).includes(draftId);
    },

    async recordSentDraft(draftId: string): Promise<void> {
      const others = (await sentDraftIds()).filter((id) => id !== draftId);
      await area.set({ sentDraftIds: [...others, draftId].slice(-MAX_SENT_DRAFT_IDS) });
    },

    async recallFrom(draftId: string): Promise<string | null> {
      const choice = (await fromChoices()).find(([id]) => id === draftId);
      return choice ? choice[1] : null;
    },

    async rememberFrom(draftId: string, address: string): Promise<void> {
      const others = (await fromChoices()).filter(([id]) => id !== draftId);
      const kept: FromChoice[] = [...others, [draftId, address]];
      await area.set({ fromByDraft: kept.slice(-MAX_REMEMBERED_FROM) });
    },

    async getGmailAliases(): Promise<Record<string, GmailAlias[]>> {
      const stored = await read('gmailAliases');
      return typeof stored === 'object' && stored !== null
        ? (stored as Record<string, GmailAlias[]>)
        : {};
    },

    async saveGmailAliases(gmailAccount: string, aliases: GmailAlias[]): Promise<void> {
      const stored = await read('gmailAliases');
      const byAccount =
        typeof stored === 'object' && stored !== null
          ? (stored as Record<string, GmailAlias[]>)
          : {};
      await area.set({ gmailAliases: { ...byAccount, [gmailAccount.toLowerCase()]: aliases } });
    },

    async getDismissedNudges(): Promise<string[]> {
      const stored = await read('dismissedNudges');
      return Array.isArray(stored) ? (stored as string[]) : [];
    },

    async dismissNudge(key: string): Promise<void> {
      const stored = await read('dismissedNudges');
      const others = (Array.isArray(stored) ? (stored as string[]) : []).filter(
        (entry) => entry !== key,
      );
      await area.set({ dismissedNudges: [...others, key].slice(-MAX_DISMISSED_NUDGES) });
    },

    getGmailSignatures(): Promise<SignaturesByAccount> {
      return readGmailSignatures();
    },

    async saveGmailSignature(gmailAccount: string, address: string, html: string): Promise<void> {
      const all = await readGmailSignatures();
      const account = gmailAccount.toLowerCase();
      const others = Object.entries(all[account] ?? {}).filter(
        ([known]) => known !== address.toLowerCase(),
      );
      const kept: [string, string][] = [...others, [address.toLowerCase(), html]];
      await area.set({
        gmailSignatures: {
          ...all,
          [account]: Object.fromEntries(kept.slice(-MAX_GMAIL_SIGNATURES)),
        },
      });
    },

    getLastTests(): Promise<Record<string, TestOutcome>> {
      return readRecord<TestOutcome>('lastTests');
    },

    async saveLastTest(identityId: string, outcome: TestOutcome): Promise<void> {
      const all = await readRecord<TestOutcome>('lastTests');
      await area.set({ lastTests: { ...all, [identityId]: outcome } });
    },

    getDomainChecks(): Promise<Record<string, DomainCheck>> {
      return readDomainChecks();
    },

    async saveDomainCheck(identityId: string, check: DomainCheck): Promise<void> {
      const all = await readDomainChecks();
      await area.set({ domainChecks: { ...all, [identityId]: check } });
    },

    async forgetTest(identityId: string): Promise<void> {
      const all = await readRecord<TestOutcome>('lastTests');
      const kept = Object.entries(all).filter(([id]) => id !== identityId);
      await area.set({ lastTests: Object.fromEntries(kept) });
    },

    async forgetAddress(identityId: string): Promise<void> {
      const [tests, checks] = await Promise.all([
        readRecord<TestOutcome>('lastTests'),
        readDomainChecks(),
      ]);
      const without = <T>(all: Record<string, T>): Record<string, T> =>
        Object.fromEntries(Object.entries(all).filter(([id]) => id !== identityId));
      await area.set({ lastTests: without(tests), domainChecks: without(checks) });
    },
  };
}

export type Store = ReturnType<typeof createStore>;
