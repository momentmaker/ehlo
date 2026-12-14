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

export function createBadgeUpdater(deps: BadgeDeps): { refresh(): Promise<void> } {
  return {
    async refresh() {
      const [tabIds, identities, connections, lastTests] = await Promise.all([
        deps.gmailTabIds(),
        deps.store.getIdentities(),
        deps.store.getConnections(),
        deps.store.getLastTests(),
      ]);
      await Promise.all(
        tabIds.map(async (tabId) => {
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
        }),
      );
    },
  };
}
