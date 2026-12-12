import { describe, expect, it } from 'vitest';
import { MAX_ATTACHMENT_BYTES, totalAttachmentBytes } from './size';

describe('totalAttachmentBytes', () => {
  it('is zero with no parts', () => {
    expect(totalAttachmentBytes([])).toBe(0);
  });

  it('adds the decoded size of each part', () => {
    expect(totalAttachmentBytes([{ base64: 'ZWhsbw==' }, { base64: 'ZWhs' }])).toBe(7);
  });
});

describe('MAX_ATTACHMENT_BYTES', () => {
  it('is 25 MB', () => {
    expect(MAX_ATTACHMENT_BYTES).toBe(26_214_400);
  });
});
