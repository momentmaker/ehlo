import type { AddressesValue, AgentReply, HandedOver } from '../src/batch/bridge';
import { checkBatch, checkSize, recipientsOf } from '../src/batch/checks';
import type { Problem } from '../src/batch/checks';
import type { BatchView } from '../src/batch/record';
import type { BatchDraft, BatchProposal } from '../src/batch/types';
import { NotReachable } from './browser';
import type { Browser } from './browser';
import { FolderError } from './folder';
import type { Batch, Folder } from './folder';

export interface OperationDeps {
  folder: Folder;
  browser: Browser;
  now(): Date;
  newId(): string;
}

// What an operation came to: words for a person, and the same as data for a program.
export type Outcome =
  | { ok: true; text: string; data: Record<string, unknown> }
  | { ok: false; code: 'refused' | 'unreachable'; text: string; data?: Record<string, unknown> };

function refused(text: string, data?: Record<string, unknown>): Outcome {
  return { ok: false, code: 'refused', text, data };
}

function count(n: number, one: string): string {
  return `${n} ${one}${n === 1 ? '' : 's'}`;
}

function describeProblem({ level, draftId, message }: Problem): string {
  const where = draftId === null ? '' : `${draftId}: `;
  return `${level === 'error' ? '✗' : '!'} ${where}${message}`;
}

const MARKS: Record<BatchView['messages'][number]['state'], string> = {
  waiting: '·',
  sending: '→',
  sent: '✓',
  failed: '✗',
  unknown: '?',
  skipped: '–',
};

const STATES: Record<BatchView['state'], string> = {
  review: 'waiting for the person to review it in the browser',
  sending: 'being sent',
  paused: 'paused; only the person can go on with it, in the browser',
  done: 'finished',
  discarded: 'turned down; nothing more will be sent',
  expired: 'left for seven days without an answer; nothing more will be sent',
};

export function describeView(view: BatchView, now: number): string {
  const due = view.nextAt === null ? null : Math.max(0, Math.ceil((view.nextAt - now) / 1000));
  return [
    `${view.name}: ${STATES[view.state]}`,
    ...(view.note === null ? [] : [view.note]),
    ...(due === null ? [] : [`The next message goes out in ${count(due, 'second')}.`]),
    ...view.messages.map((message) => {
      const edited = message.edited ? ' (edited by the person)' : '';
      const detail = message.detail === null ? '' : ` ${message.detail}`;
      const state = message.state === 'unknown' ? 'may have been sent' : message.state;
      return `${MARKS[message.state]} ${message.to.join(', ')}: ${state}${edited}${detail}`;
    }),
  ].join('\n');
}

export interface Operations {
  addresses(): Promise<Outcome>;
  create(name: string, agent: string): Promise<Outcome>;
  add(ref: string, files: { name: string; text: string }[]): Promise<Outcome>;
  remove(ref: string, draftId: string): Promise<Outcome>;
  list(): Promise<Outcome>;
  // Works without the browser too, and then says what it could not look at.
  check(ref: string): Promise<Outcome>;
  test(ref: string): Promise<Outcome>;
  review(ref: string): Promise<Outcome>;
  send(ref: string): Promise<Outcome>;
  status(ref: string): Promise<Outcome>;
  stop(ref: string): Promise<Outcome>;
}

export function createOperations(deps: OperationDeps): Operations {
  const { folder, browser } = deps;

  // Turns what can go wrong anywhere into an outcome.
  async function attempt(work: () => Promise<Outcome> | Outcome): Promise<Outcome> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof NotReachable) {
        return { ok: false, code: 'unreachable', text: error.message };
      }
      if (error instanceof FolderError) return refused(error.message);
      throw error;
    }
  }

  function proposalFor(batch: Batch, messages: BatchDraft[]): BatchProposal {
    return { id: batch.id, name: batch.name, agent: batch.agent, messages };
  }

  function look(batch: Batch, info: AddressesValue | null) {
    const { drafts, problems: unreadable } = folder.read(batch);
    const found = checkBatch(drafts, {
      from: info?.addresses.map(({ address }) => address) ?? null,
      copies: info?.copies ?? true,
      leftToday: info?.leftToday ?? null,
    });
    const tooLarge = checkSize(drafts);
    const problems: Problem[] = [
      ...unreadable.map((problem) => ({ level: 'error' as const, ...problem })),
      // An unreadable draft is reason enough not to say that there are none.
      ...(drafts.length === 0 && unreadable.length > 0 ? [] : found),
      ...(tooLarge === null ? [] : [{ level: 'error' as const, draftId: null, message: tooLarge }]),
    ];
    return { drafts, problems, wrong: problems.some((problem) => problem.level === 'error') };
  }

  async function profileFor(batch: Batch) {
    const { drafts } = folder.read(batch);
    return browser.choose(drafts.map((draft) => draft.from));
  }

  // Checks a batch and hands it to the profile it belongs to.
  function hand(
    ref: string,
    type: 'review' | 'test' | 'send',
    describe: (value: unknown, batch: Batch) => { text: string; data: Record<string, unknown> },
  ): Promise<Outcome> {
    return attempt(async () => {
      const batch = folder.open(ref);
      const { instance, info } = await profileFor(batch);
      const mine = batch.instance ?? instance;
      const { drafts, problems, wrong } = look(batch, mine === instance ? info : null);
      if (wrong) {
        return refused(problems.map(describeProblem).join('\n'), { batch: ref, problems });
      }
      // Before it is handed over, so that a lost answer cannot lead to a second profile.
      if (type !== 'test' && batch.instance === null) folder.pin(batch, mine);
      const reply = await browser.ask(mine, { type, batch: proposalFor(batch, drafts) });
      if (!reply.ok) return refused(reply.error, { batch: ref });
      const described = describe(reply.value, batch);
      const warnings = problems.map(describeProblem);
      return {
        ok: true,
        text: [described.text, ...warnings].join('\n'),
        data: { batch: ref, ...described.data, problems },
      };
    });
  }

  function about(ref: string, type: 'status' | 'stop'): Promise<Outcome> {
    return attempt(async () => {
      const batch = folder.open(ref);
      if (batch.instance === null) {
        return refused(
          `${ref} has not been handed to ehlo yet. Do that with: ehlo batch review ${ref}`,
        );
      }
      const reply: AgentReply = await browser.ask(batch.instance, { type, id: batch.id });
      if (!reply.ok) return refused(reply.error, { batch: ref });
      const view = reply.value as BatchView;
      return {
        ok: true,
        text: describeView(view, deps.now().getTime()),
        data: { batch: ref, ...view },
      };
    });
  }

  return {
    addresses(): Promise<Outcome> {
      return attempt(async () => {
        const { info } = await browser.choose([]);
        const lines = info.addresses.map(({ address, name }) => `${address}  ${name}`);
        const none = "The person has not chosen any address for the command in ehlo's options.";
        return {
          ok: true,
          text: [
            ...(lines.length === 0 ? [none] : lines),
            `${info.leftToday} of ${info.dailyLimit} recipients left today${info.copies ? ', counting the copy of each message kept in Gmail' : ''}.`,
          ].join('\n'),
          data: { ...info },
        };
      });
    },

    create(name: string, agent: string): Promise<Outcome> {
      return attempt(() => {
        const batch = folder.create({ id: deps.newId(), name, agent, now: deps.now() });
        return {
          ok: true,
          text: `${batch.ref}\nDrafts go in ${batch.path}, one file for each message.`,
          data: { batch: batch.ref, path: batch.path },
        };
      });
    },

    add(ref: string, files: { name: string; text: string }[]): Promise<Outcome> {
      return attempt(() => {
        const added = folder.add(folder.open(ref), files);
        return {
          ok: true,
          text: added
            .map(({ draftId, replaced }) => `${replaced ? 'Replaced' : 'Added'} ${draftId}`)
            .join('\n'),
          data: { batch: ref, added },
        };
      });
    },

    remove(ref: string, draftId: string): Promise<Outcome> {
      return attempt(() => {
        folder.remove(folder.open(ref), draftId);
        return { ok: true, text: `Removed ${draftId}`, data: { batch: ref, removed: draftId } };
      });
    },

    list(): Promise<Outcome> {
      return attempt(() => {
        const all = folder.list();
        return {
          ok: true,
          text:
            all.length === 0
              ? 'There are no batches yet. Start one with: ehlo batch new "what it is about"'
              : all
                  .map(({ batch, drafts }) => `${batch.ref}  ${count(drafts, 'draft')}`)
                  .join('\n'),
          data: {
            batches: all.map(({ batch, drafts }) => ({
              batch: batch.ref,
              name: batch.name,
              drafts,
              createdAt: batch.createdAt,
            })),
          },
        };
      });
    },

    check(ref: string): Promise<Outcome> {
      return attempt(async () => {
        const batch = folder.open(ref);
        const info = await profileFor(batch).then(
          (profile) => profile.info,
          (error: unknown) => {
            if (error instanceof NotReachable) return null;
            throw error;
          },
        );
        const { drafts, problems, wrong } = look(batch, info);
        const recipients = recipientsOf(drafts, info?.copies ?? true);
        const text = [
          ...problems.map(describeProblem),
          ...(wrong ? [] : [`${count(drafts.length, 'message')} ready.`]),
          info === null
            ? 'ehlo could not be asked, so the From addresses and the daily limit were not checked.'
            : `This counts as ${count(recipients, 'recipient')}. ${info.leftToday} are left today.`,
        ].join('\n');
        const data = {
          batch: ref,
          messages: drafts.length,
          recipients,
          problems,
          asked: info !== null,
        };
        return wrong ? refused(text, data) : { ok: true, text, data };
      });
    },

    test(ref: string): Promise<Outcome> {
      return hand(ref, 'test', (value) => {
        const { sent, to } = value as { sent: number; to: string[] };
        return {
          text: `Sent ${count(sent, 'test message')} to ${to.join(', ')}, and to nobody else.`,
          data: { sent, to },
        };
      });
    },

    review(ref: string): Promise<Outcome> {
      return hand(ref, 'review', (value, batch) => {
        const taken = value as HandedOver;
        const where = taken.opened
          ? 'The review page is open in Chrome. Nothing is sent until the person approves it there.'
          : 'ehlo has the batch, but its page did not open. The person can open it from ehlo’s toolbar icon. Nothing is sent until they approve it there.';
        return {
          text: `${where}\nSee what became of it with: ehlo batch status ${batch.ref}`,
          data: { ...taken },
        };
      });
    },

    send(ref: string): Promise<Outcome> {
      return hand(ref, 'send', (value) => ({
        text: describeView(value as BatchView, deps.now().getTime()),
        data: { ...(value as BatchView) },
      }));
    },

    status: (ref: string): Promise<Outcome> => about(ref, 'status'),
    stop: (ref: string): Promise<Outcome> => about(ref, 'stop'),
  };
}
