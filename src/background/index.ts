import '@inboxsdk/core/background.js';
import { terminalIsOpen } from '../batch/agent-settings';
import { HOST_NAME } from '../batch/bridge';
import { AGENT_SETTINGS_KEY, createBatchStore } from '../batch/store';
import { PROVIDERS } from '../providers/registry';
import { chromeLocalArea } from '../settings/chrome-area';
import { createStore } from '../settings/store';
import { askTab } from '../status/tab-status';
import type { SendPayload, SendResult } from '../types';
import { createAgentLink } from './agent-link';
import { createAgentRequests } from './agent-requests';
import { createAttachmentFetcher } from './attachments';
import { createBadgeUpdater } from './badge';
import { createBatchRunner } from './batch-runner';
import { handleSend } from './handle-send';
import { keepAwake, laterAwake } from './keep-awake';
import { isPageRequest, mayAsk } from './page-protocol';
import { createPageRequests } from './page-requests';
import { isBackgroundRequest } from './protocol';
import type { BackgroundReply } from './protocol';
import { readIk } from './read-ik';
import { createRestart } from './restart';
import { createRouter } from './router';
import { showBatch } from './show-batch';

const store = createStore(chromeLocalArea);
const fetchFromWorker: typeof fetch = (input, init) => fetch(input, init);
const fetchAttachment = createAttachmentFetcher(fetchFromWorker);

const badge = createBadgeUpdater({
  gmailTabIds: async () => {
    // Not filtered by load state: Gmail reports itself as loading for long stretches, and a tab
    // that is skipped then would keep a wrong badge.
    const tabs = await chrome.tabs.query({ url: 'https://mail.google.com/*', discarded: false });
    return tabs.flatMap((tab) => (tab.id === undefined ? [] : [tab.id]));
  },
  ask: (tabId) => askTab((id, request) => chrome.tabs.sendMessage(id, request), tabId),
  store,
  // Without a text of its own a tab shows the icon's, which says when the terminal may send.
  setBadge: (tabId, text) => chrome.action.setBadgeText({ tabId, text: text || undefined }),
  now: () => Date.now(),
});

function warnAboutBadge(error: unknown): void {
  console.warn('ehlo: could not update the badge', error);
}

function refreshBadges(): void {
  badge.refresh().catch(warnAboutBadge);
}

const restart = createRestart({
  area: chromeLocalArea,
  openOptions: async () => {
    await chrome.tabs.create({ url: `${chrome.runtime.getURL('options.html')}#agents` });
  },
  reload: () => chrome.runtime.reload(),
});
restart.started.catch((error: unknown) => {
  console.warn('ehlo: could not open the options again', error);
});

function send(payload: SendPayload): Promise<SendResult> {
  return restart.during(() =>
    handleSend(payload, {
      store,
      providerFor: (name) => PROVIDERS[name].create(fetchFromWorker),
      fetchAttachment,
    }),
  );
}

const batchStore = createBatchStore(chromeLocalArea);
const runner = createBatchRunner({
  store: batchStore,
  getIdentities: store.getIdentities,
  getSettings: store.getSettings,
  // No page is waiting for the answer, so nothing else keeps the worker running.
  send: async (payload) => {
    const rest = keepAwake();
    try {
      return await send(payload);
    } finally {
      rest();
    }
  },
  now: () => Date.now(),
  later: laterAwake,
  newKey: () => crypto.randomUUID(),
});

const link = createAgentLink({
  wanted: async () =>
    (await batchStore.getSettings()).enabled &&
    (await chrome.permissions.contains({ permissions: ['nativeMessaging'] })),
  connector: () =>
    typeof chrome.runtime.connectNative === 'function'
      ? () => chrome.runtime.connectNative(HOST_NAME)
      : null,
  whyDisconnected: () => chrome.runtime.lastError?.message ?? '',
  hello: async () => ({
    instance: await batchStore.getInstance(() => crypto.randomUUID().slice(0, 8)),
    version: chrome.runtime.getManifest().version,
  }),
  answer: createAgentRequests({ runner, showBatch, now: () => Date.now() }),
  later: (run, ms) => void setTimeout(run, ms),
});

const TIDY_EVERY_MS = 60 * 60 * 1000;
let terminalCloses: ReturnType<typeof setTimeout> | undefined;

async function showTerminalState(): Promise<void> {
  const settings = await batchStore.getSettings();
  const now = Date.now();
  const open = terminalIsOpen(settings, now);
  clearTimeout(terminalCloses);
  if (open) {
    terminalCloses = setTimeout(refreshTerminalState, (settings.terminalUntil ?? now) - now);
  }
  await chrome.action.setBadgeText({ text: open ? 'ON' : '' });
}

function refreshTerminalState(): void {
  showTerminalState().catch(warnAboutBadge);
}

const answerPage = createPageRequests({
  store: batchStore,
  runner,
  link,
  terminalChanged: showTerminalState,
  restart: () => restart.now(),
});

function syncLink(): void {
  link.sync().catch((error: unknown) => {
    console.warn('ehlo: could not reach the command', error);
  });
}

const route = createRouter({
  store,
  send,
  readIk,
  tabReady: (tabId) => {
    if (tabId === null) refreshBadges();
    else badge.refreshTab(tabId).catch(warnAboutBadge);
  },
  openOptions: async (fragment) => {
    await chrome.tabs.create({ url: chrome.runtime.getURL('options.html') + fragment });
  },
});

void chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });

function answerFor(
  message: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> | null {
  if (sender.id !== chrome.runtime.id) return null;
  if (isPageRequest(message)) {
    return mayAsk(message, sender.url, chrome.runtime.getURL('')) ? answerPage(message) : null;
  }
  return isBackgroundRequest(message) ? route(message, { tabId: sender.tab?.id ?? null }) : null;
}

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  const answer = answerFor(message, sender);
  if (answer === null) return false;
  answer.then(
    (value) => sendResponse({ status: 'ok', value } satisfies BackgroundReply),
    (error: unknown) =>
      sendResponse({ status: 'error', error: String(error) } satisfies BackgroundReply),
  );
  return true;
});

const BADGE_DEPENDS_ON = ['identities', 'connections', 'lastTests'];

void chrome.action.setBadgeBackgroundColor({ color: '#e9a100' });
chrome.runtime.onInstalled.addListener(refreshBadges);
chrome.runtime.onStartup.addListener(refreshBadges);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (BADGE_DEPENDS_ON.some((key) => key in changes)) refreshBadges();
  if (AGENT_SETTINGS_KEY in changes) refreshTerminalState();
});

chrome.permissions.onAdded.addListener(syncLink);
chrome.permissions.onRemoved.addListener(syncLink);
setInterval(() => {
  runner.tidy().catch((error: unknown) => console.warn('ehlo: could not tidy up batches', error));
}, TIDY_EVERY_MS);
runner
  .recover()
  .catch((error: unknown) => console.warn('ehlo: could not look at unfinished batches', error))
  .finally(syncLink);
refreshTerminalState();
