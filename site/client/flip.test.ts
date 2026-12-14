import { describe, expect, it } from 'vitest';
import { flipFrames } from './flip';

describe('flipFrames', () => {
  it('ends on the new text', () => {
    const frames = flipFrames('you@yourdomain.com', 'you@example.org');
    expect(frames[frames.length - 1]).toBe('you@example.org');
  });

  it('has nothing to show when nothing changes', () => {
    expect(flipFrames('you@example.org', 'you@example.org')).toEqual([]);
  });

  it('leaves alone the letters both texts begin with', () => {
    for (const frame of flipFrames('you@yourdomain.com', 'you@example.org'))
      expect(frame.startsWith('you@')).toBe(true);
  });

  it('settles one letter at a time, from the left', () => {
    expect(flipFrames('ab', 'xy')).toEqual(['·b', 'x·', 'xy']);
  });

  it('never grows longer than the longer of the two texts', () => {
    for (const frame of flipFrames('a@b.co', 'a@a-much-longer-name.example'))
      expect(frame.length).toBeLessThanOrEqual('a@a-much-longer-name.example'.length);
  });
});
