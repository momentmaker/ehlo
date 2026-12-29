import type { LinkState } from '../background/agent-link';
import type { BackgroundReply } from '../background/protocol';
import type { PageRequest } from '../background/page-protocol';
import { TERMINAL_WINDOW_MS } from '../batch/agent-settings';
import type { AgentSettings } from '../batch/agent-settings';
import { AGENT_SETTINGS_KEY, BATCHES_KEY, createBatchStore } from '../batch/store';
import { chromeLocalArea } from '../settings/chrome-area';
import type { Store } from '../settings/store';
import { agentsView, redraw } from './agents-view';
import { markFocus, restoreFocus } from './focus';

const NATIVE = { permissions: ['nativeMessaging' as const] };
const ASK_AGAIN_MS = 3_000;

async function runningWorker(): Promise<string | null> {
  const [worker] = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.BACKGROUND],
  });
  return worker?.contextId ?? null;
}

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
  // The worker that was started without the permission and has to stop first.
  let outdated: string | null = null;
  let next: ReturnType<typeof setTimeout> | undefined;

  async function render(): Promise<void> {
    const [settings, identities, batches, usedToday] = await Promise.all([
      store.getSettings(),
      input.settings.getIdentities(),
      store.getBatches(),
      store.usedToday(Date.now()),
    ]);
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
        onRestart: () =>
          run('restart', async () => {
            const refused = await ask({ type: 'ehlo/restart' });
            if (typeof refused === 'string') throw new Error(refused);
          }),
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
    redraw(region, drawn);
    shownLink = link;
    if (!region.contains(document.activeElement)) restoreFocus(region, focused);
  }

  async function change(settings: Partial<AgentSettings>): Promise<void> {
    await learnLink({ type: 'ehlo/agents-change', change: settings });
  }

  async function learnLink(request: PageRequest): Promise<void> {
    const before = await runningWorker();
    link = (await ask(request)) as LinkState;
    // Another worker may have taken over just now, and that one is worth asking.
    outdated = link === 'needs-restart' && (await runningWorker()) === before ? before : null;
  }

  async function look(): Promise<void> {
    // The browser stops a worker only once nobody has spoken to it for a while.
    if (outdated === null || (await runningWorker()) !== outdated) {
      await learnLink({ type: 'ehlo/agents-link' });
    }
    if (link === shownLink) return;
    await render();
    if (link === 'connected') announce('The ehlo command is connected.');
  }

  // The command is set up in another window, so the page keeps looking. A worker that stops in
  // the middle of an answer must not end that.
  async function watch(): Promise<void> {
    clearTimeout(next);
    if (!(await store.getSettings()).enabled) return;
    try {
      await look();
    } finally {
      clearTimeout(next);
      next = setTimeout(() => quietly(watch), ASK_AGAIN_MS);
    }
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
