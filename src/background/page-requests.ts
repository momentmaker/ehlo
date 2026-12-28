import type { BatchStore } from '../batch/store';
import type { createAgentLink } from './agent-link';
import type { BatchRunner } from './batch-runner';
import type { PageRequest } from './page-protocol';

export interface PageRequestDeps {
  store: Pick<BatchStore, 'saveSettings'>;
  runner: BatchRunner;
  link: Pick<ReturnType<typeof createAgentLink>, 'sync' | 'close' | 'state'>;
  terminalChanged(): Promise<void>;
}

export function createPageRequests(
  deps: PageRequestDeps,
): (request: PageRequest) => Promise<unknown> {
  const { store, runner, link } = deps;
  return async (request) => {
    switch (request.type) {
      case 'ehlo/batch-context':
        return runner.context();
      case 'ehlo/batch-edit':
        return runner.edit(request.batchId, request.revision, request.messageId, request.fields);
      case 'ehlo/batch-skip':
        return runner.skip(request.batchId, request.revision, request.messageId, request.skipped);
      case 'ehlo/batch-approve':
        return runner.approve(request.batchId, request.revision);
      case 'ehlo/batch-stop':
        return runner.stop(request.batchId, 'You stopped it.');
      case 'ehlo/batch-resume':
        return runner.resume(request.batchId, request.skipFailed);
      case 'ehlo/batch-discard':
        return runner.discard(request.batchId);
      case 'ehlo/agents-change': {
        const settings = await store.saveSettings(request.change);
        if (settings.enabled) {
          await link.sync();
        } else {
          link.close();
          await store.saveSettings({ terminalUntil: null });
          await runner.pauseAll('Agents were turned off.');
        }
        await deps.terminalChanged();
        return link.state();
      }
      case 'ehlo/agents-close-terminal':
        await store.saveSettings({ terminalUntil: null });
        await deps.terminalChanged();
        return undefined;
      case 'ehlo/agents-link':
        return link.sync();
    }
  };
}
