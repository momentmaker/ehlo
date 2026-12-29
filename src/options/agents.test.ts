// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_AGENT_SETTINGS } from '../batch/agent-settings';
import { AGENT_SETTINGS_KEY } from '../batch/store';
import { WORK } from '../testing/fixtures';
import { memoryArea } from '../testing/memory-area';
import { mountAgents } from './agents';

function browser(state: { worker: string | null; link: string }) {
  const area = memoryArea({
    [AGENT_SETTINGS_KEY]: { ...DEFAULT_AGENT_SETTINGS, enabled: true, identityIds: [WORK.id] },
  });
  const sendMessage = vi.fn(async () => ({ status: 'ok', value: state.link }));
  const reload = vi.fn();
  vi.stubGlobal('chrome', {
    runtime: {
      id: 'inbkimnoaijaphbghaplhkanjdbeenbp',
      ContextType: { BACKGROUND: 'BACKGROUND' },
      getContexts: async () => (state.worker === null ? [] : [{ contextId: state.worker }]),
      sendMessage,
      reload,
    },
    storage: { local: area, onChanged: { addListener: vi.fn() } },
  });
  const region = document.createElement('div');
  mountAgents({
    region,
    settings: { getIdentities: async () => [WORK] },
    run: (_what, work) => void work(),
    announce: vi.fn(),
  });
  return { region, sendMessage, reload };
}

describe('agents, waiting for the worker to be started again', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('leaves a running worker alone, or the browser would never stop it', async () => {
    // #given
    const { sendMessage } = browser({ worker: 'first', link: 'needs-restart' });
    await vi.advanceTimersByTimeAsync(0);
    sendMessage.mockClear();

    // #when
    await vi.advanceTimersByTimeAsync(120_000);

    // #then
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('asks again as soon as the worker has stopped', async () => {
    // #given
    const state: { worker: string | null; link: string } = {
      worker: 'first',
      link: 'needs-restart',
    };
    const { region } = browser(state);
    await vi.advanceTimersByTimeAsync(0);
    state.worker = null;
    state.link = 'connected';

    // #when
    await vi.advanceTimersByTimeAsync(3_000);

    // #then
    expect(region.textContent).toContain('command connected');
  });

  it('asks again when another page has already woken a new worker', async () => {
    // #given
    const state: { worker: string | null; link: string } = {
      worker: 'first',
      link: 'needs-restart',
    };
    const { region } = browser(state);
    await vi.advanceTimersByTimeAsync(0);
    state.worker = 'second';
    state.link = 'connected';

    // #when
    await vi.advanceTimersByTimeAsync(3_000);

    // #then
    expect(region.textContent).toContain('command connected');
  });

  it('keeps asking after a question the worker did not live to answer', async () => {
    // #given
    const state: { worker: string | null; link: string } = {
      worker: 'first',
      link: 'needs-restart',
    };
    const { region, sendMessage } = browser(state);
    await vi.advanceTimersByTimeAsync(0);
    sendMessage.mockRejectedValueOnce(new Error('The message port closed'));
    state.worker = null;
    state.link = 'connected';

    // #when
    await vi.advanceTimersByTimeAsync(6_000);

    // #then
    expect(region.textContent).toContain('command connected');
  });

  it('starts ehlo again when the person does not want to wait', async () => {
    // #given
    const { region, reload } = browser({ worker: 'first', link: 'needs-restart' });
    await vi.advanceTimersByTimeAsync(0);
    const restart = [...region.querySelectorAll('button')].find(
      (one) => one.textContent === 'Restart ehlo',
    );

    // #when
    restart?.click();
    await vi.advanceTimersByTimeAsync(0);

    // #then
    expect(reload).toHaveBeenCalledOnce();
  });
});
