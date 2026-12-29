import { describe, expect, it, vi } from 'vitest';
import { memoryArea } from '../testing/memory-area';
import { createRestart } from './restart';

function worker(area = memoryArea()) {
  const openOptions = vi.fn(async () => undefined);
  const reload = vi.fn();
  return { area, openOptions, reload, restart: createRestart({ area, openOptions, reload }) };
}

describe('restarting ehlo', () => {
  it('reloads when nothing is on its way', async () => {
    // #given
    const { restart, reload } = worker();

    // #when
    await restart.now();

    // #then
    expect(reload).toHaveBeenCalledOnce();
  });

  it('does not cut off a message that is on its way', async () => {
    // #given
    const { restart, reload } = worker();
    void restart.during(() => new Promise(() => undefined));

    // #when
    await restart.now();

    // #then
    expect(reload).not.toHaveBeenCalled();
  });

  it('says why it did not restart', async () => {
    // #given
    const { restart } = worker();
    void restart.during(() => new Promise(() => undefined));

    // #when
    const refused = await restart.now();

    // #then
    expect(refused).toContain('on its way');
  });

  it('notices a message that set off while it was getting ready', async () => {
    // #given
    const { restart, reload } = worker();

    // #when
    const asked = restart.now();
    void restart.during(() => new Promise(() => undefined));
    await asked;

    // #then
    expect(reload).not.toHaveBeenCalled();
  });

  it('can restart once the message is out, also when sending it failed', async () => {
    // #given
    const { restart, reload } = worker();
    await restart.during(() => Promise.reject(new Error('offline'))).catch(() => undefined);

    // #when
    await restart.now();

    // #then
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe('the options after a restart', () => {
  it('are opened again', async () => {
    // #given
    const before = worker();
    await before.restart.now();

    // #when
    const after = worker(before.area);
    await after.restart.started;

    // #then
    expect(after.openOptions).toHaveBeenCalledOnce();
  });

  it('are left alone on any other start', async () => {
    // #given
    const { restart, openOptions } = worker();

    // #when
    await restart.started;

    // #then
    expect(openOptions).not.toHaveBeenCalled();
  });

  it('are opened only once', async () => {
    // #given
    const before = worker();
    await before.restart.now();
    await worker(before.area).restart.started;

    // #when
    const later = worker(before.area);
    await later.restart.started;

    // #then
    expect(later.openOptions).not.toHaveBeenCalled();
  });

  it('are opened again when the press was what woke the worker', async () => {
    // #given
    const woken = worker();

    // #when
    await woken.restart.now();

    // #then
    expect(woken.openOptions).not.toHaveBeenCalled();
    expect((await woken.area.get(['optionsComeBack']))['optionsComeBack']).toBe(true);
  });

  it('do not come back later when the restart was refused', async () => {
    // #given
    const before = worker();
    const asked = before.restart.now();
    void before.restart.during(() => new Promise(() => undefined));
    await asked;

    // #when
    const after = worker(before.area);
    await after.restart.started;

    // #then
    expect(after.openOptions).not.toHaveBeenCalled();
  });
});
