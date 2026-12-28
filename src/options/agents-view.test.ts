// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_AGENT_SETTINGS } from '../batch/agent-settings';
import type { AgentSettings } from '../batch/agent-settings';
import { newRecord } from '../batch/record';
import { WORK } from '../testing/fixtures';
import { agentsView, keepUnsaved, minutesLeft, setupCommand } from './agents-view';
import type { AgentChoices, AgentsActions, AgentsState } from './agents-view';

const STORE_ID = 'inbkimnoaijaphbghaplhkanjdbeenbp';
const HOME = { ...WORK, id: 'id-home', address: 'home@example.com' };

function actions(): AgentsActions {
  return {
    onTurnOn: vi.fn(),
    onTurnOff: vi.fn(),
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
  it('keeps what was typed and not saved, and draws everything around it', () => {
    const before = view({ pauseSeconds: 30 }).shown;
    const form = before.querySelector('form')!;
    form.querySelector<HTMLInputElement>('#agents-pause')!.value = '120';
    form.dispatchEvent(new Event('input', { bubbles: true }));
    const after = view({ pauseSeconds: 30, terminalUntil: 60_000 }, { link: 'lost' }).shown;
    keepUnsaved(before, after);
    expect(after.querySelector<HTMLInputElement>('#agents-pause')?.value).toBe('120');
    expect(after.textContent).toContain('connection lost');
    expect(after.textContent).toContain('1 more minute');
    expect(after.querySelectorAll('form')).toHaveLength(1);
  });

  it('shows what is stored when nothing was typed', () => {
    const after = view({ pauseSeconds: 90 }).shown;
    keepUnsaved(view({ pauseSeconds: 30 }).shown, after);
    expect(after.querySelector<HTMLInputElement>('#agents-pause')?.value).toBe('90');
  });

  it('shows what is stored again once it was saved', async () => {
    const before = view().shown;
    const form = before.querySelector('form')!;
    form.dispatchEvent(new Event('input', { bubbles: true }));
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(form.querySelector('[role=status]')?.textContent).toBe('Saved.'));
    const after = view({ pauseSeconds: 90 }).shown;
    keepUnsaved(before, after);
    expect(after.querySelector<HTMLInputElement>('#agents-pause')?.value).toBe('90');
  });

  it('forgets the form when agents are turned off', () => {
    const before = view().shown;
    before.querySelector('form')!.dispatchEvent(new Event('input', { bubbles: true }));
    const after = view({ enabled: false }).shown;
    keepUnsaved(before, after);
    expect(after.querySelector('form')).toBeNull();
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
