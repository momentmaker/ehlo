import '@inboxsdk/core/background.js';
import { PROVIDERS } from '../providers/registry';
import { chromeLocalArea } from '../settings/chrome-area';
import { createStore } from '../settings/store';
import { askTab } from '../status/tab-status';
import { createAttachmentFetcher } from './attachments';
import { createBadgeUpdater } from './badge';
import { handleSend } from './handle-send';
import { isBackgroundRequest } from './protocol';
import type { BackgroundReply } from './protocol';
import { readIk } from './read-ik';
import { createRouter } from './router';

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
  setBadge: (tabId, text) => chrome.action.setBadgeText({ tabId, text }),
  now: () => Date.now(),
});

function warnAboutBadge(error: unknown): void {
  console.warn('ehlo: could not update the badge', error);
}

function refreshBadges(): void {
  badge.refresh().catch(warnAboutBadge);
}

const route = createRouter({
  store,
  send: (payload) =>
    handleSend(payload, {
      store,
      providerFor: (name) => PROVIDERS[name].create(fetchFromWorker),
      fetchAttachment,
    }),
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

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !isBackgroundRequest(message)) return false;
  route(message, { tabId: sender.tab?.id ?? null }).then(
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
  if (area === 'local' && BADGE_DEPENDS_ON.some((key) => key in changes)) refreshBadges();
});
