import { describe, expect, it } from 'vitest';
import { isBackgroundRequest } from './protocol';

describe('isBackgroundRequest', () => {
  it('accepts an ehlo request', () => {
    expect(isBackgroundRequest({ type: 'ehlo/was-draft-sent', draftId: 'r1' })).toBe(true);
  });

  it('accepts a request for the account key', () => {
    expect(isBackgroundRequest({ type: 'ehlo/read-ik' })).toBe(true);
  });

  it.each([null, 'text', {}, { type: 'inboxsdk__injectPageWorld' }])('rejects %j', (value) => {
    expect(isBackgroundRequest(value)).toBe(false);
  });
});
