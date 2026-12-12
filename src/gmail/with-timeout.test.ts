import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DraftReadError } from '../send/compose-handle';
import { withTimeout } from './with-timeout';

describe('withTimeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('passes a result through', async () => {
    await expect(withTimeout(Promise.resolve('ok'), 1000, 'the body')).resolves.toBe('ok');
  });

  it('passes a failure through', async () => {
    await expect(withTimeout(Promise.reject(new Error('boom')), 1000, 'the body')).rejects.toThrow(
      'boom',
    );
  });

  it('rejects, naming what was being read, when time runs out', async () => {
    const never = new Promise<string>(() => undefined);
    const failure = withTimeout(never, 1000, 'the body').catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(1000);
    const error = await failure;
    expect(error).toBeInstanceOf(DraftReadError);
    expect((error as DraftReadError).part).toBe('the body');
  });

  it('does not reject before time runs out', async () => {
    const never = new Promise<string>(() => undefined);
    const settled = vi.fn();
    withTimeout(never, 1000, 'the body').then(settled, settled);
    await vi.advanceTimersByTimeAsync(999);
    expect(settled).not.toHaveBeenCalled();
  });
});
