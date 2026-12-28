import { describe, expect, it } from 'vitest';
import { DEFAULT_AGENT_SETTINGS } from '../batch/agent-settings';
import { changeMessage, newRecord } from '../batch/record';
import type { BatchMessage, BatchRecord } from '../batch/record';
import { WORK } from '../testing/fixtures';
import { buildReview, fingerprint, lasting } from './review-model';
import type { ReviewContext } from './review-model';

const BODIES = [
  'The compiler course we talked about in May has a date now. Come and heckle.',
  'You asked how the engine turned out. It runs! I would love your notes on part two.',
  'Thank you for the puzzle. My answer is on the back of this message, upside down.',
];
const CONTEXT: ReviewContext = {
  settings: { ...DEFAULT_AGENT_SETTINGS, enabled: true, identityIds: [WORK.id] },
  identities: [WORK],
  copies: true,
  leftToday: 80,
};

function record(change: Partial<BatchRecord> = {}): BatchRecord {
  const messages = BODIES.map((body, n) => ({
    id: `m${n}`,
    from: WORK.address,
    to: [{ name: `Person ${n}`, address: `p${n}@example.org` }],
    subject: `Subject ${n}`,
    body,
  }));
  const id = '3f0c1d3e-1111-4222-8333-444455556666';
  return { ...newRecord({ id, name: 'Project news', agent: 'Claude', messages }, 0), ...change };
}

function review(input: {
  record?: BatchRecord;
  read?: BatchMessage[];
  selected?: string | null;
  context?: ReviewContext;
}) {
  const shown = input.record ?? record();
  return buildReview({
    record: shown,
    context: input.context ?? CONTEXT,
    read: new Set((input.read ?? shown.messages).map(fingerprint)),
    selected: input.selected ?? null,
  });
}

describe('reading a batch', () => {
  it('cannot be sent before every message has been on screen', () => {
    const one = review({ read: record().messages.slice(0, 1) });
    expect(one.bar).toMatchObject({ kind: 'review', canSend: false, hint: '1 of 3 read' });
    expect(one.rows.map((row) => row.look)).toEqual(['read', 'unread', 'unread']);
    expect(review({}).bar).toMatchObject({ canSend: true, sendLabel: 'Send 3 messages' });
  });

  it('is unread when the agent put a message there again, though the words were seen before', () => {
    const before = record();
    const again = changeMessage(before, 'm1', { since: 3 });
    expect(review({ record: again, read: before.messages }).bar).toMatchObject({ canSend: false });
  });

  it('counts only what will be sent', () => {
    const skipped = changeMessage(record(), 'm1', { state: 'skipped' });
    const read = [skipped.messages[0]!, skipped.messages[2]!];
    expect(review({ record: skipped, read }).bar).toMatchObject({
      canSend: true,
      sendLabel: 'Send 2 messages',
    });
  });

  it('makes a message unread again when its words change', () => {
    const before = record();
    const after = changeMessage(before, 'm1', { body: 'Something else entirely.' });
    expect(review({ record: after, read: before.messages }).bar).toMatchObject({ canSend: false });
  });

  it('cannot be sent when everything is skipped', () => {
    const none = ['m0', 'm1', 'm2'].reduce(
      (all, id) => changeMessage(all, id, { state: 'skipped' }),
      record(),
    );
    expect(review({ record: none }).bar).toMatchObject({
      canSend: false,
      hint: 'Every message is skipped.',
    });
  });

  it('shows a mistake at its message, and holds the batch back', () => {
    const wrong = changeMessage(record(), 'm2', { body: 'Hi [NAME]' });
    const shown = review({ record: wrong, selected: 'm2' });
    expect(shown.rows[2]).toMatchObject({ look: 'wrong' });
    expect(shown.selected?.problems).toHaveLength(1);
    expect(shown.bar).toMatchObject({ canSend: false, hint: 'One message needs a change.' });
  });

  it('says when the batch does not fit in the day', () => {
    const shown = review({ context: { ...CONTEXT, leftToday: 5 } });
    expect(shown.bar).toMatchObject({ canSend: false });
    expect(shown.notes[0]).toContain('5 are left');
  });

  it('starts at the first message', () => {
    expect(review({}).selected?.message.id).toBe('m0');
    expect(review({ selected: 'gone' }).selected?.message.id).toBe('m0');
  });

  it('says how long it will take, with the person’s own pause', () => {
    expect(review({}).bar).toMatchObject({
      hint: 'They go out one at a time, 30 seconds apart. That takes about a minute.',
    });
  });
});

describe('lasting', () => {
  it.each([
    [1, 30, 'under a minute'],
    [3, 30, 'about a minute'],
    [15, 30, 'about 7 minutes'],
    [2, 3600, 'about an hour'],
    [10, 3600, 'about 9 hours'],
  ])('says how long %i messages take at %i seconds', (count, pause, text) => {
    expect(lasting(count, pause)).toBe(text);
  });
});

describe('sending a batch', () => {
  const going = changeMessage(record({ state: 'sending', nextAt: 5_000 }), 'm0', {
    state: 'sent',
    at: 1_000,
  });

  it('says who is next and when', () => {
    expect(review({ record: going }).bar).toEqual({
      kind: 'sending',
      done: 1,
      total: 3,
      next: 'Person 1',
      nextAt: 5_000,
    });
  });

  it('names the person whose message is on its way, not the one after', () => {
    const now = changeMessage({ ...going, nextAt: null }, 'm1', { state: 'sending' });
    expect(review({ record: now }).bar).toMatchObject({ next: 'Person 1', nextAt: null });
    const last = changeMessage(changeMessage(now, 'm1', { state: 'sent' }), 'm2', {
      state: 'sending',
    });
    expect(review({ record: last }).bar).toMatchObject({ next: 'Person 2' });
  });

  it('follows the message on its way when nothing else was chosen', () => {
    const now = changeMessage(going, 'm1', { state: 'sending' });
    expect(review({ record: now }).selected?.message.id).toBe('m1');
    expect(review({ record: now, selected: 'm2' }).selected?.message.id).toBe('m2');
  });

  it('offers to go on when it was stopped', () => {
    const stopped = { ...going, state: 'paused' as const, note: 'You stopped it.' };
    expect(review({ record: stopped }).bar).toMatchObject({
      kind: 'paused',
      note: 'You stopped it.',
      failed: false,
      left: 2,
    });
  });

  it('offers to try again or skip when a message failed', () => {
    const failed = changeMessage({ ...going, state: 'paused', note: 'No.' }, 'm1', {
      state: 'failed',
      detail: 'No.',
    });
    const shown = review({ record: failed });
    expect(shown.bar).toMatchObject({ kind: 'paused', failed: true });
    expect(shown.selected?.message.id).toBe('m1');
  });

  it('shows the message that may have been sent, which is what the buttons are about', () => {
    const unsure = changeMessage({ ...going, state: 'paused', note: 'No answer.' }, 'm1', {
      state: 'unknown',
    });
    expect(review({ record: unsure }).selected?.message.id).toBe('m1');
  });

  it('calls the ones that are left waiting', () => {
    expect(review({ record: going }).rows.map((row) => row.look)).toEqual([
      'sent',
      'next',
      'waiting',
    ]);
  });
});

describe('a finished batch', () => {
  it('adds up what happened', () => {
    let over = record({ state: 'done' });
    over = changeMessage(over, 'm0', { state: 'sent' });
    over = changeMessage(over, 'm1', { state: 'skipped' });
    over = changeMessage(over, 'm2', { state: 'unknown' });
    expect(review({ record: over }).bar).toEqual({
      kind: 'over',
      title: 'Finished.',
      summary: '1 sent, 1 may have been sent, 1 skipped.',
      copies: true,
    });
  });

  it('says that one turned down sent nothing', () => {
    expect(review({ record: record({ state: 'discarded' }) }).bar).toMatchObject({
      title: 'Turned down.',
      summary: 'Nothing was sent.',
      copies: false,
    });
  });
});
