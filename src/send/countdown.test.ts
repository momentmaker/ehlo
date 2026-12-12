import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startCountdown } from './countdown';

describe('startCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ticks once a second with the seconds remaining, then finishes', () => {
    const ticks: number[] = [];
    const done = vi.fn();
    startCountdown(3, (remaining) => ticks.push(remaining), done);

    vi.advanceTimersByTime(2000);
    expect(ticks).toEqual([2, 1]);
    expect(done).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('does nothing further once cancelled', () => {
    const tick = vi.fn();
    const done = vi.fn();
    const countdown = startCountdown(2, tick, done);
    countdown.cancel();
    vi.advanceTimersByTime(5000);
    expect(tick).not.toHaveBeenCalled();
    expect(done).not.toHaveBeenCalled();
  });

  it('finishes only once', () => {
    const done = vi.fn();
    startCountdown(1, () => undefined, done);
    vi.advanceTimersByTime(5000);
    expect(done).toHaveBeenCalledTimes(1);
  });
});
