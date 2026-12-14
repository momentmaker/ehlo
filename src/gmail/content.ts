import * as InboxSDK from '@inboxsdk/core';
import { aliasNudge } from '../send/alias-nudges';
import { startCountdown } from '../send/countdown';
import { createSendFlow } from '../send/send-flow';
import type { PageNotice } from '../send/send-flow';
import type { ComposeConfig, GmailAlias } from '../types';
import { createBackgroundClient } from './background-client';
import { draftIdOf } from './compose-fields';
import { createComposeHandle } from './compose-handle';
import { startComposeWatch, unclaimedComposeForms } from './compose-watch';
import { adaptComposeView } from './inboxsdk-adapter';
import { INBOXSDK_APP_ID } from './inboxsdk-app-id';
import { createLeaveGuard } from './leave-guard';
import { createOriginalMessageLoader } from './original-message';
import { createPageBanner } from './page-banner';
import type { BannerAction } from './page-banner';
import { claimPage } from './page-claim';
import { createPageFetcher } from './page-fetch';
import { createSentIcon } from './sent-icon';
import { createSentPlace } from './sent-place';
import type { SentPlace } from './sent-place';
import { answerTabRequest } from './tab-requests';

const NOT_ACTIVE =
  'ehlo is not active in a compose window on this page. Mail sent from it goes out from your Gmail address. Reloading Gmail usually fixes this.';
const RELOADED =
  'This tab was open before ehlo was updated or turned off. Reload it to keep sending from your own addresses.';
const TWO_COPIES =
  'Two copies of ehlo are installed, and this one has stepped aside so that nothing is sent twice. Remove or turn off one of them at chrome://extensions, then reload Gmail.';
const WATCH_INTERVAL_MS = 2_000;
const CHECKS_BEFORE_WARNING = 3;
const SENT_NOTICE_MS = 10_000;

const banner = createPageBanner(document);

function start(): void {
  const client = createBackgroundClient(
    (request) => chrome.runtime.sendMessage(request),
    () =>
      banner.show('reloaded', RELOADED, {
        actions: [{ label: 'Reload tab', run: () => location.reload() }],
      }),
  );
  const fetcher = createPageFetcher((input, init) => fetch(input, init));
  const leaveGuard = createLeaveGuard(window);
  const claimed = new Set<Element>();
  let accountUsesEhlo = true;
  let accountKey: string | null = null;
  let noticesShown = 0;
  let pageConfig: ComposeConfig | null = null;
  let aliasesSeen: GmailAlias[] = [];
  let aliasesReported = '';
  const signaturesReported = new Map<string, string>();
  let gmailAccountSeen: string | null = null;
  let sentPlace: SentPlace | null = null;

  chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id) return false;
    const reply = answerTabRequest(message, {
      gmailAccount: () => gmailAccountSeen,
      sentPlace: () => sentPlace,
    });
    if (reply === null) return false;
    sendResponse(reply);
    return false;
  });

  // Said twice: now, so the toolbar badge for this tab is settled early, and again once Gmail
  // has said who is signed in.
  client.hello().catch(() => undefined);

  function warn(what: string): (error: unknown) => void {
    return (error) => console.warn(`ehlo: could not ${what}`, error);
  }

  let nudgeSetAside = false;

  function showNudge(gmailAccount: string): void {
    if (pageConfig === null || nudgeSetAside) return;
    const config = pageConfig;
    const nudge = aliasNudge({
      gmailAccount,
      addresses: config.identities.map((identity) => identity.address),
      gmailAliases: aliasesSeen,
      dismissed: config.dismissedNudges,
      now: Date.now(),
    });
    if (nudge === null) return;
    const first = nudge.aliases[0];

    banner.show('nudge', nudge.text, {
      kind: 'heads-up',
      emphasis: nudge.aliases.map((alias) => alias.address),
      actions: [
        {
          label: 'Set up',
          run: () => {
            nudgeSetAside = true;
            banner.hide('nudge');
            if (first) {
              client.openSetup({ gmailAccount, ...first }).catch(warn('open the options page'));
            }
          },
        },
        {
          label: "Don't show again",
          run: () => {
            banner.hide('nudge');
            config.dismissedNudges.push(...nudge.keys);
            for (const key of nudge.keys) {
              client.dismissNudge(key).catch(warn('remember the dismissed notice'));
            }
          },
        },
      ],
    });
  }

  function noteAliases(gmailAccount: string, aliases: GmailAlias[]): void {
    const serialized = JSON.stringify(aliases);
    if (serialized === aliasesReported) return;
    aliasesReported = serialized;
    aliasesSeen = aliases;
    client.reportAliases(gmailAccount, aliases).catch(warn('report Gmail’s aliases'));
    showNudge(gmailAccount);
  }

  function noteGmailSignature(gmailAccount: string, address: string, html: string): void {
    const key = address.toLowerCase();
    if (signaturesReported.get(key) === html) return;
    signaturesReported.set(key, html);
    client
      .reportSignature(gmailAccount, address, html)
      .catch(warn('report the signature Gmail uses'));
  }

  async function readIk(): Promise<string | null> {
    accountKey ??= await client.readIk();
    return accountKey;
  }

  function notify(notice: PageNotice): void {
    noticesShown += 1;
    const key = `notice-${noticesShown}`;
    const emphasis = notice.address === undefined ? [] : [notice.address];
    if (notice.kind === 'unsent') {
      banner.show(key, notice.text, { emphasis });
      return;
    }
    const actions: BannerAction[] = sentPlace?.available()
      ? [{ label: 'View copy', run: () => sentPlace?.open() }]
      : [];
    banner.show(key, notice.text, { kind: 'done', emphasis, color: notice.color, actions });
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
      gmailAccountSeen = gmailAccount;
      client.hello().catch(() => undefined);
      const loadOriginal = createOriginalMessageLoader({
        base: location.origin + location.pathname,
        readIk,
        fetchText: fetcher.text,
      });

      const place = createSentPlace({
        gmailAccount,
        addSidebarItem: (name, onClick) =>
          sdk.NavMenu.SENT_MAIL.addNavItem({
            name,
            onClick,
            iconElement: createSentIcon(document),
          }),
        openSearch: (query) => {
          location.hash = `#search/${encodeURIComponent(query)}`;
        },
      });
      sentPlace = place;

      const loadConfig = async (): Promise<ComposeConfig> => {
        const config = await client.loadConfig(gmailAccount);
        accountUsesEhlo = config.identities.length > 0;
        pageConfig = config;
        place.update(config);
        return config;
      };

      loadConfig().then(
        () => showNudge(gmailAccount),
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
          reportGmailSignature: (address, html) => noteGmailSignature(gmailAccount, address, html),
        });
        claimed.add(element);
        noteAliases(gmailAccount, compose.gmailFromChoices());
        composeView.on('destroy', () => {
          claimed.delete(element);
        });

        createSendFlow({
          compose,
          gmailAccount,
          loadConfig,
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
            client.rememberFrom(draftId, address).catch(warn('remember the From choice'));
          },
          notify,
          now: () => Date.now(),
          openSetup: (alias) => {
            client.openSetup({ gmailAccount, ...alias }).catch(warn('open the options page'));
          },
        })
          .start()
          .catch((error: unknown) => {
            claimed.delete(element);
            console.error('ehlo: could not start in a compose window', error);
          });
      });
    },
    (error: unknown) => {
      console.error('ehlo: InboxSDK did not load', error);
    },
  );
}

if (claimPage(document.documentElement, chrome.runtime.id)) start();
else banner.show('two-copies', TWO_COPIES);
