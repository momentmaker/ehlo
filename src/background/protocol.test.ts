import { describe, expect, it } from 'vitest';
import { isBackgroundRequest } from './protocol';

describe('isBackgroundRequest', () => {
  it('accepts an ehlo request', () => {
    expect(isBackgroundRequest({ type: 'ehlo/was-draft-sent', draftId: 'r1' })).toBe(true);
  });

  it('accepts a request for the account key', () => {
    expect(isBackgroundRequest({ type: 'ehlo/read-ik' })).toBe(true);
  });

  it('accepts the requests that remember a From choice', () => {
    expect(isBackgroundRequest({ type: 'ehlo/recall-from', draftId: 'r1' })).toBe(true);
    expect(
      isBackgroundRequest({ type: 'ehlo/remember-from', draftId: 'r1', address: 'a@b.example' }),
    ).toBe(true);
  });

  it.each([null, 'text', {}, { type: 'inboxsdk__injectPageWorld' }])('rejects %j', (value) => {
    expect(isBackgroundRequest(value)).toBe(false);
  });

  it('accepts a report of a signature Gmail uses', () => {
    expect(
      isBackgroundRequest({
        type: 'ehlo/report-signature',
        gmailAccount: 'me@gmail.com',
        address: 'me@gmail.com',
        html: '<div>Me</div>',
      }),
    ).toBe(true);
  });

  it('accepts a request to open the options for an alias', () => {
    expect(
      isBackgroundRequest({
        type: 'ehlo/open-setup',
        gmailAccount: 'me@gmail.com',
        address: 'old@elsewhere.org',
        name: 'Me',
      }),
    ).toBe(true);
  });

  it('accepts the requests about Gmail aliases', () => {
    expect(
      isBackgroundRequest({
        type: 'ehlo/report-aliases',
        gmailAccount: 'me@gmail.com',
        aliases: [],
      }),
    ).toBe(true);
    expect(isBackgroundRequest({ type: 'ehlo/dismiss-nudge', key: 'k' })).toBe(true);
  });

  it('accepts a tab saying it is ready', () => {
    expect(isBackgroundRequest({ type: 'ehlo/hello' })).toBe(true);
  });
});
