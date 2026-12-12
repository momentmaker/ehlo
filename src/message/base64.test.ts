import { describe, expect, it } from 'vitest';
import { base64ByteLength, bytesToBase64 } from './base64';

describe('bytesToBase64', () => {
  it('encodes bytes', () => {
    expect(bytesToBase64(new TextEncoder().encode('ehlo'))).toBe('ZWhsbw==');
  });

  it('encodes input longer than one chunk', () => {
    const bytes = new Uint8Array(100_000).fill(65);
    expect(atob(bytesToBase64(bytes))).toHaveLength(100_000);
  });

  it('encodes empty input as an empty string', () => {
    expect(bytesToBase64(new Uint8Array(0))).toBe('');
  });
});

describe('base64ByteLength', () => {
  it('subtracts padding from the decoded size', () => {
    expect(base64ByteLength('ZWhsbw==')).toBe(4);
  });

  it('reports the decoded size of unpadded input', () => {
    expect(base64ByteLength('ZWhs')).toBe(3);
  });

  it('reports zero for an empty string', () => {
    expect(base64ByteLength('')).toBe(0);
  });
});
