import { terminalIsOpen } from '../batch/agent-settings';
import type { AgentSettings } from '../batch/agent-settings';
import { checkBatch, checkSize, recipientsOf, sizeOf } from '../batch/checks';
import type { CheckContext } from '../batch/checks';
import { parseContacts } from '../batch/draft-file';
import {
  changeMessage,
  fieldsOf,
  idempotencyKey,
  isOver,
  newRecord,
  renewRecord,
  REPEAT_IS_SAFE_FOR_MS,
  viewOf,
} from '../batch/record';
import type { BatchMessage, BatchRecord, BatchState, BatchView } from '../batch/record';
import { renderBody, withSignature } from '../batch/render';
import type { BatchStore } from '../batch/store';
import type { BatchDraft, BatchProposal } from '../batch/types';
import { describeFailure } from '../send/failure-text';
import { sameAddress } from '../settings/schema';
import type { Contact, Identity, SendPayload, SendResult, Settings } from '../types';

export interface RunnerDeps {
  store: BatchStore;
  getIdentities(): Promise<Identity[]>;
  getSettings(): Promise<Settings>;
  send(payload: SendPayload): Promise<SendResult>;
  now(): number;
  // Returns what calls it off.
  later(run: () => void, ms: number): () => void;
  newKey(): string;
}

export type Refusal = { ok: false; error: string };
export type BatchAnswer = { ok: true; view: BatchView } | Refusal;
export type TestAnswer = { ok: true; sent: number; to: string[] } | Refusal;

export interface EditedFields {
  from: string;
  // As typed in the To field.
  to: string;
  subject: string;
  body: string;
}

interface Situation {
  agents: AgentSettings;
  allowed: Identity[];
  copies: boolean;
  countdownMs: number;
  check: CheckContext;
}

const LEAST_COUNTDOWN_SECONDS = 10;
const LONG_AGO = 0;
const MOST_LATE_MS = 10 * 60 * 1000;

const AGENTS_OFF = "Agents are turned off in ehlo's options.";
const NO_SUCH_BATCH = 'ehlo does not know this batch.';
const LONG_OVER = 'This batch is over. Start a new one.';
const CHANGED = 'This batch has changed since. Look at it again.';
const ONE_AT_A_TIME = 'Another batch is being sent. Wait for it, or stop it first.';
const TERMINAL_OFF =
  "Sending from the command line is turned off. Ask for review instead (ehlo batch review), or the person can allow it in ehlo's options.";

// What may wait for the person at one time, out of the 10 MB Chrome gives the extension.
const MOST_WAITING_BYTES = 3_000_000;
const ON_ITS_WAY = 'A message is still on its way. Try again in a moment.';
const RESTARTED = 'Chrome was closed or ehlo was restarted before this batch was finished.';
const NO_ANSWER = 'Resend gave no answer.';

const WHAT_BECAME: Record<BatchState, string> = {
  review: 'is waiting for review',
  sending: 'is already being sent',
  paused: 'was approved and is paused',
  done: 'was already sent',
  discarded: 'was turned down',
  expired: 'was left for seven days',
};

function refuse(error: string): Refusal {
  return { ok: false, error };
}

function toSend(record: BatchRecord): BatchMessage[] {
  return record.messages.filter((message) => message.state !== 'skipped');
}

function isOnItsWay(record: BatchRecord): boolean {
  return record.messages.some((message) => message.state === 'sending');
}

function mistakesIn(drafts: BatchDraft[], context: CheckContext): string | null {
  const errors = checkBatch(drafts, context)
    .filter((problem) => problem.level === 'error')
    .map(({ draftId, message }) => (draftId === null ? message : `${draftId}: ${message}`));
  return errors.length === 0 ? null : errors.join('\n');
}

function payloadFor(input: {
  message: BatchDraft;
  identity: Identity;
  to: Contact[];
  subject: string;
  key: string;
}): SendPayload {
  const { message, identity, to, subject, key } = input;
  return {
    identityId: identity.id,
    gmailAccount: identity.gmailAccount,
    reply: null,
    idempotencyKey: key,
    draft: {
      draftId: null,
      to,
      cc: [],
      bcc: [],
      subject,
      bodyHtml: withSignature(
        `<div dir="ltr">${renderBody(message.body).html}</div>`,
        identity.signatureHtml,
      ),
      quotedHtml: '',
      inlineImages: [],
      attachments: [],
      pendingUploads: 0,
    },
  };
}

export interface RunnerContext {
  settings: AgentSettings;
  // The addresses the command may send from.
  identities: Identity[];
  copies: boolean;
  leftToday: number;
}

export interface BatchRunner {
  context(): Promise<RunnerContext>;
  propose(proposal: BatchProposal): Promise<BatchAnswer>;
  edit(
    batchId: string,
    revision: number,
    messageId: string,
    fields: EditedFields,
  ): Promise<BatchAnswer>;
  skip(
    batchId: string,
    revision: number,
    messageId: string,
    skipped: boolean,
  ): Promise<BatchAnswer>;
  approve(batchId: string, revision: number): Promise<BatchAnswer>;
  stop(batchId: string, note: string): Promise<BatchAnswer>;
  // Goes on with a paused batch. What failed is tried again, or skipped.
  resume(batchId: string, skipFailed: boolean): Promise<BatchAnswer>;
  discard(batchId: string): Promise<BatchAnswer>;
  status(batchId: string): Promise<BatchAnswer>;
  sendFromTerminal(proposal: BatchProposal): Promise<BatchAnswer>;
  test(proposal: BatchProposal): Promise<TestAnswer>;
  // Lets go of what nobody has answered. The connection to the command keeps the worker running,
  // so this cannot wait for the next start.
  tidy(): Promise<void>;
  pauseAll(note: string): Promise<void>;
  // Called as the worker starts. Whatever was being sent then is no longer: Chrome closed, or
  // stopped the worker. It goes on only when the person says so.
  recover(): Promise<void>;
}

export function createBatchRunner(deps: RunnerDeps): BatchRunner {
  const { store } = deps;
  let callOff: (() => void) | null = null;
  let testing = false;

  // Every change reads what is stored, decides, and writes, so changes take turns.
  let turn: Promise<unknown> = Promise.resolve();
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const mine = turn.then(work, work);
    turn = mine.catch(() => undefined);
    return mine;
  }

  async function situation(): Promise<Situation> {
    const [agents, identities, settings, used] = await Promise.all([
      store.getSettings(),
      deps.getIdentities(),
      deps.getSettings(),
      store.usedToday(deps.now()),
    ]);
    const allowed = identities.filter((identity) => agents.identityIds.includes(identity.id));
    return {
      agents,
      allowed,
      copies: settings.blindCopy,
      countdownMs: Math.max(LEAST_COUNTDOWN_SECONDS, settings.undoSeconds) * 1000,
      check: {
        from: allowed.map((identity) => identity.address),
        copies: settings.blindCopy,
        leftToday: Math.max(0, agents.dailyLimit - used),
      },
    };
  }

  async function save(
    record: BatchRecord,
    change: Partial<BatchRecord> = {},
  ): Promise<BatchRecord> {
    const saved = { ...record, ...change, changedAt: deps.now() };
    await store.saveBatch(saved);
    return saved;
  }

  async function answer(
    record: BatchRecord,
    change: Partial<BatchRecord> = {},
  ): Promise<BatchAnswer> {
    return { ok: true, view: viewOf(await save(record, change)) };
  }

  function disarm(): void {
    callOff?.();
    callOff = null;
  }

  function arm(batchId: string, at: number): void {
    disarm();
    callOff = deps.later(
      () => {
        callOff = null;
        void sendNext(batchId);
      },
      Math.max(0, at - deps.now()),
    );
  }

  async function begin(
    record: BatchRecord,
    countdownMs: number,
    change: Partial<BatchRecord> = {},
  ): Promise<BatchAnswer> {
    const nextAt = deps.now() + countdownMs;
    const begun = await answer(record, { state: 'sending', note: null, nextAt, ...change });
    arm(record.id, nextAt);
    return begun;
  }

  async function anotherIsGoing(batchId: string): Promise<boolean> {
    return (await store.getBatches()).some(
      (record) => record.id !== batchId && record.state === 'sending',
    );
  }

  function pause(record: BatchRecord, note: string): Promise<BatchRecord> {
    disarm();
    return save(record, { state: 'paused', note, nextAt: null });
  }

  // A message that may have arrived is left as it is once Resend no longer knows its key: sending
  // it again could be the second time.
  function leaveUnrepeatable(record: BatchRecord): BatchRecord {
    const tooLate = (message: BatchMessage): boolean =>
      message.state === 'waiting' &&
      message.unsureSince !== null &&
      deps.now() - message.unsureSince >= REPEAT_IS_SAFE_FOR_MS;
    return {
      ...record,
      messages: record.messages.map((message) =>
        tooLate(message) ? { ...message, state: 'unknown' } : message,
      ),
    };
  }

  // Finds the next message and writes down that it is being sent, before anything is sent.
  async function takeNext(batchId: string) {
    const stored = await store.getBatch(batchId);
    if (stored?.state !== 'sending') return null;
    if (stored.nextAt !== null && deps.now() - stored.nextAt > MOST_LATE_MS) {
      await pause(stored, 'This computer was asleep, so ehlo stopped to ask before going on.');
      return null;
    }
    const record = leaveUnrepeatable(stored);
    const message = record.messages.find((candidate) => candidate.state === 'waiting');
    if (!message) {
      await save(record, { state: 'done', nextAt: null });
      return null;
    }
    const { agents, allowed, copies, check } = await situation();
    const identity = allowed.find((candidate) => sameAddress(candidate.address, message.from));
    const cost = recipientsOf([message], copies);
    if (!agents.enabled) {
      await pause(record, AGENTS_OFF);
      return null;
    }
    if (!identity) {
      await pause(record, `The command may no longer send from ${message.from}.`);
      return null;
    }
    if (cost > (check.leftToday ?? 0)) {
      await pause(
        record,
        `Today's limit of ${agents.dailyLimit} recipients is reached. Continue tomorrow, or raise it in ehlo's options.`,
      );
      return null;
    }
    const now = deps.now();
    await store.countRecipients(cost, now);
    const mayHaveArrived = message.unsureSince !== null;
    await save(
      changeMessage(record, message.id, {
        state: 'sending',
        detail: null,
        unsureSince: message.unsureSince ?? now,
      }),
      { nextAt: null },
    );
    return { message, identity, cost, mayHaveArrived, key: idempotencyKey(batchId, message) };
  }

  async function sendNext(batchId: string): Promise<void> {
    const taken = await inTurn(() => takeNext(batchId));
    if (taken === null) return;
    const { message, identity, cost, mayHaveArrived, key } = taken;

    let result: SendResult;
    try {
      const { to, subject } = message;
      result = await deps.send(payloadFor({ message, identity, to, subject, key }));
    } catch (error) {
      result = { ok: false, kind: 'network', detail: String(error) };
    }

    await inTurn(async () => {
      const record = await store.getBatch(batchId);
      if (!record) return;
      const now = deps.now();
      if (result.ok) {
        const sent = changeMessage(record, message.id, {
          state: 'sent',
          at: now,
          detail: null,
          unsureSince: null,
        });
        if (isOver(record)) {
          await save(sent);
        } else if (!sent.messages.some((other) => other.state === 'waiting')) {
          await save(sent, { state: 'done', note: null, nextAt: null });
        } else if (record.state === 'sending') {
          const nextAt = now + (await store.getSettings()).pauseSeconds * 1000;
          await save(sent, { nextAt });
          arm(batchId, nextAt);
        } else {
          await save(sent);
        }
        return;
      }
      const unknown = result.kind === 'network';
      const detail = unknown ? NO_ANSWER : describeFailure(result, identity);
      const people = message.to.map((contact) => contact.address).join(', ');
      const note = unknown
        ? `Resend gave no answer about the message to ${people}. It may have been sent. Trying again is safe for a day: Resend knows the message and will not send it twice.`
        : mayHaveArrived
          ? `The message to ${people} was refused this time, but an earlier try may have arrived. ${detail}`
          : `The message to ${people} was not sent. ${detail}`;
      if (!unknown) await store.countRecipients(-cost, now);
      const failed = changeMessage(record, message.id, {
        state: unknown || mayHaveArrived ? 'unknown' : 'failed',
        at: now,
        detail,
        ...(unknown || mayHaveArrived ? {} : { unsureSince: null }),
      });
      if (isOver(record)) await save(failed);
      else await pause(failed, note);
    });
  }

  function change(
    batchId: string,
    revision: number,
    work: (record: BatchRecord) => Promise<BatchAnswer> | BatchAnswer,
  ): Promise<BatchAnswer> {
    return inTurn(async () => {
      await store.expireBatches(deps.now());
      const record = await store.getBatch(batchId);
      if (!record) return refuse(NO_SUCH_BATCH);
      if (record.state !== 'review') return refuse(`This batch ${WHAT_BECAME[record.state]}.`);
      if (record.revision !== revision) return refuse(CHANGED);
      return work(record);
    });
  }

  // A batch from the terminal, checked and ready to be kept.
  async function accept(
    proposal: BatchProposal,
    now: Situation,
  ): Promise<{ ok: true; record: BatchRecord } | Refusal> {
    if (await store.isForgotten(proposal.id)) return refuse(LONG_OVER);
    const existing = await store.getBatch(proposal.id);
    if (existing && existing.state !== 'review') {
      return refuse(`This batch ${WHAT_BECAME[existing.state]}. Start a new one.`);
    }
    const mistakes = mistakesIn(proposal.messages, now.check) ?? checkSize(proposal.messages);
    if (mistakes !== null) return refuse(mistakes);
    const record = existing
      ? renewRecord(existing, proposal, deps.now())
      : newRecord(proposal, deps.now());
    const others = (await store.getBatches()).filter(
      (other) => other.id !== record.id && !isOver(other),
    );
    if (sizeOf([record, ...others]) > MOST_WAITING_BYTES) {
      return refuse(
        'Too much is waiting for the person already. They have to send or turn down a batch first.',
      );
    }
    return { ok: true, record };
  }

  return {
    async context(): Promise<RunnerContext> {
      await inTurn(() => store.expireBatches(deps.now()));
      const { agents, allowed, copies, check } = await situation();
      return { settings: agents, identities: allowed, copies, leftToday: check.leftToday ?? 0 };
    },

    propose(proposal: BatchProposal): Promise<BatchAnswer> {
      return inTurn(async () => {
        const now = await situation();
        if (!now.agents.enabled) return refuse(AGENTS_OFF);
        await store.expireBatches(deps.now());
        const accepted = await accept(proposal, now);
        return accepted.ok ? answer(accepted.record) : accepted;
      });
    },

    edit(
      batchId: string,
      revision: number,
      messageId: string,
      fields: EditedFields,
    ): Promise<BatchAnswer> {
      return change(batchId, revision, (record) => {
        const to = parseContacts(fields.to);
        if (to === null) return refuse('ehlo cannot read the addresses in To.');
        const message = record.messages.find(({ id }) => id === messageId);
        if (!message) return refuse(CHANGED);
        const edited = changeMessage(record, messageId, {
          given: message.given ?? fieldsOf(message),
          from: fields.from,
          to,
          subject: fields.subject.replace(/\s+/g, ' ').trim(),
          body: fields.body.trim(),
          edited: true,
        });
        return answer(edited, { revision: revision + 1 });
      });
    },

    skip(
      batchId: string,
      revision: number,
      messageId: string,
      skipped: boolean,
    ): Promise<BatchAnswer> {
      return change(batchId, revision, (record) =>
        answer(changeMessage(record, messageId, { state: skipped ? 'skipped' : 'waiting' }), {
          revision: revision + 1,
        }),
      );
    },

    approve(batchId: string, revision: number): Promise<BatchAnswer> {
      return change(batchId, revision, async (record) => {
        const now = await situation();
        if (!now.agents.enabled) return refuse(AGENTS_OFF);
        const mistakes = mistakesIn(toSend(record), now.check);
        if (mistakes !== null) return refuse(mistakes);
        if (await anotherIsGoing(batchId)) return refuse(ONE_AT_A_TIME);
        return begin(record, now.countdownMs, { approvedBy: 'browser' });
      });
    },

    stop(batchId: string, note: string): Promise<BatchAnswer> {
      return inTurn(async () => {
        const record = await store.getBatch(batchId);
        if (!record) return refuse(NO_SUCH_BATCH);
        if (record.state === 'review') return answer(record, { state: 'discarded', note });
        if (record.state !== 'sending') return { ok: true, view: viewOf(record) };
        return { ok: true, view: viewOf(await pause(record, note)) };
      });
    },

    resume(batchId: string, skipFailed: boolean): Promise<BatchAnswer> {
      return inTurn(async () => {
        await store.expireBatches(deps.now());
        const record = await store.getBatch(batchId);
        if (!record) return refuse(NO_SUCH_BATCH);
        if (record.state !== 'paused') {
          return refuse(`This batch ${WHAT_BECAME[record.state]}.`);
        }
        const now = await situation();
        if (!now.agents.enabled) return refuse(AGENTS_OFF);
        if (await anotherIsGoing(batchId)) return refuse(ONE_AT_A_TIME);

        if (isOnItsWay(record)) return refuse(ON_ITS_WAY);
        const messages = record.messages.map((message): BatchMessage => {
          if (message.state === 'failed') {
            // A refused try cannot have arrived, so the next one is new and gets its own key.
            return skipFailed
              ? { ...message, state: 'skipped' }
              : { ...message, state: 'waiting', attempt: message.attempt + 1 };
          }
          if (message.state === 'unknown') {
            return skipFailed
              ? { ...message, unsureSince: LONG_AGO }
              : { ...message, state: 'waiting' };
          }
          return message;
        });
        const next = leaveUnrepeatable({ ...record, messages });
        if (!next.messages.some((message) => message.state === 'waiting')) {
          return answer(next, { state: 'done', note: null });
        }
        return begin(next, now.countdownMs);
      });
    },

    discard(batchId: string): Promise<BatchAnswer> {
      return inTurn(async () => {
        const record = await store.getBatch(batchId);
        if (!record) return refuse(NO_SUCH_BATCH);
        if (record.state === 'sending' || isOver(record)) {
          return refuse(`This batch ${WHAT_BECAME[record.state]}.`);
        }
        if (isOnItsWay(record)) return refuse(ON_ITS_WAY);
        const messages = record.messages.map((message): BatchMessage =>
          message.state === 'waiting' ? { ...message, state: 'skipped' } : message,
        );
        return answer({ ...record, messages }, { state: 'discarded', note: null });
      });
    },

    async status(batchId: string): Promise<BatchAnswer> {
      const record = await store.getBatch(batchId);
      return record ? { ok: true, view: viewOf(record) } : refuse(NO_SUCH_BATCH);
    },

    sendFromTerminal(proposal: BatchProposal): Promise<BatchAnswer> {
      return inTurn(async () => {
        const now = await situation();
        if (!now.agents.enabled) return refuse(AGENTS_OFF);
        if (!terminalIsOpen(now.agents, deps.now())) return refuse(TERMINAL_OFF);
        const accepted = await accept(proposal, now);
        if (!accepted.ok) return accepted;
        // The person may have changed or skipped some of it while it waited for review.
        const mistakes = mistakesIn(toSend(accepted.record), now.check);
        if (mistakes !== null) return refuse(mistakes);
        if (await anotherIsGoing(proposal.id)) return refuse(ONE_AT_A_TIME);
        await store.saveSettings({ terminalUntil: null });
        return begin(accepted.record, now.countdownMs, { approvedBy: 'terminal' });
      });
    },

    async test(proposal: BatchProposal): Promise<TestAnswer> {
      const now = await situation();
      if (!now.agents.enabled) return refuse(AGENTS_OFF);
      if (testing) return refuse('A test is already being sent.');
      const { messages } = proposal;
      const mistakes = mistakesIn(messages, { ...now.check, leftToday: null });
      if (mistakes !== null) return refuse(mistakes);
      const left = now.check.leftToday ?? 0;
      if (messages.length > left) {
        return refuse(
          `A test of this batch counts as ${messages.length} recipients, and ${left} are left of today's limit.`,
        );
      }

      testing = true;
      const to = new Set<string>();
      let sent = 0;
      try {
        for (const message of messages) {
          if (!(await store.getSettings()).enabled) {
            return refuse(`The test stopped after ${sent} of ${messages.length}. ${AGENTS_OFF}`);
          }
          const identity = now.allowed.find((one) => sameAddress(one.address, message.from));
          if (!identity) return refuse(`The command may not send from ${message.from}.`);
          const people = message.to.map((contact) => contact.address).join(', ');
          await inTurn(() => store.countRecipients(1, deps.now()));
          const result = await deps.send(
            payloadFor({
              message,
              identity,
              to: [{ name: '', address: identity.gmailAccount }],
              subject: `[Test for ${people}] ${message.subject}`,
              key: `ehlo-batch-test/${deps.newKey()}`,
            }),
          );
          if (!result.ok) {
            const why = describeFailure(result, identity);
            return refuse(`The test stopped after ${sent} of ${messages.length}. ${why}`);
          }
          sent += 1;
          to.add(identity.gmailAccount);
        }
      } finally {
        testing = false;
      }
      return { ok: true, sent, to: [...to] };
    },

    tidy(): Promise<void> {
      return inTurn(() => store.expireBatches(deps.now()));
    },

    pauseAll(note: string): Promise<void> {
      return inTurn(async () => {
        for (const record of await store.getBatches()) {
          if (record.state === 'sending') await pause(record, note);
        }
      });
    },

    recover(): Promise<void> {
      return inTurn(async () => {
        await store.expireBatches(deps.now());
        for (const record of await store.getBatches()) {
          const going = record.state === 'sending';
          if (isOver(record) || !(going || isOnItsWay(record))) continue;
          const messages = record.messages.map((message): BatchMessage =>
            message.state === 'sending'
              ? { ...message, state: 'unknown', detail: 'Chrome closed while this was sent.' }
              : message,
          );
          const stopped = { ...record, messages };
          if (going) await pause(stopped, RESTARTED);
          else await save(stopped);
        }
      });
    },
  };
}
