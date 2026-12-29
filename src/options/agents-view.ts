import type { LinkState } from '../background/agent-link';
import {
  DEFAULT_AGENT_SETTINGS,
  MAX_DAILY_LIMIT,
  MAX_PAUSE_SECONDS,
  MIN_PAUSE_SECONDS,
  terminalIsOpen,
} from '../batch/agent-settings';
import type { AgentSettings } from '../batch/agent-settings';
import { STORE_EXTENSION_ID } from '../batch/bridge';
import type { BatchRecord, BatchState } from '../batch/record';
import { RULES } from '../batch/rules';
import type { Identity } from '../types';
import { button, chip, dot, el } from '../ui/dom';
import type { ChipLevel } from '../ui/dom';
import { GUIDE_AGENTS_URL } from '../ui/links';
import { reasonOf } from '../ui/reason';

export interface AgentsState {
  settings: AgentSettings;
  identities: Identity[];
  link: LinkState;
  extensionId: string;
  usedToday: number;
  batches: BatchRecord[];
  now: number;
}

export type AgentChoices = Pick<AgentSettings, 'identityIds' | 'pauseSeconds' | 'dailyLimit'>;

export interface AgentsActions {
  onTurnOn(): void;
  onTurnOff(): void;
  onRestart(): void;
  // Resolves to the choices as they were kept, which may be within narrower limits.
  onSave(choices: AgentChoices): Promise<AgentChoices>;
  onOpenTerminal(): void;
  onCloseTerminal(): void;
  onOpenBatch(id: string): void;
  onCopy(text: string): void;
}

const LINKS: Record<LinkState, [label: string, level: ChipLevel]> = {
  off: ['not connected', 'warn'],
  'needs-restart': ['starting', 'plain'],
  connecting: ['connecting', 'plain'],
  connected: ['command connected', 'ok'],
  'no-command': ['waiting for the command', 'warn'],
  'other-copy': ['set up for another copy of ehlo', 'warn'],
  lost: ['connection lost', 'bad'],
};

const OUTCOMES: Record<BatchState, [label: string, level: ChipLevel]> = {
  review: ['to review', 'warn'],
  sending: ['being sent', 'ok'],
  paused: ['paused', 'warn'],
  done: ['finished', 'plain'],
  discarded: ['turned down', 'plain'],
  expired: ['not answered', 'plain'],
};

const LOGGED = 10;

export function setupCommand(extensionId: string): string {
  return extensionId === STORE_EXTENSION_ID
    ? 'ehlo setup'
    : `ehlo setup --extension ${extensionId}`;
}

export function minutesLeft(until: number, now: number): string {
  const minutes = Math.max(1, Math.ceil((until - now) / 60_000));
  return `${minutes} more ${minutes === 1 ? 'minute' : 'minutes'}`;
}

function marked(control: HTMLButtonElement, action: string): HTMLButtonElement {
  control.setAttribute('data-action', action);
  return control;
}

function guideLink(): HTMLElement {
  return el('a', {
    text: 'How it works',
    attrs: {
      href: GUIDE_AGENTS_URL,
      target: '_blank',
      rel: 'noopener',
      'aria-label': 'How agents work (opens in a new tab)',
    },
  });
}

function offView(state: AgentsState, actions: AgentsActions): HTMLElement {
  return el('div', { class: 'box agents', attrs: { 'data-id': 'agents' } }, [
    el('p', { class: 'agents-lead' }, [
      'Let an AI agent or a script draft mail for you. You read and approve each message in the browser, and ehlo sends them one at a time from your own address. The agent never holds your key and cannot read your mail. ',
      guideLink(),
    ]),
    el('p', { class: 'muted small', text: RULES }),
    state.identities.length === 0
      ? el('p', { class: 'muted', text: 'Add an address first.' })
      : marked(button('Turn on', actions.onTurnOn, 'primary'), 'power'),
  ]);
}

function commandLine(command: string, actions: AgentsActions): HTMLElement {
  const copy = button('Copy', () => actions.onCopy(command));
  copy.setAttribute('aria-label', `Copy ${command}`);
  return el('li', {}, [el('code', { text: command }), marked(copy, `copy ${command}`)]);
}

function startingView(actions: AgentsActions): HTMLElement {
  return el('div', { class: 'sub' }, [
    el('p', {
      class: 'agents-lead',
      text: 'ehlo has to start again before it can use the new permission. This can happen by itself within a minute, but some browsers take much longer. You can restart it now instead. That closes the pages of ehlo, so save what you are typing first. Gmail tabs that are open have to be reloaded afterwards.',
    }),
    marked(button('Restart ehlo', actions.onRestart), 'restart'),
  ]);
}

function connectView(state: AgentsState, actions: AgentsActions): HTMLElement {
  return el('div', { class: 'sub' }, [
    el('p', {
      class: 'agents-lead',
      text: 'In a terminal, install the command and connect it to Chrome. This page notices by itself.',
    }),
    el('ol', { class: 'commands' }, [
      commandLine('npm install -g ehlo-cli', actions),
      commandLine(setupCommand(state.extensionId), actions),
    ]),
  ]);
}

function numberField(input: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
}): HTMLElement {
  const { id, label, value, min, max } = input;
  const attrs = { id, type: 'number', step: '1', min: String(min), max: String(max) };
  const control = el('input', { attrs });
  control.value = String(value);
  return el('label', { class: 'field' }, [el('span', { class: 'label', text: label }), control]);
}

function boxesIn(form: ParentNode): HTMLInputElement[] {
  return [...form.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
}

function choicesForm(state: AgentsState, actions: AgentsActions): HTMLElement {
  const { settings, identities, usedToday } = state;
  const ticks = identities.map((identity) => {
    const box = el('input', { attrs: { type: 'checkbox', value: identity.id } });
    box.checked = settings.identityIds.includes(identity.id);
    return box;
  });
  const status = el('span', { class: 'muted small', attrs: { role: 'status' } });
  const save = el('button', { class: 'btn', text: 'Save', attrs: { type: 'submit' } });
  const form = el('form', { class: 'sub agents-form' }, [
    el('fieldset', {}, [
      el('legend', { class: 'label', text: 'The command may write from' }),
      ...identities.map((identity, at) =>
        el('label', { class: 'check' }, [
          ticks[at] as HTMLInputElement,
          dot(identity.color),
          identity.address,
        ]),
      ),
    ]),
    el('div', { class: 'grid' }, [
      numberField({
        id: 'agents-pause',
        label: 'Seconds between two messages',
        value: settings.pauseSeconds,
        min: MIN_PAUSE_SECONDS,
        max: MAX_PAUSE_SECONDS,
      }),
      numberField({
        id: 'agents-limit',
        label: 'Most recipients in a day',
        value: settings.dailyLimit,
        min: 1,
        max: MAX_DAILY_LIMIT,
      }),
    ]),
    el('p', {
      class: 'muted small agents-used',
      text: `${usedToday} used today. The copy ehlo keeps in your Gmail counts as a recipient too. Resend's free plan allows 100 a day, for everything you send.`,
    }),
    el('div', { class: 'row' }, [marked(save, 'save'), status]),
  ]);

  const field = (id: string): HTMLInputElement =>
    form.querySelector<HTMLInputElement>(`#${id}`) as HTMLInputElement;
  const entered = (id: string, usual: number): number => {
    const text = field(id).value.trim();
    return text === '' ? usual : Number(text);
  };
  form.addEventListener('input', () => {
    form.dataset.unsaved = '';
    status.textContent = '';
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void actions
      .onSave({
        identityIds: boxesIn(form)
          .filter((box) => box.checked)
          .map((box) => box.value),
        pauseSeconds: entered('agents-pause', DEFAULT_AGENT_SETTINGS.pauseSeconds),
        dailyLimit: entered('agents-limit', DEFAULT_AGENT_SETTINGS.dailyLimit),
      })
      .then(
        (kept) => {
          field('agents-pause').value = String(kept.pauseSeconds);
          field('agents-limit').value = String(kept.dailyLimit);
          delete form.dataset.unsaved;
          status.textContent = 'Saved.';
        },
        (error: unknown) => {
          status.textContent = `ehlo could not save this. ${reasonOf(error)}`;
        },
      );
  });
  return form;
}

function terminalView(state: AgentsState, actions: AgentsActions): HTMLElement {
  const { settings, now } = state;
  const open = terminalIsOpen(settings, now);
  return el('div', { class: 'sub' }, [
    el('div', { class: 'row' }, [
      el('b', { class: 'grow', text: 'Sending without review' }),
      open
        ? marked(button('Turn this off', actions.onCloseTerminal, 'primary'), 'terminal')
        : marked(button('Allow one batch', actions.onOpenTerminal), 'terminal'),
    ]),
    el('p', {
      class: open ? 'note agents-open' : 'note',
      text: open
        ? `On for ${minutesLeft(settings.terminalUntil ?? now, now)}, or until one batch has been sent. While this is on, anything that can run a command on this computer can send mail as you.`
        : 'Lets “ehlo batch send” send one batch within the next hour, without the review page. While this is on, anything that can run a command on this computer can send mail as you. An agent can then approve its own work.',
    }),
  ]);
}

function logView(state: AgentsState, actions: AgentsActions): HTMLElement[] {
  const recent = state.batches.slice(0, LOGGED);
  if (recent.length === 0) return [];
  return [
    el('div', { class: 'sub' }, [
      el('b', { text: 'Batches' }),
      el(
        'ul',
        { class: 'batches' },
        recent.map((record) => {
          const [label, level] = OUTCOMES[record.state];
          const when = new Date(record.createdAt).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
          });
          const open = button('Open', () => actions.onOpenBatch(record.id), 'quiet');
          open.setAttribute('aria-label', `Open the batch ${record.name}`);
          const without = record.approvedBy === 'terminal' ? ', without review' : '';
          return el('li', { class: 'row', attrs: { 'data-id': record.id } }, [
            el('span', { class: 'grow batch-what' }, [
              el('b', { text: record.name }),
              el('span', { class: 'muted small', text: `${record.agent}, ${when}${without}` }),
            ]),
            chip(label, level),
            marked(open, 'open'),
          ]);
        }),
      ),
    ]),
  ];
}

// Puts a new drawing in place of the last. A form somebody is using stays where it is, or the
// field they type in would lose its focus and its cursor. Only what is around it changes, and in
// it the list of addresses.
export function redraw(region: HTMLElement, drawn: HTMLElement): void {
  const form = region.querySelector('form');
  const fresh = drawn.querySelector('form');
  const active = region.ownerDocument.activeElement;
  const unsaved = form?.dataset.unsaved !== undefined;
  if (form === null || fresh === null || !(unsaved || form.contains(active))) {
    region.replaceChildren(drawn);
    return;
  }

  const known = boxesIn(form);
  const boxes = boxesIn(fresh);
  if (unsaved) {
    for (const box of boxes) {
      box.checked = known.find(({ value }) => value === box.value)?.checked ?? box.checked;
    }
  }
  for (const part of ['fieldset', '.agents-used']) {
    const next = fresh.querySelector(part);
    if (next) form.querySelector(part)?.replaceWith(next);
  }
  const ticked = known.find((box) => box === active);
  if (ticked) boxes.find(({ value }) => value === ticked.value)?.focus();

  const around = [...(fresh.parentElement?.children ?? [])];
  for (const part of [...(form.parentElement?.children ?? [])]) if (part !== form) part.remove();
  form.before(...around.slice(0, around.indexOf(fresh)));
  form.after(...around.slice(around.indexOf(fresh) + 1));
}

export function agentsView(state: AgentsState, actions: AgentsActions): HTMLElement {
  if (!state.settings.enabled) return offView(state, actions);
  const [label, level] = LINKS[state.link];
  const connected = state.link === 'connected' || state.link === 'connecting';
  return el('div', { class: 'box agents', attrs: { 'data-id': 'agents' } }, [
    el('div', { class: 'row' }, [
      el('b', { text: 'Agents are on' }),
      chip(label, level),
      el('span', { class: 'grow' }),
      guideLink(),
      marked(button('Turn off', actions.onTurnOff, 'quiet'), 'power'),
    ]),
    ...(state.link === 'needs-restart' ? [startingView(actions)] : []),
    ...(connected || state.link === 'needs-restart' ? [] : [connectView(state, actions)]),
    choicesForm(state, actions),
    terminalView(state, actions),
    ...logView(state, actions),
  ]);
}
