// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_AGENT_SETTINGS } from '../batch/agent-settings';
import type { AgentSettings } from '../batch/agent-settings';
import { newRecord } from '../batch/record';
import { WORK } from '../testing/fixtures';
import { agentsView, minutesLeft, redraw, setupCommand } from './agents-view';
import type { AgentChoices, AgentsActions, AgentsState } from './agents-view';

const STORE_ID = 'inbkimnoaijaphbghaplhkanjdbeenbp';
const HOME = { ...WORK, id: 'id-home', address: 'home@example.com' };

function actions(): AgentsActions {
  return {
    onTurnOn: vi.fn(),
    onTurnOff: vi.fn(),
    onRestart: vi.fn(),
    onSave: vi.fn(async (choices: AgentChoices) => ({ ...choices, pauseSeconds: 5 })),
    onOpenTerminal: vi.fn(),
    onCloseTerminal: vi.fn(),
    onOpenBatch: vi.fn(),
    onCopy: vi.fn(),
  };
}

function view(change: Partial<AgentSettings> = {}, more: Partial<AgentsState> = {}) {
  const done = actions();
  const shown = agentsView(
    {
      settings: { ...DEFAULT_AGENT_SETTINGS, enabled: true, identityIds: [WORK.id], ...change },
      identities: [WORK, HOME],
      link: 'connected',
      extensionId: STORE_ID,
      usedToday: 12,
      batches: [],
      now: 0,
      ...more,
    },
    done,
  );
  return { shown, done };
}

function press(root: ParentNode, label: string): void {
  const found = [...root.querySelectorAll('button')].find((one) => one.textContent === label);
  if (!found) throw new Error(`no button "${label}"`);
  found.click();
}

describe('agents, turned off', () => {
  it('says what it is, tells the rule about unsolicited mail, and can be turned on', () => {
    const { shown, done } = view({ enabled: false });
    expect(shown.textContent).toContain('never holds your key');
    expect(shown.textContent).toContain('agreed to hear from you');
    press(shown, 'Turn on');
    expect(done.onTurnOn).toHaveBeenCalledOnce();
    expect(shown.querySelector('form')).toBeNull();
  });

  it('asks for an address first when there is none', () => {
    const { shown } = view({ enabled: false }, { identities: [] });
    expect(shown.querySelector('button')).toBeNull();
    expect(shown.textContent).toContain('Add an address first');
  });
});

describe('agents, turned on', () => {
  it('shows how to connect until the command has answered', () => {
    const { shown } = view({}, { link: 'no-command' });
    expect(shown.textContent).toContain('npm install -g ehlo-cli');
    expect(shown.textContent).toContain('ehlo setup');
    expect(view().shown.textContent).not.toContain('npm install');
  });

  it('says that starting takes a while, and what to do if it does not end', () => {
    // #given
    const link = 'needs-restart';

    // #when
    const { shown } = view({}, { link });

    // #then
    expect(shown.textContent).toContain('within a minute');
  });

  it('says nothing about waiting once the command is connected', () => {
    // #given
    const link = 'connected';

    // #when
    const { shown } = view({}, { link });

    // #then
    expect(shown.textContent).not.toContain('within a minute');
  });

  it('names its own ID when it is not the copy from the store', () => {
    expect(setupCommand(STORE_ID)).toBe('ehlo setup');
    expect(setupCommand('abcdefghijklmnopabcdefghijklmnop')).toBe(
      'ehlo setup --extension abcdefghijklmnopabcdefghijklmnop',
    );
  });

  it('saves the addresses, the pause and the limit together', async () => {
    const { shown, done } = view();
    const [work, home] = shown.querySelectorAll<HTMLInputElement>('input[type=checkbox]');
    expect([work?.checked, home?.checked]).toEqual([true, false]);
    work!.checked = false;
    home!.checked = true;
    shown.querySelector<HTMLInputElement>('#agents-pause')!.value = '90';
    shown.querySelector<HTMLInputElement>('#agents-limit')!.value = '200';
    shown.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(done.onSave).toHaveBeenCalledWith({
      identityIds: [HOME.id],
      pauseSeconds: 90,
      dailyLimit: 200,
    });
  });

  it('shows the pause that was really kept', async () => {
    const { shown } = view();
    shown.querySelector<HTMLInputElement>('#agents-pause')!.value = '1';
    shown.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => {
      expect(shown.querySelector('[role=status]')?.textContent).toBe('Saved.');
    });
    expect(shown.querySelector<HTMLInputElement>('#agents-pause')!.value).toBe('5');
  });

  it('keeps the usual pause when the field was emptied', () => {
    const { shown, done } = view({ pauseSeconds: 60 });
    shown.querySelector<HTMLInputElement>('#agents-pause')!.value = '';
    shown.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(done.onSave).toHaveBeenCalledWith(expect.objectContaining({ pauseSeconds: 30 }));
  });

  it('warns in plain words before the terminal may send', () => {
    const { shown, done } = view();
    expect(shown.textContent).toContain(
      'While this is on, anything that can run a command on this computer can send mail as you.',
    );
    press(shown, 'Allow one batch');
    expect(done.onOpenTerminal).toHaveBeenCalledOnce();
  });

  it('says for how long it is on, and lets it be turned off', () => {
    const { shown, done } = view({ terminalUntil: 41.5 * 60_000 });
    expect(shown.textContent).toContain('42 more minutes');
    press(shown, 'Turn this off');
    expect(done.onCloseTerminal).toHaveBeenCalledOnce();
  });

  it('keeps a log that says who made each batch and what became of it', () => {
    const record = {
      ...newRecord({ id: 'b1', name: '<b>News</b>', agent: 'Claude', messages: [] }, 0),
      state: 'done' as const,
    };
    const { shown, done } = view({}, { batches: [record] });
    const row = shown.querySelector('[data-id=b1]');
    expect(row?.textContent).toContain('<b>News</b>');
    expect(row?.textContent).toContain('Claude');
    press(row!, 'Open');
    expect(done.onOpenBatch).toHaveBeenCalledWith('b1');
  });
});

describe('drawing the agents again', () => {
  function region(shown: HTMLElement): HTMLElement {
    const holder = document.createElement('div');
    holder.append(shown);
    document.body.replaceChildren(holder);
    return holder;
  }
  function pauseIn(holder: HTMLElement): HTMLInputElement {
    return holder.querySelector<HTMLInputElement>('#agents-pause')!;
  }
  function type(holder: HTMLElement, value: string): void {
    pauseIn(holder).value = value;
    pauseIn(holder).dispatchEvent(new Event('input', { bubbles: true }));
  }
  function submit(holder: HTMLElement): void {
    holder.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  }

  it('keeps what was typed and not saved', () => {
    // #given
    const holder = region(view({ pauseSeconds: 30 }).shown);
    type(holder, '120');
    // #when
    redraw(holder, view({ pauseSeconds: 30 }).shown);
    // #then
    expect(pauseIn(holder).value).toBe('120');
  });

  it('draws everything around what was typed', () => {
    // #given
    const holder = region(view().shown);
    type(holder, '120');
    // #when
    redraw(holder, view({ terminalUntil: 60_000 }, { link: 'lost', usedToday: 14 }).shown);
    // #then
    for (const text of ['connection lost', 'npm install -g ehlo-cli', '1 more minute', '14 used']) {
      expect(holder.textContent).toContain(text);
    }
    expect(holder.querySelectorAll('form')).toHaveLength(1);
  });

  it('never takes a field away from under the person typing in it', () => {
    // #given
    const holder = region(view().shown);
    const pause = pauseIn(holder);
    pause.focus();
    // #when
    redraw(holder, view({}, { usedToday: 14 }).shown);
    // #then
    expect(document.activeElement).toBe(pause);
  });

  it('shows an address that was added meanwhile, beside the ticks not yet saved', () => {
    // #given
    const holder = region(view().shown);
    holder.querySelector<HTMLInputElement>('input[type=checkbox]')!.checked = false;
    type(holder, '120');
    // #when
    const added = { ...WORK, id: 'id-new', address: 'new@example.com' };
    redraw(holder, view({}, { identities: [WORK, added] }).shown);
    // #then
    const boxes = [...holder.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
    expect(boxes.map((box) => [box.value, box.checked])).toEqual([
      [WORK.id, false],
      ['id-new', false],
    ]);
  });

  it('saves only addresses that are still there', () => {
    // #given
    const { shown, done } = view({ identityIds: [WORK.id, HOME.id] });
    const holder = region(shown);
    type(holder, '120');
    redraw(holder, view({ identityIds: [WORK.id] }, { identities: [WORK] }).shown);
    // #when
    submit(holder);
    // #then
    expect(done.onSave).toHaveBeenCalledWith({
      identityIds: [WORK.id],
      pauseSeconds: 120,
      dailyLimit: 80,
    });
  });

  it('shows what is stored when nothing was typed', () => {
    // #given
    const holder = region(view({ pauseSeconds: 30 }).shown);
    // #when
    redraw(holder, view({ pauseSeconds: 90 }).shown);
    // #then
    expect(pauseIn(holder).value).toBe('90');
  });

  it('shows what is stored again once it was saved', async () => {
    // #given
    const holder = region(view().shown);
    type(holder, '40');
    submit(holder);
    await vi.waitFor(() => {
      expect(holder.querySelector('form [role=status]')?.textContent).toBe('Saved.');
    });
    // #when
    redraw(holder, view({ pauseSeconds: 90 }).shown);
    // #then
    expect(pauseIn(holder).value).toBe('90');
  });

  it('forgets the form when agents are turned off', () => {
    // #given
    const holder = region(view().shown);
    type(holder, '40');
    // #when
    redraw(holder, view({ enabled: false }).shown);
    // #then
    expect(holder.querySelector('form')).toBeNull();
  });
});

describe('minutesLeft', () => {
  it.each([
    [61_000, '2 more minutes'],
    [60_000, '1 more minute'],
    [500, '1 more minute'],
  ])('rounds up (%i)', (ms, text) => {
    expect(minutesLeft(ms, 0)).toBe(text);
  });
});
