import { sameAddress } from '../settings/schema';
import type { Store } from '../settings/store';
import type { ComposeConfig, SendPayload, SendResult } from '../types';
import type { BackgroundRequest } from './protocol';

export interface RouterDeps {
  store: Store;
  send(payload: SendPayload): Promise<SendResult>;
}

export function createRouter(deps: RouterDeps): (request: BackgroundRequest) => Promise<unknown> {
  return async (request) => {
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
    }
  };
}
