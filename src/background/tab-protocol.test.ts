import { describe, expect, it } from 'vitest';
import { isTabRequest } from './tab-protocol';

describe('isTabRequest', () => {
  it('accepts the questions ehlo asks a tab', () => {
    expect(isTabRequest({ type: 'ehlo/who' })).toBe(true);
    expect(isTabRequest({ type: 'ehlo/show-sent' })).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isTabRequest({ type: 'ehlo/send' })).toBe(false);
    expect(isTabRequest('ehlo/who')).toBe(false);
    expect(isTabRequest(null)).toBe(false);
  });
});
