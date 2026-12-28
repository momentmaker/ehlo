import { describe, expect, it, vi } from 'vitest';
import type { AgentSettings } from '../batch/agent-settings';
import { createBatchStore } from '../batch/store';
import type { BatchProposal } from '../batch/types';
import { DEFAULT_SETTINGS } from '../settings/schema';
import { GMAIL, WORK } from '../testing/fixtures';
import { memoryArea } from '../testing/memory-area';
import type { SendPayload, SendResult, Settings } from '../types';
import { createBatchRunner } from './batch-runner';

const START = Date.UTC(2027, 0, 5, 12);
const HOUR = 60 * 60 * 1000;
const ID = '3f0c1d3e-1111-4222-8333-444455556666';
const OTHER_ID = '3f0c1d3e-1111-4222-8333-444455557777';
const BODIES = [
  'The compiler course we talked about in May has a date now. Come and heckle.',
  'You asked how the engine turned out. It runs! I would love your notes on part two.',
  'Thank you for the puzzle. My answer is on the back of this message, upside down.',
];
const SENT: SendResult = { ok: true, providerId: 're_1' };
const NO_ANSWER: SendResult = { ok: false, kind: 'network', detail: 'timeout' };
const REJECTED: SendResult = { ok: false, kind: 'rejected', detail: 'Invalid `to` field.' };

function proposal(count = 3, id = ID): BatchProposal {
  return {
    id,
    name: 'project',
    agent: 'Claude',
    messages: Array.from({ length: count }, (_, n) => ({
      id: `m${n}`,
      from: WORK.address,
      to: [{ name: '', address: `person${n}@example.org` }],
      subject: `Hello ${n}`,
      body: BODIES[n % BODIES.length] as string,
    })),
  };
}

interface Options {
  agents?: Partial<AgentSettings>;
  settings?: Partial<Settings>;
}

async function setup(options: Options = {}, area = memoryArea()) {
  const store = createBatchStore(area);
  await store.saveSettings({ enabled: true, identityIds: [WORK.id], ...options.agents });
  let now = START;
  let timer: { run: () => void; at: number } | null = null;
  const answers: SendResult[] = [];
  const send = vi.fn<(payload: SendPayload) => Promise<SendResult>>(
    async () => answers.shift() ?? SENT,
  );
  const identities = [{ ...WORK, signatureHtml: '<b>Me</b>' }];
  const start = () =>
    createBatchRunner({
      store,
      getIdentities: async () => identities,
      getSettings: async () => ({ ...DEFAULT_SETTINGS, ...options.settings }),
      send,
      now: () => now,
      later: (run, ms) => {
        const own = { run, at: now + ms };
        timer = own;
        return () => {
          if (timer === own) timer = null;
        };
      },
      newKey: () => 'random',
    });
  let runner = start();
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  return {
    store,
    send,
    answers,
    identities,
    get runner() {
      return runner;
    },
    wait: (ms: number) => (now += ms),
    due: () => (timer === null ? null : timer.at - now),
    // Lets time pass until the next message is due, and waits for what it sets off.
    async tick(late = 0) {
      if (timer === null) throw new Error('nothing is due');
      const { run, at } = timer;
      now = at + late;
      timer = null;
      run();
      await settle();
    },
    settle,
    // Chrome stopped the worker: its timers are gone and only what was stored is left.
    async restart() {
      timer = null;
      runner = start();
      await runner.recover();
    },
    states: async () => (await store.getBatch(ID))?.messages.map((message) => message.state),
    batch: async () => {
      const found = await store.getBatch(ID);
      if (!found) throw new Error('no batch');
      return found;
    },
    keys: () => send.mock.calls.map(([payload]) => payload.idempotencyKey),
  };
}

type Setup = Awaited<ReturnType<typeof setup>>;

async function approved(options: Options = {}, count = 3): Promise<Setup> {
  const t = await setup(options);
  await t.runner.propose(proposal(count));
  expect(await t.runner.approve(ID, 1)).toMatchObject({ ok: true });
  return t;
}

describe('asking for review', () => {
  it('keeps the batch and sends nothing', async () => {
    const t = await setup();
    expect(await t.runner.propose(proposal())).toMatchObject({
      ok: true,
      view: { state: 'review' },
    });
    expect(t.due()).toBeNull();
    expect(t.send).not.toHaveBeenCalled();
  });

  it('is refused while agents are turned off', async () => {
    const t = await setup({ agents: { enabled: false } });
    expect(await t.runner.propose(proposal())).toMatchObject({ ok: false });
    expect(await t.store.getBatches()).toEqual([]);
  });

  it('is refused for a batch with mistakes in it, and names each', async () => {
    const t = await setup();
    const bad = proposal(2);
    bad.messages[0]!.body = 'Hi [NAME]';
    bad.messages[1]!.from = 'boss@example.com';
    const answer = await t.runner.propose(bad);
    expect(answer.ok === false && answer.error.split('\n')).toEqual([
      'm0: The message still has something left to fill in: "[NAME]".',
      'm1: boss@example.com is not an address the command may send from. It may use: me@example.com.',
    ]);
  });

  it('again replaces what was there and voids an approval of it', async () => {
    const t = await setup();
    await t.runner.propose(proposal());
    await t.runner.propose({ ...proposal(1), name: 'changed' });
    expect(await t.runner.approve(ID, 1)).toMatchObject({ ok: false });
    expect(t.due()).toBeNull();
    expect(await t.runner.approve(ID, 2)).toMatchObject({ ok: true });
  });

  it('is refused once the batch has been approved, so approved text cannot be swapped', async () => {
    const t = await approved();
    expect(await t.runner.propose(proposal(1))).toMatchObject({ ok: false });
    expect((await t.batch()).messages).toHaveLength(3);
  });
});

describe('asking for review again', () => {
  const words = {
    from: WORK.address,
    to: 'person0@example.org',
    subject: 'Hello 0',
    body: 'Mine.',
  };

  it('keeps what the person changed and skipped, where the agent changed nothing', async () => {
    const t = await setup();
    await t.runner.propose(proposal());
    await t.runner.edit(ID, 1, 'm0', words);
    await t.runner.skip(ID, 2, 'm1', true);
    await t.runner.propose(proposal());
    const { messages, revision } = await t.batch();
    expect(revision).toBe(4);
    expect(messages[0]).toMatchObject({ body: 'Mine.', edited: true });
    expect(messages[1]?.state).toBe('skipped');
  });

  it('takes the agent’s new words, and marks them as new even if they were seen before', async () => {
    const t = await setup();
    await t.runner.propose(proposal());
    await t.runner.edit(ID, 1, 'm0', words);
    const changed = proposal();
    changed.messages[0]!.body = 'Other words.';
    await t.runner.propose(changed);
    expect((await t.batch()).messages[0]).toMatchObject({ body: 'Other words.', edited: false });
    await t.runner.propose(proposal());
    const [first, second] = (await t.batch()).messages;
    expect(first).toMatchObject({ body: BODIES[0], since: 4 });
    expect(second?.since).toBe(1);
  });

  it.each([
    ['new words', (batch: BatchProposal) => (batch.messages[0]!.body = 'Typo fixed.')],
    ['another name for the draft', (batch: BatchProposal) => (batch.messages[0]!.id = 'again')],
  ])('leaves out someone the person skipped, whatever %s the agent gives', async (_what, alter) => {
    // #given a message the person skipped
    const t = await setup({ agents: { terminalUntil: START + HOUR } });
    await t.runner.propose(proposal(2));
    await t.runner.skip(ID, 1, 'm0', true);
    // #when the agent alters it and sends from the terminal
    const altered = proposal(2);
    alter(altered);
    await t.runner.sendFromTerminal(altered);
    await t.tick();
    // #then only the other one goes out
    expect(await t.states()).toEqual(['skipped', 'sent']);
    expect(t.send.mock.calls[0]?.[0].draft.to[0]?.address).toBe('person1@example.org');
  });

  it('does not let the terminal send what the person skipped', async () => {
    const t = await setup({ agents: { terminalUntil: START + HOUR } });
    await t.runner.propose(proposal(2));
    await t.runner.skip(ID, 1, 'm0', true);
    await t.runner.sendFromTerminal(proposal(2));
    await t.tick();
    expect(await t.states()).toEqual(['skipped', 'sent']);
  });
});

describe('too much at once', () => {
  it('is refused, before it fills the storage that everything else needs', async () => {
    const t = await setup();
    const id = (n: number) => `3f0c1d3e-1111-4222-8333-${String(n).padStart(12, '0')}`;
    const large = (n: number) => {
      const batch = proposal(1, id(n));
      batch.messages[0]!.body = `${BODIES[0]} ${'words '.repeat(100_000)}`;
      return batch;
    };
    const answers = [];
    for (let n = 0; n < 8; n += 1) answers.push(await t.runner.propose(large(n)));
    expect(answers[0]?.ok).toBe(true);
    const last = answers.at(-1);
    expect(last?.ok === false && last.error).toContain('waiting for the person');
    expect(JSON.stringify(await t.store.getBatches()).length).toBeLessThan(4_000_000);
  });

  it('is refused when one batch alone is too large', async () => {
    const t = await setup();
    const batch = proposal(1);
    batch.messages[0]!.body = 'x'.repeat(1_000_000);
    expect(await t.runner.propose(batch)).toMatchObject({ ok: false });
  });
});

describe('a batch nobody answers', () => {
  const WEEK = 7 * 24 * HOUR;

  it('is let go after seven days even while the worker never stops', async () => {
    const t = await setup();
    await t.runner.propose(proposal());
    t.wait(WEEK + 1);
    await t.runner.tidy();
    expect((await t.batch()).state).toBe('expired');
    expect(JSON.stringify(await t.batch())).not.toContain(BODIES[0]);
  });

  it('can no longer be approved then', async () => {
    const t = await setup();
    await t.runner.propose(proposal());
    t.wait(WEEK + 1);
    expect(await t.runner.approve(ID, 1)).toMatchObject({ ok: false });
    expect(t.due()).toBeNull();
  });
});

describe('editing and skipping', () => {
  const fields = { from: WORK.address, to: 'Ada <ada@example.org>', subject: 'New', body: 'Words' };

  it('saves the edit and makes the earlier revision unapprovable', async () => {
    const t = await setup();
    await t.runner.propose(proposal());
    expect(await t.runner.edit(ID, 1, 'm0', fields)).toMatchObject({ ok: true });
    expect((await t.batch()).messages[0]).toMatchObject({
      to: [{ name: 'Ada', address: 'ada@example.org' }],
      body: 'Words',
      edited: true,
    });
    expect(await t.runner.approve(ID, 1)).toMatchObject({ ok: false });
  });

  it('refuses recipients it cannot read and keeps what was there', async () => {
    const t = await setup();
    await t.runner.propose(proposal());
    expect(await t.runner.edit(ID, 1, 'm0', { ...fields, to: 'ada' })).toMatchObject({ ok: false });
    expect((await t.batch()).messages[0]?.edited).toBe(false);
  });

  it('refuses an edit made on text the agent has since replaced', async () => {
    const t = await setup();
    await t.runner.propose(proposal());
    await t.runner.propose(proposal());
    expect(await t.runner.edit(ID, 1, 'm0', fields)).toMatchObject({ ok: false });
  });

  it('never sends a skipped message, nor counts it as a mistake', async () => {
    const t = await setup();
    await t.runner.propose(proposal());
    await t.runner.edit(ID, 1, 'm1', { ...fields, body: '' });
    expect(await t.runner.approve(ID, 2)).toMatchObject({ ok: false });
    await t.runner.skip(ID, 2, 'm1', true);
    await t.runner.approve(ID, 3);
    await t.tick();
    await t.tick();
    expect(await t.states()).toEqual(['sent', 'skipped', 'sent']);
    expect(t.send).toHaveBeenCalledTimes(2);
  });

  it('can take a skip back', async () => {
    const t = await setup();
    await t.runner.propose(proposal(1));
    await t.runner.skip(ID, 1, 'm0', true);
    expect(await t.runner.approve(ID, 2)).toMatchObject({ ok: false });
    await t.runner.skip(ID, 2, 'm0', false);
    expect(await t.runner.approve(ID, 3)).toMatchObject({ ok: true });
  });
});

describe('sending', () => {
  it('waits at least ten seconds, then the person’s own pause between messages', async () => {
    const t = await approved({ agents: { pauseSeconds: 45 } });
    expect(t.due()).toBe(10_000);
    await t.tick();
    expect(t.send).toHaveBeenCalledTimes(1);
    expect(t.due()).toBe(45_000);
    await t.tick();
    await t.tick();
    expect(t.due()).toBeNull();
    expect((await t.batch()).state).toBe('done');
  });

  it('uses the person’s own time to cancel when it is longer', async () => {
    const t = await approved({ settings: { undoSeconds: 30 } });
    expect(t.due()).toBe(30_000);
  });

  it('sends the approved words from the right address, with the signature', async () => {
    const t = await approved();
    await t.tick();
    const payload = t.send.mock.calls[0]?.[0];
    expect(payload).toMatchObject({ identityId: WORK.id, gmailAccount: GMAIL, reply: null });
    expect(payload?.draft.to).toEqual([{ name: '', address: 'person0@example.org' }]);
    expect(payload?.draft.bodyHtml).toContain(BODIES[0]);
    expect(payload?.draft.bodyHtml).toContain('<b>Me</b>');
  });

  it('gives each message a key of its own', async () => {
    const t = await approved();
    await t.tick();
    await t.tick();
    await t.tick();
    expect(new Set(t.keys()).size).toBe(3);
  });

  it('sends one batch at a time', async () => {
    const t = await approved();
    await t.runner.propose(proposal(1, OTHER_ID));
    expect(await t.runner.approve(OTHER_ID, 1)).toMatchObject({ ok: false });
  });

  it('counts each recipient and each copy, and pauses at the day’s limit', async () => {
    const t = await approved({ agents: { dailyLimit: 6 } });
    await t.tick();
    expect(await t.store.usedToday(START)).toBe(2);
    await t.store.saveSettings({ dailyLimit: 3 });
    await t.tick();
    expect(t.send).toHaveBeenCalledTimes(1);
    expect(await t.batch()).toMatchObject({ state: 'paused' });
    expect((await t.batch()).note).toContain('limit');
  });

  it('pauses when the address was taken away from the command', async () => {
    const t = await approved();
    await t.store.saveSettings({ identityIds: [] });
    await t.tick();
    expect(t.send).not.toHaveBeenCalled();
    expect((await t.batch()).state).toBe('paused');
  });
});

describe('stopping', () => {
  it('during the countdown sends nothing', async () => {
    const t = await approved();
    await t.runner.stop(ID, 'You stopped it.');
    expect(t.due()).toBeNull();
    expect(await t.batch()).toMatchObject({ state: 'paused', note: 'You stopped it.' });
    expect(t.send).not.toHaveBeenCalled();
  });

  it('while a message is on its way records that one and sends no more', async () => {
    const t = await approved();
    let answer: (result: SendResult) => void = () => undefined;
    t.send.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    await t.tick();
    await t.runner.stop(ID, 'You stopped it.');
    answer(SENT);
    await t.settle();
    expect(await t.states()).toEqual(['sent', 'waiting', 'waiting']);
    expect((await t.batch()).state).toBe('paused');
    expect(t.due()).toBeNull();
  });

  it('cannot be ended while a message is on its way, so its outcome is not lost', async () => {
    const t = await approved();
    let answer: (result: SendResult) => void = () => undefined;
    t.send.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    await t.tick();
    await t.runner.stop(ID, 'You stopped it.');
    expect(await t.runner.discard(ID)).toMatchObject({ ok: false });
    expect(await t.runner.resume(ID, true)).toMatchObject({ ok: false });
    answer(REJECTED);
    await t.settle();
    expect((await t.batch()).messages[0]).toMatchObject({ state: 'failed', body: BODIES[0] });
    expect(await t.runner.discard(ID)).toMatchObject({ ok: true });
  });

  it('lets the rest be sent later, after a new countdown', async () => {
    const t = await approved();
    await t.tick();
    await t.runner.stop(ID, 'You stopped it.');
    await t.runner.resume(ID, false);
    expect(t.due()).toBe(10_000);
    await t.tick();
    await t.tick();
    expect(await t.states()).toEqual(['sent', 'sent', 'sent']);
    expect(t.send).toHaveBeenCalledTimes(3);
  });

  it('takes back a batch that is still waiting for review', async () => {
    const t = await setup();
    await t.runner.propose(proposal());
    await t.runner.stop(ID, 'Withdrawn.');
    expect((await t.batch()).state).toBe('discarded');
  });

  it('lets the rest go for good', async () => {
    const t = await approved();
    await t.tick();
    await t.runner.stop(ID, 'You stopped it.');
    await t.runner.discard(ID);
    expect(await t.states()).toEqual(['sent', 'skipped', 'skipped']);
    expect(await t.runner.resume(ID, false)).toMatchObject({ ok: false });
    expect(await t.runner.propose(proposal())).toMatchObject({ ok: false });
  });
});

describe('a failure', () => {
  it('pauses the rest and says why', async () => {
    const t = await approved();
    t.answers.push(REJECTED);
    await t.tick();
    expect(t.due()).toBeNull();
    expect(await t.states()).toEqual(['failed', 'waiting', 'waiting']);
    expect((await t.batch()).note).toContain('Invalid `to` field.');
  });

  it('does not count against the day when nothing was sent', async () => {
    const t = await approved();
    t.answers.push(REJECTED);
    await t.tick();
    expect(await t.store.usedToday(START)).toBe(0);
  });

  it('can be tried again under a new key, because the first was refused', async () => {
    const t = await approved();
    t.answers.push(REJECTED);
    await t.tick();
    await t.runner.resume(ID, false);
    await t.tick();
    expect(t.keys()[1]).not.toBe(t.keys()[0]);
    expect((await t.states())?.[0]).toBe('sent');
  });

  it('can be skipped', async () => {
    const t = await approved();
    t.answers.push(REJECTED);
    await t.tick();
    await t.runner.resume(ID, true);
    await t.tick();
    await t.tick();
    expect(await t.states()).toEqual(['skipped', 'sent', 'sent']);
  });
});

describe('never twice', () => {
  it('tries a message without an answer again under the same key', async () => {
    const t = await approved();
    t.answers.push(NO_ANSWER);
    await t.tick();
    expect((await t.states())?.[0]).toBe('unknown');
    expect((await t.batch()).note).toContain('person0@example.org. It may have been sent');
    expect((await t.batch()).note).not.toContain('Nothing was sent');
    await t.runner.resume(ID, false);
    await t.tick();
    expect(t.keys()[1]).toBe(t.keys()[0]);
  });

  it('keeps that key even after a later refusal, since the first try may have arrived', async () => {
    const t = await approved();
    t.answers.push(NO_ANSWER, REJECTED);
    await t.tick();
    await t.runner.resume(ID, false);
    await t.tick();
    await t.runner.resume(ID, false);
    await t.tick();
    expect(new Set(t.keys()).size).toBe(1);
  });

  it('never calls a message unsent when an earlier try may have arrived', async () => {
    const t = await approved();
    t.answers.push(NO_ANSWER, REJECTED);
    await t.tick();
    await t.runner.resume(ID, false);
    await t.tick();
    expect((await t.states())?.[0]).toBe('unknown');
    expect((await t.batch()).note).toContain('earlier try may have arrived');
    await t.runner.resume(ID, true);
    expect((await t.states())?.[0]).toBe('unknown');
  });

  it('leaves it alone once Resend has forgotten the key', async () => {
    const t = await approved();
    t.answers.push(NO_ANSWER);
    await t.tick();
    t.wait(24 * HOUR);
    await t.runner.resume(ID, false);
    await t.tick();
    await t.tick();
    expect(await t.states()).toEqual(['unknown', 'sent', 'sent']);
    expect(t.keys().filter((key) => key === t.keys()[0])).toHaveLength(1);
  });

  it('leaves it alone then even if a later try was refused', async () => {
    const t = await approved();
    t.answers.push(NO_ANSWER, REJECTED);
    await t.tick();
    await t.runner.resume(ID, false);
    await t.tick();
    t.wait(24 * HOUR);
    await t.runner.resume(ID, false);
    await t.tick();
    await t.tick();
    expect(await t.states()).toEqual(['unknown', 'sent', 'sent']);
    expect(t.keys().filter((key) => key === t.keys()[0])).toHaveLength(2);
  });

  it('leaves it alone when Resend forgets the key while the batch waits its turn', async () => {
    const t = await approved();
    t.answers.push(NO_ANSWER);
    await t.tick();
    t.wait(23 * HOUR - 5_000);
    await t.runner.resume(ID, false);
    await t.tick();
    expect(await t.states()).toEqual(['unknown', 'sent', 'waiting']);
  });

  it('leaves it alone for good once the person has skipped it', async () => {
    const t = await approved();
    t.answers.push(NO_ANSWER, REJECTED);
    await t.tick();
    await t.runner.resume(ID, true);
    await t.tick();
    await t.runner.resume(ID, false);
    await t.tick();
    await t.tick();
    expect(await t.states()).toEqual(['unknown', 'sent', 'sent']);
    expect(t.keys().filter((key) => key === t.keys()[0])).toHaveLength(1);
  });

  it('pauses when the worker died between messages', async () => {
    const t = await approved();
    await t.tick();
    await t.restart();
    expect(await t.states()).toEqual(['sent', 'waiting', 'waiting']);
    expect((await t.batch()).state).toBe('paused');
    expect(t.due()).toBeNull();
  });

  it('treats a message as unknown when the worker died with it on its way', async () => {
    const t = await approved();
    t.send.mockImplementationOnce(() => new Promise(() => undefined));
    await t.tick();
    expect((await t.states())?.[0]).toBe('sending');
    await t.restart();
    expect((await t.states())?.[0]).toBe('unknown');
    await t.runner.resume(ID, false);
    await t.tick();
    expect(t.keys()[1]).toBe(t.keys()[0]);
  });

  it('does not get stuck when Chrome closed after Stop, with a message on its way', async () => {
    // #given a batch that was stopped with its first message on its way
    const t = await approved();
    t.send.mockImplementationOnce(() => new Promise(() => undefined));
    await t.tick();
    await t.runner.stop(ID, 'You stopped it.');
    // #when Chrome starts again
    await t.restart();
    // #then it can go on, and the message keeps its key
    expect(await t.states()).toEqual(['unknown', 'waiting', 'waiting']);
    expect(await t.batch()).toMatchObject({ state: 'paused' });
    expect(await t.runner.resume(ID, false)).toMatchObject({ ok: true });
    await t.tick();
    expect(t.keys()[1]).toBe(t.keys()[0]);
  });

  it('knows a finished batch even after the log has let go of it', async () => {
    // #given a finished batch that later ones have pushed out of the log
    const t = await approved({}, 1);
    await t.tick();
    const done = await t.batch();
    for (let n = 0; n < 60; n += 1) {
      const id = `3f0c1d3e-1111-4222-8333-${String(n).padStart(12, '0')}`;
      await t.store.saveBatch({ ...done, id, changedAt: START + HOUR + n });
    }
    expect(await t.store.getBatch(ID)).toBeNull();
    // #when it is handed over again
    const again = await t.runner.propose(proposal(1));
    // #then it is refused
    expect(again.ok === false && again.error).toContain('over');
    expect((await t.runner.status(ID)).ok).toBe(false);
  });

  it('does not send again when Continue is pressed twice', async () => {
    const t = await approved();
    await t.runner.stop(ID, 'You stopped it.');
    const answers = await Promise.all([t.runner.resume(ID, false), t.runner.resume(ID, false)]);
    expect(answers.map((answer) => answer.ok)).toEqual([true, false]);
  });

  it('does not approve twice when Send is pressed twice', async () => {
    const t = await setup();
    await t.runner.propose(proposal());
    const answers = await Promise.all([t.runner.approve(ID, 1), t.runner.approve(ID, 1)]);
    expect(answers.map((answer) => answer.ok)).toEqual([true, false]);
  });

  it('has no trouble with an error thrown while sending', async () => {
    const t = await approved();
    t.send.mockRejectedValueOnce(new Error('boom'));
    await t.tick();
    expect((await t.states())?.[0]).toBe('unknown');
    expect((await t.batch()).state).toBe('paused');
  });
});

describe('a test of the batch', () => {
  it('goes to the person’s own Gmail and nowhere else', async () => {
    const t = await setup();
    expect(await t.runner.test(proposal())).toEqual({ ok: true, sent: 3, to: [GMAIL] });
    for (const [payload] of t.send.mock.calls) {
      expect(payload.draft.to).toEqual([{ name: '', address: GMAIL }]);
      expect(payload.draft.cc.concat(payload.draft.bcc)).toEqual([]);
    }
    expect(t.send.mock.calls[0]?.[0].draft.subject).toBe('[Test for person0@example.org] Hello 0');
  });

  it('counts against the day, and does not start when it would not fit', async () => {
    const t = await setup({ agents: { dailyLimit: 6 } });
    await t.runner.test(proposal());
    expect(await t.store.usedToday(START)).toBe(3);
    await t.store.saveSettings({ dailyLimit: 5 });
    expect(await t.runner.test(proposal())).toMatchObject({ ok: false });
    expect(t.send).toHaveBeenCalledTimes(3);
  });

  it('stops when agents are turned off in the middle', async () => {
    const t = await setup();
    t.send.mockImplementationOnce(async () => {
      await t.store.saveSettings({ enabled: false });
      return SENT;
    });
    const answer = await t.runner.test(proposal());
    expect(answer.ok === false && answer.error).toContain('turned off');
    expect(t.send).toHaveBeenCalledTimes(1);
  });

  it('stops at the first failure', async () => {
    const t = await setup();
    t.answers.push(SENT, REJECTED);
    const answer = await t.runner.test(proposal());
    expect(answer.ok === false && answer.error).toContain('after 1 of 3');
    expect(t.send).toHaveBeenCalledTimes(2);
  });
});

describe('sending from the terminal', () => {
  const open = { agents: { terminalUntil: START + HOUR } };

  it('is refused while the switch is off', async () => {
    const t = await setup();
    expect(await t.runner.sendFromTerminal(proposal())).toMatchObject({ ok: false });
    expect(await t.store.getBatches()).toEqual([]);
  });

  it('starts the same countdown and turns the switch off', async () => {
    const t = await setup(open);
    expect(await t.runner.sendFromTerminal(proposal())).toMatchObject({ ok: true });
    expect(t.due()).toBe(10_000);
    expect((await t.batch()).approvedBy).toBe('terminal');
    expect((await t.store.getSettings()).terminalUntil).toBeNull();
    expect(await t.runner.sendFromTerminal(proposal(1, OTHER_ID))).toMatchObject({ ok: false });
  });

  it('leaves the switch on when the batch is refused for a mistake', async () => {
    const t = await setup(open);
    const bad = proposal(1);
    bad.messages[0]!.subject = '';
    expect(await t.runner.sendFromTerminal(bad)).toMatchObject({ ok: false });
    expect((await t.store.getSettings()).terminalUntil).not.toBeNull();
  });

  it('does not send a batch that was already sent', async () => {
    const t = await setup(open);
    await t.runner.sendFromTerminal(proposal(1));
    await t.tick();
    await t.store.saveSettings({ terminalUntil: START + HOUR });
    expect(await t.runner.sendFromTerminal(proposal(1))).toMatchObject({ ok: false });
    expect(t.send).toHaveBeenCalledTimes(1);
  });
});

describe('a computer that slept', () => {
  it('goes on after a short nap', async () => {
    const t = await approved();
    await t.tick(5 * 60 * 1000);
    expect(t.send).toHaveBeenCalledTimes(1);
  });

  it('asks before it goes on after a long one', async () => {
    const t = await approved();
    await t.tick(11 * 60 * 1000);
    expect(t.send).not.toHaveBeenCalled();
    expect((await t.batch()).state).toBe('paused');
    expect((await t.batch()).note).toContain('asleep');
  });
});

describe('turning agents off', () => {
  it('pauses what is being sent', async () => {
    const t = await approved();
    await t.runner.pauseAll('Agents were turned off.');
    expect(t.due()).toBeNull();
    expect((await t.batch()).state).toBe('paused');
  });
});
