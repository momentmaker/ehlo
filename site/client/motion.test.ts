// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { whenSeen, whileSeen } from './motion';

afterEach(() => vi.unstubAllGlobals());

describe('in a browser that cannot say what is on screen', () => {
  it('treats everything as seen at once, so that nothing an effect reveals stays hidden', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    let seen = 0;
    whenSeen(document.body, () => (seen += 1));
    expect(seen).toBe(1);
  });

  it('treats everything as on screen', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const changes: boolean[] = [];
    whileSeen(document.body, (visible) => changes.push(visible));
    expect(changes).toEqual([true]);
  });
});
