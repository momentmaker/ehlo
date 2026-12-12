import { sameAddress } from '../settings/schema';
import type { Store } from '../settings/store';
import type { ComposeConfig, SendPayload, SendResult } from '../types';
import type { BackgroundRequest } from './protocol';

export interface RouterDeps {
  store: Store;
  send(payload: SendPayload): Promise<SendResult>;
  readIk(tabId: number): Promise<string | null>;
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
        const [identities, settings, apiKey] = await Promise.all([
          deps.store.getIdentities(),
          deps.store.getSettings(),
          deps.store.getApiKey(),
        ]);
        const config: ComposeConfig = {
          identities: identities.filter((identity) =>
            sameAddress(identity.gmailAccount, request.gmailAccount),
          ),
          settings,
          hasApiKey: apiKey !== null,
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
    }
  };
}
