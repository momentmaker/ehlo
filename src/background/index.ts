import '@inboxsdk/core/background.js';
import { createResendProvider } from '../providers/resend';
import { chromeLocalArea } from '../settings/chrome-area';
import { createStore } from '../settings/store';
import { createAttachmentFetcher } from './attachments';
import { handleSend } from './handle-send';
import { isBackgroundRequest } from './protocol';
import type { BackgroundReply } from './protocol';
import { readIk } from './read-ik';
import { createRouter } from './router';

const store = createStore(chromeLocalArea);
const provider = createResendProvider((input, init) => fetch(input, init));
const fetchAttachment = createAttachmentFetcher((input, init) => fetch(input, init));
const route = createRouter({
  store,
  send: (payload) => handleSend(payload, { store, provider, fetchAttachment }),
  readIk,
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
