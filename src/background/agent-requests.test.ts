import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_AGENT_SETTINGS } from '../batch/agent-settings';
import { newRecord, viewOf } from '../batch/record';
import { WORK } from '../testing/fixtures';
import { createAgentRequests } from './agent-requests';

const BATCH = {
  id: '3f0c1d3e-1111-4222-8333-444455556666',
  name: 'project',
  agent: 'Claude',
  messages: [
    {
      id: 'm0',
      from: WORK.address,
      to: [{ name: '', address: 'g@e.org' }],
      subject: 'S',
      body: 'B',
    },
  ],
};
const VIEW = viewOf(newRecord(BATCH, 1));

function setup() {
  const runner = {
    context: vi.fn(async () => ({
      settings: { ...DEFAULT_AGENT_SETTINGS, enabled: true, terminalUntil: 2_000 },
      identities: [{ ...WORK, signatureHtml: '<b>private signature</b>' }],
      copies: true,
      leftToday: 40,
    })),
    propose: vi.fn(async () => ({ ok: true as const, view: VIEW })),
    sendFromTerminal: vi.fn(async () => ({ ok: true as const, view: VIEW })),
    test: vi.fn(async () => ({ ok: true as const, sent: 1, to: ['me@gmail.com'] })),
    status: vi.fn(async () => ({ ok: true as const, view: VIEW })),
    stop: vi.fn(async () => ({ ok: true as const, view: VIEW })),
  };
  const showBatch = vi.fn(async () => undefined);
  return { runner, showBatch, ask: createAgentRequests({ runner, showBatch, now: () => 1_000 }) };
}

describe('requests from the command', () => {
  it('lists the addresses it may use, and nothing else about them', async () => {
    const { ask } = setup();
    const reply = await ask({ type: 'addresses' });
    expect(reply).toEqual({
      ok: true,
      value: {
        addresses: [{ address: WORK.address, name: WORK.displayName }],
        copies: true,
        leftToday: 40,
        dailyLimit: 80,
        pauseSeconds: 30,
        terminal: true,
      },
    });
    expect(JSON.stringify(reply)).not.toContain('private signature');
  });

  it('opens the review page once a batch is accepted', async () => {
    const { ask, showBatch } = setup();
    expect(await ask({ type: 'review', batch: BATCH })).toEqual({
      ok: true,
      value: { ...VIEW, opened: true },
    });
    expect(showBatch).toHaveBeenCalledWith(BATCH.id);
  });

  it.each(['review', 'send'])(
    'does not call %s refused when only the page failed to open',
    async (type) => {
      // #given
      const { ask, showBatch } = setup();
      showBatch.mockRejectedValueOnce(new Error('Tabs cannot be edited right now'));
      // #when
      const reply = await ask({ type, batch: BATCH });
      // #then
      expect(reply).toEqual({ ok: true, value: { ...VIEW, opened: false } });
    },
  );

  it('opens nothing when the batch is refused', async () => {
    const { ask, runner, showBatch } = setup();
    runner.propose.mockResolvedValueOnce({ ok: false, error: 'no' } as never);
    expect(await ask({ type: 'review', batch: BATCH })).toEqual({ ok: false, error: 'no' });
    expect(showBatch).not.toHaveBeenCalled();
  });

  it('shows a batch sent from the terminal too, where it can be stopped', async () => {
    const { ask, runner, showBatch } = setup();
    await ask({ type: 'send', batch: BATCH });
    expect(runner.sendFromTerminal).toHaveBeenCalled();
    expect(runner.propose).not.toHaveBeenCalled();
    expect(showBatch).toHaveBeenCalledWith(BATCH.id);
  });

  it.each([
    null,
    'send',
    {},
    { type: 'approve', id: BATCH.id },
    { type: 'approve', batch: BATCH },
    { type: 'ehlo/batch-approve', batchId: BATCH.id, revision: 1 },
    { type: 'status', id: '*' },
    { type: 'review', batch: { ...BATCH, id: 'x' } },
  ])('does nothing for a request it does not know (%#)', async (request) => {
    const { ask, runner } = setup();
    expect(await ask(request)).toMatchObject({ ok: false });
    for (const method of Object.values(runner)) expect(method).not.toHaveBeenCalled();
  });
});
