import type { PageRequest } from '../background/page-protocol';
import type { TabRequest } from '../background/tab-protocol';
import { createBatchStore } from '../batch/store';
import { chromeLocalArea } from '../settings/chrome-area';
import { setupFragment } from '../settings/setup-link';
import { createStore } from '../settings/store';
import { askTab } from '../status/tab-status';
import { GUIDE_URL } from '../ui/links';
import { agentsStrip } from './agents-strip';
import { buildPanel } from './panel-model';
import type { PanelTab } from './panel-model';
import { panelView } from './panel-view';

const store = createStore(chromeLocalArea);
const batchStore = createBatchStore(chromeLocalArea);

function sendToTab(tabId: number, request: TabRequest): Promise<unknown> {
  return chrome.tabs.sendMessage(tabId, request);
}

// Chrome reveals a tab's address only where ehlo has access, which is exactly Gmail.
async function tabInFront(): Promise<PanelTab> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const id = tab?.id ?? null;
  const isGmail = tab?.url?.startsWith('https://mail.google.com/') ?? false;
  const reply = isGmail && id !== null ? await askTab(sendToTab, id) : null;
  return { id, isGmail, reply };
}

function openTab(url: string): void {
  void chrome.tabs.create({ url });
  window.close();
}

async function render(): Promise<void> {
  const [tab, identities, connections, lastTests, aliases, domainChecks, agentSettings, batches] =
    await Promise.all([
      tabInFront(),
      store.getIdentities(),
      store.getConnections(),
      store.getLastTests(),
      store.getGmailAliases(),
      store.getDomainChecks(),
      batchStore.getSettings(),
      batchStore.getBatches(),
    ]);
  const options = chrome.runtime.getURL('options.html');
  const model = buildPanel({
    tab,
    identities,
    connections,
    lastTests,
    domainChecks,
    aliases,
    now: Date.now(),
  });

  const panel = document.getElementById('panel');
  if (!panel) throw new Error('popup.html is missing #panel');
  panel.replaceChildren(
    ...agentsStrip(
      { settings: agentSettings, batches, now: Date.now() },
      {
        onCloseTerminal: () => {
          const request: PageRequest = { type: 'ehlo/agents-close-terminal' };
          void chrome.runtime.sendMessage(request).then(render);
        },
        onOpenBatch: (id) => openTab(`${chrome.runtime.getURL('review.html')}#${id}`),
      },
    ),
    ...panelView(model, {
      onReload: () => {
        if (tab.id !== null) void chrome.tabs.reload(tab.id);
        window.close();
      },
      onSetUp: (request) => openTab(request === null ? options : options + setupFragment(request)),
      onShowSent: () => {
        if (tab.id !== null) void sendToTab(tab.id, { type: 'ehlo/show-sent' });
        window.close();
      },
      onOptions: () => openTab(options),
      onGuide: () => openTab(GUIDE_URL),
    }),
  );
}

document
  .getElementById('open-options')
  ?.addEventListener('click', () => openTab(chrome.runtime.getURL('options.html')));
render().catch((error: unknown) => {
  const panel = document.getElementById('panel');
  if (panel) panel.textContent = `ehlo could not show this panel. ${String(error)}`;
});
