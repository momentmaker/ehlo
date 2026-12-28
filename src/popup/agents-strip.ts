import { terminalIsOpen } from '../batch/agent-settings';
import type { AgentSettings } from '../batch/agent-settings';
import type { BatchRecord, BatchState } from '../batch/record';
import { button, el } from '../ui/dom';

const GOING_ON: Partial<Record<BatchState, string>> = {
  review: 'waiting for you to read it',
  sending: 'being sent',
  paused: 'paused',
};

export function agentsStrip(
  input: { settings: AgentSettings; batches: BatchRecord[]; now: number },
  actions: { onCloseTerminal(): void; onOpenBatch(id: string): void },
): HTMLElement[] {
  const { settings, batches, now } = input;
  const parts: HTMLElement[] = [];
  if (terminalIsOpen(settings, now)) {
    parts.push(
      el('div', { class: 'row strip', attrs: { role: 'alert' } }, [
        el('span', { class: 'grow', text: 'The command line may send without review.' }),
        button('Turn off', actions.onCloseTerminal, 'primary'),
      ]),
    );
  }
  for (const { id, name, state } of batches) {
    const words = GOING_ON[state];
    if (words === undefined) continue;
    const open = button('Open', () => actions.onOpenBatch(id));
    open.setAttribute('aria-label', `Open the batch ${name}`);
    parts.push(
      el('div', { class: 'row panel-row batch-row' }, [
        el('div', { class: 'grow who' }, [
          el('b', { text: name }),
          el('span', { class: 'muted small', text: words }),
        ]),
        open,
      ]),
    );
  }
  return parts;
}
