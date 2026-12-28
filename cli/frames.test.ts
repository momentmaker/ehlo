import { describe, expect, it } from 'vitest';
import { createFrameReader, encodeFrame } from './frames';

function collect() {
  const seen: unknown[] = [];
  return { seen, read: createFrameReader((message) => seen.push(message)) };
}

describe('frames', () => {
  it('come back as they went in, one byte at a time', () => {
    const { seen, read } = collect();
    for (const byte of encodeFrame({ hi: 'é, 世界' })) read(Buffer.from([byte]));
    expect(seen).toEqual([{ hi: 'é, 世界' }]);
  });

  it('are told apart when several arrive together', () => {
    const { seen, read } = collect();
    read(Buffer.concat([encodeFrame(1), encodeFrame('two'), encodeFrame({ three: 3 })]));
    expect(seen).toEqual([1, 'two', { three: 3 }]);
  });
});
