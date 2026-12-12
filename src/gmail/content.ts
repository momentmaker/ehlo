import * as InboxSDK from '@inboxsdk/core';
import { startCountdown } from '../send/countdown';
import { createSendFlow } from '../send/send-flow';
import type { PageNotice } from '../send/send-flow';
import { createBackgroundClient } from './background-client';
import { draftIdOf } from './compose-fields';
import { createComposeHandle } from './compose-handle';
import { startComposeWatch, unclaimedComposeForms } from './compose-watch';
import { adaptComposeView } from './inboxsdk-adapter';
import { INBOXSDK_APP_ID } from './inboxsdk-app-id';
import { createLeaveGuard } from './leave-guard';
import { createOriginalMessageLoader } from './original-message';
import { createPageBanner } from './page-banner';
import { claimPage } from './page-claim';
import { createPageFetcher } from './page-fetch';

const NOT_ACTIVE =
  'ehlo is not active in a compose window on this page. Mail sent from it goes out from your Gmail address. Reloading Gmail usually fixes this.';
const RELOADED =
  'ehlo was updated or turned off. Reload this Gmail tab to keep sending from your own address.';
const TWO_COPIES =
  'Two copies of ehlo are installed, and this one has stepped aside so that nothing is sent twice. Remove or turn off one of them at chrome://extensions, then reload Gmail.';
const WATCH_INTERVAL_MS = 2_000;
const CHECKS_BEFORE_WARNING = 3;
const SENT_NOTICE_MS = 10_000;

const banner = createPageBanner(document);

function start(): void {
  const client = createBackgroundClient(
    (request) => chrome.runtime.sendMessage(request),
    () => banner.show('reloaded', RELOADED),
  );
  const fetcher = createPageFetcher((input, init) => fetch(input, init));
  const leaveGuard = createLeaveGuard(window);
  const claimed = new Set<Element>();
  let accountUsesEhlo = true;
  let accountKey: string | null = null;
  let noticesShown = 0;

  async function readIk(): Promise<string | null> {
    accountKey ??= await client.readIk();
    return accountKey;
  }

  function notify(notice: PageNotice): void {
    noticesShown += 1;
    const key = `notice-${noticesShown}`;
    if (notice.kind === 'unsent') {
      banner.show(key, notice.text);
      return;
    }
    banner.show(key, notice.text, 'info');
    setTimeout(() => banner.hide(key), SENT_NOTICE_MS);
  }

  startComposeWatch({
    countUnclaimed: () => (accountUsesEhlo ? unclaimedComposeForms(document, claimed) : 0),
    onChange: (unattended) => {
      if (unattended) banner.show('inactive', NOT_ACTIVE);
      else banner.hide('inactive');
    },
    intervalMs: WATCH_INTERVAL_MS,
    checksBeforeWarning: CHECKS_BEFORE_WARNING,
  });

  InboxSDK.load(2, INBOXSDK_APP_ID).then(
    (sdk) => {
      const gmailAccount = sdk.User.getEmailAddress();
      const loadOriginal = createOriginalMessageLoader({
        base: location.origin + location.pathname,
        readIk,
        fetchText: fetcher.text,
      });

      client.loadConfig(gmailAccount).then(
        (config) => {
          accountUsesEhlo = config.identities.length > 0;
        },
        () => undefined,
      );

      sdk.Compose.registerComposeViewHandler((composeView) => {
        const element = composeView.getElement();
        if (claimed.has(element)) return;

        const owner = {};
        const compose = createComposeHandle({
          view: adaptComposeView(composeView),
          gmailAccount,
          baseUrl: location.href,
          loadOriginal,
          fetchBytes: fetcher.bytes,
          setBusy: (busy) => leaveGuard.set(owner, busy),
        });
        claimed.add(element);
        composeView.on('destroy', () => {
          claimed.delete(element);
        });

        void createSendFlow({
          compose,
          gmailAccount,
          loadConfig: () => client.loadConfig(gmailAccount),
          wasDraftSent: client.wasDraftSent,
          send: client.send,
          startCountdown,
          newIdempotencyKey: () => crypto.randomUUID(),
          recallFrom: async () => {
            const draftId = draftIdOf(element);
            return draftId === null ? null : client.recallFrom(draftId);
          },
          rememberFrom: (address) => {
            const draftId = draftIdOf(element);
            if (draftId === null) return;
            client.rememberFrom(draftId, address).catch((error: unknown) => {
              console.warn('ehlo: could not remember the From choice', error);
            });
          },
          notify,
          now: () => Date.now(),
          openSetup: (alias) => {
            client.openSetup({ gmailAccount, ...alias }).catch((error: unknown) => {
              console.warn('ehlo: could not open the options page', error);
            });
          },
        }).start();
      });
    },
    (error: unknown) => {
      console.error('ehlo: InboxSDK did not load', error);
    },
  );
}

if (claimPage(document.documentElement, chrome.runtime.id)) start();
else banner.show('two-copies', TWO_COPIES);
