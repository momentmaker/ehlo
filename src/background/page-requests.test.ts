import { describe, expect, it, vi } from 'vitest';
import { createBatchStore } from '../batch/store';
import { memoryArea } from '../testing/memory-area';
import type { BatchRunner } from './batch-runner';
import { createPageRequests } from './page-requests';

function setup() {
  const store = createBatchStore(memoryArea());
  const runner = { pauseAll: vi.fn(async () => undefined) };
  const link = {
    sync: vi.fn(async () => 'connecting' as const),
    close: vi.fn(),
    state: () => 'connecting' as const,
  };
  const terminalChanged = vi.fn(async () => undefined);
  const restart = vi.fn(async () => 'A message is on its way.');
  const ask = createPageRequests({
    store,
    runner: runner as unknown as BatchRunner,
    link,
    terminalChanged,
    restart,
  });
  return { store, runner, link, terminalChanged, restart, ask };
}

describe('turning agents on and off', () => {
  it('opens the link when they are turned on', async () => {
    const t = setup();
    await t.ask({ type: 'ehlo/agents-change', change: { enabled: true, identityIds: ['i1'] } });
    expect(t.link.sync).toHaveBeenCalled();
    expect((await t.store.getSettings()).identityIds).toEqual(['i1']);
  });

  it('closes everything when they are turned off, and keeps the choices for next time', async () => {
    const t = setup();
    await t.store.saveSettings({ enabled: true, identityIds: ['i1'], terminalUntil: 5 });
    await t.ask({ type: 'ehlo/agents-change', change: { enabled: false } });
    expect(t.link.close).toHaveBeenCalled();
    expect(t.runner.pauseAll).toHaveBeenCalled();
    expect(await t.store.getSettings()).toMatchObject({
      enabled: false,
      identityIds: ['i1'],
      terminalUntil: null,
    });
  });

  it('closes the terminal switch and says so on the icon', async () => {
    const t = setup();
    await t.store.saveSettings({ enabled: true, terminalUntil: 5 });
    await t.ask({ type: 'ehlo/agents-close-terminal' });
    expect((await t.store.getSettings()).terminalUntil).toBeNull();
    expect(t.terminalChanged).toHaveBeenCalled();
  });
});

describe('starting ehlo again', () => {
  it('passes on why it could not be done', async () => {
    // #given
    const t = setup();

    // #when
    const refused = await t.ask({ type: 'ehlo/restart' });

    // #then
    expect(refused).toBe('A message is on its way.');
  });
});
