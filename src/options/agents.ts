import type { LinkState } from '../background/agent-link';
import type { BackgroundReply } from '../background/protocol';
import type { PageRequest } from '../background/page-protocol';
import { TERMINAL_WINDOW_MS } from '../batch/agent-settings';
import type { AgentSettings } from '../batch/agent-settings';
import { AGENT_SETTINGS_KEY, BATCHES_KEY, createBatchStore } from '../batch/store';
import { chromeLocalArea } from '../settings/chrome-area';
import type { Store } from '../settings/store';
import { agentsView, keepUnsaved } from './agents-view';
import { markFocus, restoreFocus } from './focus';

const NATIVE = { permissions: ['nativeMessaging' as const] };
const ASK_AGAIN_MS = 3_000;
// A worker that was started without the permission has to stop first, and Chrome stops it only
// once nobody has spoken to it for 30 seconds.
const LEAVE_ALONE_MS = 35_000;

async function ask(request: PageRequest): Promise<unknown> {
  const reply = (await chrome.runtime.sendMessage(request)) as BackgroundReply | undefined;
  if (reply?.status === 'ok') return reply.value;
  throw new Error(reply?.error ?? 'ehlo did not answer. Reload this page.');
}

// For what nobody pressed a button for. It must not clear a message the page is showing about
// something else.
function quietly(work: () => Promise<void>): void {
  work().catch((error: unknown) => console.warn('ehlo: could not show the agents', error));
}

export function mountAgents(input: {
  region: HTMLElement;
  settings: Pick<Store, 'getIdentities'>;
  run(what: string, work: () => Promise<void>): void;
  announce(text: string): void;
}): { render(): Promise<void> } {
  const { region, run, announce } = input;
  const store = createBatchStore(chromeLocalArea);
  let link: LinkState = 'off';
  let shownLink: LinkState | null = null;
  let next: ReturnType<typeof setTimeout> | undefined;

  async function render(): Promise<void> {
    const [settings, identities, batches, usedToday] = await Promise.all([
      store.getSettings(),
      input.settings.getIdentities(),
      store.getBatches(),
      store.usedToday(Date.now()),
    ]);
    const active = document.activeElement;
    const focused = markFocus(document);
    const drawn = agentsView(
      {
        settings,
        identities,
        link,
        extensionId: chrome.runtime.id,
        usedToday,
        batches,
        now: Date.now(),
      },
      {
        onTurnOn: () => run('turn agents on', turnOn),
        onTurnOff: () => run('turn agents off', turnOff),
        onSave: async (choices) => {
          await change(choices);
          return store.getSettings();
        },
        onOpenTerminal: () =>
          run('change this', () => change({ terminalUntil: Date.now() + TERMINAL_WINDOW_MS })),
        onCloseTerminal: () =>
          run('turn this off', async () => {
            await ask({ type: 'ehlo/agents-close-terminal' });
          }),
        onOpenBatch: (id) => void chrome.tabs.create({ url: `review.html#${id}` }),
        onCopy: (text) =>
          run('copy this', async () => {
            await navigator.clipboard.writeText(text);
            announce(`Copied: ${text}`);
          }),
      },
    );
    keepUnsaved(region, drawn);
    region.replaceChildren(drawn);
    shownLink = link;
    // An element that was moved is still there, but has lost the focus.
    if (active instanceof HTMLElement && region.contains(active)) active.focus();
    else restoreFocus(region, focused);
  }

  async function change(settings: Partial<AgentSettings>): Promise<void> {
    link = (await ask({ type: 'ehlo/agents-change', change: settings })) as LinkState;
  }

  // Asks how the connection is until there is one. The command is set up in another window.
  async function watch(): Promise<void> {
    clearTimeout(next);
    if (!(await store.getSettings()).enabled) return;
    link = (await ask({ type: 'ehlo/agents-link' })) as LinkState;
    if (link !== shownLink) {
      await render();
      if (link === 'connected') announce('The ehlo command is connected.');
    }
    const wait = link === 'needs-restart' ? LEAVE_ALONE_MS : ASK_AGAIN_MS;
    next = setTimeout(() => quietly(watch), wait);
  }

  async function turnOn(): Promise<void> {
    // First, because Chrome only asks in answer to a press.
    if (!(await chrome.permissions.request(NATIVE))) {
      throw new Error('Chrome was not allowed to connect ehlo to programs on this computer.');
    }
    const [settings, identities] = await Promise.all([
      store.getSettings(),
      input.settings.getIdentities(),
    ]);
    const known = settings.identityIds.filter((id) => identities.some((one) => one.id === id));
    await change({
      enabled: true,
      identityIds: known.length > 0 ? known : identities.map((identity) => identity.id),
    });
    await render();
    await watch();
  }

  async function turnOff(): Promise<void> {
    clearTimeout(next);
    await change({ enabled: false });
    await chrome.permissions.remove(NATIVE);
    await render();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (AGENT_SETTINGS_KEY in changes || BATCHES_KEY in changes || 'identities' in changes) {
      quietly(render);
    }
  });
  quietly(watch);
  return { render };
}
