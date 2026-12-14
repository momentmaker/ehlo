import type { Store } from '../settings/store';
import { accountNeedsAttention } from '../status/health';
import type { WhoReply } from './tab-protocol';

const ATTENTION = '!';

export interface BadgeDeps {
  gmailTabIds(): Promise<number[]>;
  ask(tabId: number): Promise<WhoReply | null>;
  store: Pick<Store, 'getIdentities' | 'getConnections' | 'getLastTests'>;
  setBadge(tabId: number, text: string): Promise<void>;
  now(): number;
}

export interface BadgeUpdater {
  // Every Gmail tab.
  refresh(): Promise<void>;
  // One tab, such as the one whose content script has just started.
  refreshTab(tabId: number): Promise<void>;
}

export function createBadgeUpdater(deps: BadgeDeps): BadgeUpdater {
  function stored() {
    return Promise.all([
      deps.store.getIdentities(),
      deps.store.getConnections(),
      deps.store.getLastTests(),
    ]);
  }

  async function badgeTab(
    tabId: number,
    [identities, connections, lastTests]: Awaited<ReturnType<typeof stored>>,
  ): Promise<void> {
    const reply = await deps.ask(tabId);
    const attention =
      reply === null ||
      (reply.gmailAccount !== null &&
        accountNeedsAttention({
          gmailAccount: reply.gmailAccount,
          identities,
          connections,
          lastTests,
          now: deps.now(),
        }));
    // A tab can close between being listed and being badged.
    await deps.setBadge(tabId, attention ? ATTENTION : '').catch(() => undefined);
  }

  return {
    async refresh() {
      const [tabIds, data] = await Promise.all([deps.gmailTabIds(), stored()]);
      await Promise.all(tabIds.map((tabId) => badgeTab(tabId, data)));
    },
    async refreshTab(tabId) {
      await badgeTab(tabId, await stored());
    },
  };
}
