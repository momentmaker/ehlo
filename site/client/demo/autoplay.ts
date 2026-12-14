import type { DemoEvent } from './model';

export interface PlayStep {
  wait: number;
  event: DemoEvent;
}

export interface Clock {
  set(run: () => void, ms: number): number;
  clear(id: number): void;
}

export interface Player {
  play(): void;
  pause(): void;
  // For good: nothing starts it again.
  stop(): void;
  status(): 'idle' | 'playing' | 'paused' | 'stopped';
}

// One round: send from the second address, then from Gmail, then back to where it began. A
// send from one of your own addresses takes the five seconds of the countdown.
export const SCRIPT: PlayStep[] = [
  { wait: 2_000, event: { type: 'choose', index: 2 } },
  { wait: 2_200, event: { type: 'send' } },
  { wait: 8_200, event: { type: 'again' } },
  { wait: 1_400, event: { type: 'choose', index: 0 } },
  { wait: 2_200, event: { type: 'send' } },
  { wait: 3_200, event: { type: 'again' } },
  { wait: 1_400, event: { type: 'choose', index: 1 } },
];

export function createPlayer(
  act: (event: DemoEvent) => void,
  clock: Clock,
  script: PlayStep[] = SCRIPT,
): Player {
  let status: ReturnType<Player['status']> = 'idle';
  let next = 0;
  let timer: number | null = null;

  function wait(): void {
    const due = script[next];
    if (due === undefined) return;
    timer = clock.set(() => {
      next = (next + 1) % script.length;
      act(due.event);
      if (status === 'playing') wait();
    }, due.wait);
  }

  function halt(to: 'paused' | 'stopped'): void {
    if (timer !== null) clock.clear(timer);
    timer = null;
    status = to;
  }

  return {
    play() {
      if (status === 'playing' || status === 'stopped') return;
      status = 'playing';
      wait();
    },
    pause() {
      if (status === 'playing') halt('paused');
    },
    stop: () => halt('stopped'),
    status: () => status,
  };
}
