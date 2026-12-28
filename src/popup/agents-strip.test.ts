// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_AGENT_SETTINGS } from '../batch/agent-settings';
import { newRecord } from '../batch/record';
import type { BatchState } from '../batch/record';
import { agentsStrip } from './agents-strip';

function batch(id: string, state: BatchState) {
  return { ...newRecord({ id, name: `batch ${id}`, agent: 'Claude', messages: [] }, 0), state };
}

function strip(input: { terminalUntil?: number | null; batches?: ReturnType<typeof batch>[] }) {
  const actions = { onCloseTerminal: vi.fn(), onOpenBatch: vi.fn() };
  const root = document.createElement('div');
  const { terminalUntil = null, batches = [] } = input;
  const settings = { ...DEFAULT_AGENT_SETTINGS, enabled: true, terminalUntil };
  root.append(...agentsStrip({ settings, batches, now: 0 }, actions));
  return { root, actions };
}

describe('agents in the toolbar panel', () => {
  it('take no room when nothing is going on', () => {
    expect(
      strip({ batches: [batch('a', 'done'), batch('b', 'expired')] }).root.children,
    ).toHaveLength(0);
  });

  it('show that the terminal may send, and turn it off', () => {
    const { root, actions } = strip({ terminalUntil: 60_000 });
    expect(root.textContent).toContain('may send without review');
    root.querySelector('button')?.click();
    expect(actions.onCloseTerminal).toHaveBeenCalledOnce();
  });

  it.each([
    ['review', 'waiting for you to read it'],
    ['sending', 'being sent'],
    ['paused', 'paused'],
  ] as const)('lead to a batch that is in %s', (state, words) => {
    const { root, actions } = strip({ batches: [batch('a', state)] });
    expect(root.textContent).toContain(words);
    root.querySelector('button')?.click();
    expect(actions.onOpenBatch).toHaveBeenCalledWith('a');
  });
});
