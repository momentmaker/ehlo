import { describe, expect, it } from 'vitest';
import { blindCopyAddress, sentSearchQuery } from './blind-copy';

describe('blindCopyAddress', () => {
  it('adds the ehlo tag before the @', () => {
    expect(blindCopyAddress('me@gmail.com')).toBe('me+ehlo@gmail.com');
  });

  it('keeps a tag and the letter case the account address already has', () => {
    expect(blindCopyAddress('Me+news@Gmail.com')).toBe('Me+news+ehlo@Gmail.com');
  });

  it('works for an account on its own domain', () => {
    expect(blindCopyAddress('me@company.example')).toBe('me+ehlo@company.example');
  });

  it('leaves a value that is not an address alone', () => {
    expect(blindCopyAddress('nonsense')).toBe('nonsense');
  });
});

describe('sentSearchQuery', () => {
  it('searches for mail delivered to the copy address, in lower case', () => {
    expect(sentSearchQuery('Me@Gmail.com')).toBe('deliveredto:me+ehlo@gmail.com');
  });
});
