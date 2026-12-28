import { terminalIsOpen } from '../batch/agent-settings';
import type { AddressesValue, AgentReply, HandedOver } from '../batch/bridge';
import { isBatchId, readProposal } from '../batch/proposal';
import type { BatchRunner } from './batch-runner';

export interface AgentRequestDeps {
  runner: Pick<
    BatchRunner,
    'context' | 'propose' | 'test' | 'sendFromTerminal' | 'status' | 'stop'
  >;
  showBatch(batchId: string): Promise<void>;
  now(): number;
}

const NOT_UNDERSTOOD =
  'ehlo did not understand the command. One of the two may need an update: npm install -g ehlo-cli';

// Everything a program outside the browser can ask for. There is no request for a key, a
// signature, a list of batches, or anything in Gmail.
export function createAgentRequests(
  deps: AgentRequestDeps,
): (request: unknown) => Promise<AgentReply> {
  const { runner } = deps;
  return async (request) => {
    const { type, batch, id } = (
      typeof request === 'object' && request !== null ? request : {}
    ) as Record<string, unknown>;

    if (type === 'addresses') {
      const { settings, identities, copies, leftToday } = await runner.context();
      const value: AddressesValue = {
        addresses: identities.map(({ address, displayName }) => ({ address, name: displayName })),
        copies,
        leftToday,
        dailyLimit: settings.dailyLimit,
        pauseSeconds: settings.pauseSeconds,
        terminal: terminalIsOpen(settings, deps.now()),
      };
      return { ok: true, value };
    }

    if (type === 'status' || type === 'stop') {
      if (!isBatchId(id)) return { ok: false, error: NOT_UNDERSTOOD };
      const answer = await (type === 'status'
        ? runner.status(id)
        : runner.stop(id, 'Stopped from the command line.'));
      return answer.ok ? { ok: true, value: answer.view } : answer;
    }

    const proposal = readProposal(batch);
    if (proposal === null) return { ok: false, error: NOT_UNDERSTOOD };
    if (type === 'test') {
      const answer = await runner.test(proposal);
      return answer.ok ? { ok: true, value: { sent: answer.sent, to: answer.to } } : answer;
    }
    if (type === 'review' || type === 'send') {
      const answer = await (type === 'review'
        ? runner.propose(proposal)
        : runner.sendFromTerminal(proposal));
      if (!answer.ok) return answer;
      // The batch is kept or already being sent. Saying no now would make an agent start again.
      const opened = await deps.showBatch(proposal.id).then(
        () => true,
        (error: unknown) => {
          console.warn('ehlo: could not open the review page', error);
          return false;
        },
      );
      const value: HandedOver = { ...answer.view, opened };
      return { ok: true, value };
    }
    return { ok: false, error: NOT_UNDERSTOOD };
  };
}
