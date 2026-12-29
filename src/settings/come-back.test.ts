import { describe, expect, it, vi } from 'vitest';
import { memoryArea } from '../testing/memory-area';
import { askToComeBack, comeBack } from './come-back';

describe('comeBack', () => {
  it('opens the options again after a restart that was asked for there', async () => {
    // #given
    const area = memoryArea();
    const open = vi.fn(async () => undefined);
    await askToComeBack(area);

    // #when
    await comeBack(area, open);

    // #then
    expect(open).toHaveBeenCalledOnce();
  });

  it('opens nothing on any other start', async () => {
    // #given
    const open = vi.fn(async () => undefined);

    // #when
    await comeBack(memoryArea(), open);

    // #then
    expect(open).not.toHaveBeenCalled();
  });

  it('opens them only once', async () => {
    // #given
    const area = memoryArea();
    const open = vi.fn(async () => undefined);
    await askToComeBack(area);
    await comeBack(area, open);

    // #when
    await comeBack(area, open);

    // #then
    expect(open).toHaveBeenCalledOnce();
  });
});
