import { providerLabel } from '../providers/registry';
import { cleanAliases, isValidAddress, MAX_SIGNATURE_HTML, sameAddress } from '../settings/schema';
import { setupFragment } from '../settings/setup-link';
import type { Store } from '../settings/store';
import type { ComposeConfig, SendPayload, SendResult } from '../types';
import type { BackgroundRequest } from './protocol';

export interface RouterDeps {
  store: Store;
  send(payload: SendPayload): Promise<SendResult>;
  readIk(tabId: number): Promise<string | null>;
  openOptions(fragment: string): Promise<void>;
  // A Gmail tab's content script has started.
  tabReady(tabId: number | null): void;
}

export interface RequestContext {
  tabId: number | null;
}

const NO_TAB: RequestContext = { tabId: null };

export function createRouter(
  deps: RouterDeps,
): (request: BackgroundRequest, context?: RequestContext) => Promise<unknown> {
  return async (request, context = NO_TAB) => {
    switch (request.type) {
      case 'ehlo/get-compose-config': {
        const [identities, connections, settings, dismissedNudges, gmailSignatures] =
          await Promise.all([
            deps.store.getIdentities(),
            deps.store.getConnections(),
            deps.store.getSettings(),
            deps.store.getDismissedNudges(),
            deps.store.getGmailSignatures(),
          ]);
        const config: ComposeConfig = {
          identities: identities
            .filter((identity) => sameAddress(identity.gmailAccount, request.gmailAccount))
            .map((identity) => {
              const connection = connections.find(
                (candidate) => candidate.id === identity.connectionId,
              );
              return {
                ...identity,
                providerLabel: connection ? providerLabel(connection.provider) : '',
                ready: connection !== undefined && connection.apiKey !== '',
              };
            }),
          settings,
          dismissedNudges,
          gmailSignatures: Object.values(gmailSignatures[request.gmailAccount.toLowerCase()] ?? {}),
        };
        return config;
      }
      case 'ehlo/was-draft-sent':
        return deps.store.wasDraftSent(request.draftId);
      case 'ehlo/send':
        return deps.send(request.payload);
      case 'ehlo/read-ik':
        return context.tabId === null ? null : deps.readIk(context.tabId);
      case 'ehlo/remember-from':
        return deps.store.rememberFrom(request.draftId, request.address);
      case 'ehlo/recall-from':
        return deps.store.recallFrom(request.draftId);
      case 'ehlo/open-setup':
        return deps.openOptions(setupFragment(request));
      case 'ehlo/report-aliases':
        if (!isValidAddress(request.gmailAccount)) return undefined;
        return deps.store.saveGmailAliases(request.gmailAccount, cleanAliases(request.aliases));
      case 'ehlo/report-signature': {
        const { gmailAccount, address, html } = request;
        if (!isValidAddress(gmailAccount) || !isValidAddress(address)) return undefined;
        if (typeof html !== 'string' || html === '' || html.length > MAX_SIGNATURE_HTML) {
          return undefined;
        }
        return deps.store.saveGmailSignature(gmailAccount, address, html);
      }
      case 'ehlo/dismiss-nudge':
        return deps.store.dismissNudge(request.key);
      case 'ehlo/hello':
        deps.tabReady(context.tabId);
        return undefined;
    }
  };
}
