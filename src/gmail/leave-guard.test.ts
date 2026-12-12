// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createLeaveGuard } from './leave-guard';

function leaving(target: EventTarget): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('leave guard', () => {
  it('does not interfere when nothing is being sent', () => {
    const target = new EventTarget();
    createLeaveGuard(target);
    expect(leaving(target)).toBe(false);
  });

  it('asks before leaving while a compose window is busy', () => {
    const target = new EventTarget();
    createLeaveGuard(target).set({}, true);
    expect(leaving(target)).toBe(true);
  });

  it('stops asking once that window is done', () => {
    const target = new EventTarget();
    const guard = createLeaveGuard(target);
    const owner = {};
    guard.set(owner, true);
    guard.set(owner, true);
    guard.set(owner, false);
    expect(leaving(target)).toBe(false);
  });

  it('keeps asking while any other window is still busy', () => {
    const target = new EventTarget();
    const guard = createLeaveGuard(target);
    const first = {};
    const second = {};
    guard.set(first, true);
    guard.set(second, true);
    guard.set(first, false);
    expect(leaving(target)).toBe(true);
  });
});
