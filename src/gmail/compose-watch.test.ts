// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startComposeWatch, unclaimedComposeForms } from './compose-watch';

describe('unclaimedComposeForms', () => {
  function page(): HTMLElement {
    const root = document.createElement('div');
    root.innerHTML =
      '<div id="a"><form><input type="hidden" name="composeid" value="1"></form></div>' +
      '<div id="b"><form><input type="hidden" name="composeid" value="2"></form></div>';
    return root;
  }

  it('counts compose forms no handle owns', () => {
    expect(unclaimedComposeForms(page(), [])).toBe(2);
  });

  it('does not count a form inside an owned compose window', () => {
    const root = page();
    expect(unclaimedComposeForms(root, [root.querySelector('#a') as Element])).toBe(1);
  });

  it('is zero when there are no compose forms', () => {
    expect(unclaimedComposeForms(document.createElement('div'), [])).toBe(0);
  });
});

describe('compose watch', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function watch(counts: { unclaimed: number }) {
    const onChange = vi.fn();
    const stop = startComposeWatch({
      countUnclaimed: () => counts.unclaimed,
      onChange,
      intervalMs: 2000,
      checksBeforeWarning: 3,
    });
    return { onChange, stop };
  }

  it('stays quiet while every compose form is owned', () => {
    const { onChange } = watch({ unclaimed: 0 });
    vi.advanceTimersByTime(20000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('warns once a form has stayed unowned for three checks', () => {
    const { onChange } = watch({ unclaimed: 1 });
    vi.advanceTimersByTime(4000);
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(onChange).toHaveBeenCalledWith(true);
    vi.advanceTimersByTime(10000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('does not warn about a form that is owned a moment after it appears', () => {
    const counts = { unclaimed: 1 };
    const { onChange } = watch(counts);
    vi.advanceTimersByTime(4000);
    counts.unclaimed = 0;
    vi.advanceTimersByTime(10000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('withdraws the warning when the form goes away', () => {
    const counts = { unclaimed: 1 };
    const { onChange } = watch(counts);
    vi.advanceTimersByTime(6000);
    counts.unclaimed = 0;
    vi.advanceTimersByTime(2000);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it('stops checking when stopped', () => {
    const { onChange, stop } = watch({ unclaimed: 1 });
    stop();
    vi.advanceTimersByTime(20000);
    expect(onChange).not.toHaveBeenCalled();
  });
});
