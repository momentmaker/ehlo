import { describeFailure } from '../send/failure-text';
import { connectionInUse, replaceConnectionKey, sameAddress } from '../settings/schema';
import type { Store } from '../settings/store';
import type { Connection, Identity, SendResult, Settings, TestOutcome } from '../types';
import { applyAddressForm, validateAddressForm } from './address-form-model';
import type { AddressFormValues, Stored } from './address-form-model';

export interface ActionDeps {
  store: Store;
  newId(): string;
  now(): number;
  sendTestMessage(identity: Identity, connection: Connection): Promise<SendResult>;
}

// A passed test says nothing about an address once it sends from elsewhere or with another key.
function sendsDifferently(before: Identity, after: Identity): boolean {
  return !sameAddress(before.address, after.address) || before.connectionId !== after.connectionId;
}

// Each action reads what is stored at that moment, because another tab may have changed it
// since this page was drawn. A returned string is a problem to show; null means done.
export function createActions(deps: ActionDeps) {
  const { store } = deps;

  async function stored(): Promise<Stored> {
    const [identities, connections] = await Promise.all([
      store.getIdentities(),
      store.getConnections(),
    ]);
    return { identities, connections };
  }

  return {
    async saveAddress(values: AddressFormValues, editingId: string | null): Promise<string | null> {
      const current = await stored();
      const problem = validateAddressForm(values, current, editingId);
      if (problem !== null) return problem;
      const next = applyAddressForm(values, current, editingId, {
        identity: deps.newId(),
        connection: deps.newId(),
      });
      await store.saveConnections(next.connections);
      await store.saveIdentities(next.identities);

      const before = current.identities.find((identity) => identity.id === editingId);
      const after = next.identities.find((identity) => identity.id === editingId);
      if (before && after && sendsDifferently(before, after)) await store.forgetAddress(before.id);
      return null;
    },

    async removeAddress(id: string): Promise<void> {
      const identities = await store.getIdentities();
      await store.saveIdentities(identities.filter((identity) => identity.id !== id));
      await store.forgetAddress(id);
    },

    async sendTest(id: string): Promise<TestOutcome> {
      const { identities, connections } = await stored();
      const identity = identities.find((candidate) => candidate.id === id);
      if (!identity) return { at: deps.now(), ok: false, text: 'This address was removed.' };

      const connection = connections.find((candidate) => candidate.id === identity.connectionId);
      let outcome: TestOutcome;
      if (!connection || connection.apiKey === '') {
        outcome = {
          at: deps.now(),
          ok: false,
          text: 'This address has no API key. Edit it and choose a key.',
        };
      } else {
        let result: SendResult;
        try {
          result = await deps.sendTestMessage(identity, connection);
        } catch (error) {
          result = { ok: false, kind: 'network', detail: String(error) };
        }
        outcome = {
          at: deps.now(),
          ok: result.ok,
          text: result.ok
            ? `Resend accepted the test. Look for it in ${identity.gmailAccount}, and in Spam if it is not in the inbox.`
            : describeFailure(result, identity),
        };
      }
      await store.saveLastTest(id, outcome);
      return outcome;
    },

    async replaceKey(connectionId: string, apiKey: string): Promise<string | null> {
      if (apiKey.trim() === '') return 'Enter the new key first.';
      const connections = await store.getConnections();
      if (!connections.some((connection) => connection.id === connectionId)) {
        return 'That key was removed in another tab.';
      }
      await store.saveConnections(replaceConnectionKey(connections, connectionId, apiKey));
      for (const identity of await store.getIdentities()) {
        if (identity.connectionId === connectionId) await store.forgetAddress(identity.id);
      }
      return null;
    },

    async removeConnection(connectionId: string): Promise<string | null> {
      if (connectionInUse(await store.getIdentities(), connectionId)) {
        return 'An address still sends through this key. Edit that address or remove it first.';
      }
      const connections = await store.getConnections();
      await store.saveConnections(
        connections.filter((connection) => connection.id !== connectionId),
      );
      return null;
    },

    saveSettings(settings: Settings): Promise<void> {
      return store.saveSettings(settings);
    },
  };
}

export type Actions = ReturnType<typeof createActions>;
