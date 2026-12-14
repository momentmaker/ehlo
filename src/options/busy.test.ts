import { describe, expect, it, vi } from 'vitest';
import { createBusy } from './busy';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((resolver) => {
    resolve = resolver;
  });
  return { promise, resolve };
}

describe('createBusy', () => {
  it('runs the work and is busy only while it runs', async () => {
    const busy = createBusy();
    const gate = deferred();
    const running = busy.run('a', () => gate.promise);
    expect(busy.has('a')).toBe(true);
    gate.resolve();
    await running;
    expect(busy.has('a')).toBe(false);
  });

  it('ignores a second request for the same thing while the first runs', async () => {
    const busy = createBusy();
    const gate = deferred();
    const work = vi.fn(() => gate.promise);
    const first = busy.run('a', work);
    const second = busy.run('a', work);
    gate.resolve();
    await Promise.all([first, second]);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('lets different things run side by side', async () => {
    const busy = createBusy();
    const work = vi.fn(async () => undefined);
    await Promise.all([busy.run('a', work), busy.run('b', work)]);
    expect(work).toHaveBeenCalledTimes(2);
  });

  it('is free again after the work fails, and passes the failure on', async () => {
    const busy = createBusy();
    await expect(
      busy.run('a', async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(busy.has('a')).toBe(false);
  });
});
