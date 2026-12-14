import { beforeEach, describe, expect, it } from 'vitest';
import { createPlayer, SCRIPT, type Clock, type PlayStep } from './autoplay';
import { startState, step, type DemoEvent } from './model';

const TWO: PlayStep[] = [
  { wait: 100, event: { type: 'choose', index: 2 } },
  { wait: 200, event: { type: 'send' } },
];

let waiting: { run: () => void; ms: number } | null;
let acted: DemoEvent[];

const clock: Clock = {
  set(run, ms) {
    waiting = { run, ms };
    return 1;
  },
  clear() {
    waiting = null;
  },
};

function elapse(): number {
  const due = waiting;
  waiting = null;
  due?.run();
  return due?.ms ?? -1;
}

beforeEach(() => {
  waiting = null;
  acted = [];
});

describe('createPlayer', () => {
  it('does nothing until told to play', () => {
    const player = createPlayer((event) => acted.push(event), clock, TWO);
    expect(player.status()).toBe('idle');
    expect(waiting).toBeNull();
  });

  it('acts out the steps in order, each after its wait, and starts over', () => {
    const player = createPlayer((event) => acted.push(event), clock, TWO);
    player.play();
    expect([elapse(), elapse(), elapse()]).toEqual([100, 200, 100]);
    expect(acted).toEqual([TWO[0]?.event, TWO[1]?.event, TWO[0]?.event]);
  });

  it('waits while paused, and goes on with the same step afterwards', () => {
    const player = createPlayer((event) => acted.push(event), clock, TWO);
    player.play();
    elapse();
    player.pause();
    expect(waiting).toBeNull();
    expect(player.status()).toBe('paused');
    player.play();
    elapse();
    expect(acted).toEqual([TWO[0]?.event, TWO[1]?.event]);
  });

  it('stops for good', () => {
    const player = createPlayer((event) => acted.push(event), clock, TWO);
    player.play();
    player.stop();
    player.play();
    expect(waiting).toBeNull();
    expect(player.status()).toBe('stopped');
  });
});

describe('the script', () => {
  it('shows a change of address, a send that goes through, and a send from Gmail', () => {
    const kinds = SCRIPT.map((one) => one.event.type);
    expect(kinds.filter((kind) => kind === 'send')).toHaveLength(2);
    expect(kinds).toContain('choose');
    expect(kinds[kinds.length - 1]).toBe('choose');
  });

  it('ends where it began, so that it can start over', () => {
    let state = startState();
    for (const one of SCRIPT) {
      state = step(state, one.event);
      while (state.phase === 'counting') state = step(state, { type: 'tick' });
    }
    expect(state).toMatchObject({ selected: startState().selected, phase: 'writing' });
  });

  it('waits out the whole countdown before pressing "Send again", where there is one', () => {
    let selected = startState().selected;
    SCRIPT.forEach((one, index) => {
      if (one.event.type === 'choose') selected = one.event.index;
      const afterSend = SCRIPT[index - 1]?.event.type === 'send';
      // Gmail sends from the Gmail address at once, so only your own addresses count down.
      if (afterSend && one.event.type === 'again' && selected !== 0)
        expect(one.wait).toBeGreaterThan(5_000);
    });
  });
});
