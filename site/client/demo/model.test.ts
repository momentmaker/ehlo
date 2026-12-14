import { describe, expect, it } from 'vitest';
import { startState, step, UNDO_SECONDS, type DemoEvent, type DemoState } from './model';

function after(...events: DemoEvent[]): DemoState {
  return events.reduce(step, startState());
}

const TICKS: DemoEvent[] = Array.from({ length: UNDO_SECONDS }, () => ({ type: 'tick' }));

describe('the demo', () => {
  it('opens on the first of the visitor’s own addresses, with a message being written', () => {
    expect(startState()).toEqual({ selected: 1, phase: 'writing', remaining: 0, sends: 0 });
  });

  it('lets another address be chosen', () => {
    expect(after({ type: 'choose', index: 2 }).selected).toBe(2);
  });

  it('counts down before sending from one of your own addresses', () => {
    expect(after({ type: 'send' })).toMatchObject({ phase: 'counting', remaining: UNDO_SECONDS });
    expect(after({ type: 'send' }, { type: 'tick' }).remaining).toBe(UNDO_SECONDS - 1);
  });

  it('sends when the countdown ends, and counts the send once', () => {
    expect(after({ type: 'send' }, ...TICKS)).toMatchObject({ phase: 'sent', sends: 1 });
    expect(after({ type: 'send' }, ...TICKS, { type: 'tick' }).sends).toBe(1);
  });

  it('goes back to the message when the send is canceled', () => {
    expect(after({ type: 'send' }, { type: 'tick' }, { type: 'cancel' })).toMatchObject({
      phase: 'writing',
      remaining: 0,
      sends: 0,
    });
  });

  it('lets Gmail send from the Gmail address at once, as it always has', () => {
    expect(after({ type: 'choose', index: 0 }, { type: 'send' })).toMatchObject({
      phase: 'sent',
      sends: 1,
    });
  });

  it('starts over with the same address after "Send again"', () => {
    expect(
      after({ type: 'choose', index: 2 }, { type: 'send' }, ...TICKS, { type: 'again' }),
    ).toEqual({
      selected: 2,
      phase: 'writing',
      remaining: 0,
      sends: 1,
    });
  });

  it('lets a new choice follow a sent message, without "Send again"', () => {
    expect(after({ type: 'send' }, ...TICKS, { type: 'choose', index: 0 })).toMatchObject({
      selected: 0,
      phase: 'writing',
      sends: 1,
    });
  });

  it('lets a new send follow a sent message, without "Send again"', () => {
    expect(after({ type: 'send' }, ...TICKS, { type: 'send' })).toMatchObject({
      phase: 'counting',
      remaining: UNDO_SECONDS,
      sends: 1,
    });
  });

  it.each<[string, DemoEvent[], DemoEvent]>([
    ['a choice during the countdown', [{ type: 'send' }], { type: 'choose', index: 2 }],
    ['a second press on Send', [{ type: 'send' }], { type: 'send' }],
    ['a tick while writing', [], { type: 'tick' }],
    ['a cancel while writing', [], { type: 'cancel' }],
    ['a cancel after the message has gone', [{ type: 'send' }, ...TICKS], { type: 'cancel' }],
    ['"Send again" before anything was sent', [], { type: 'again' }],
    ['a choice that is not on the list', [], { type: 'choose', index: 7 }],
  ])('ignores %s', (_what, before, event) => {
    const state = after(...before);
    expect(step(state, event)).toEqual(state);
  });
});
