import { describe, expect, it } from 'vitest';
import { isBackgroundRequest } from './protocol';
import { isPageRequest, mayAsk } from './page-protocol';
import type { PageRequest } from './page-protocol';

const OWN = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop/';
const APPROVE: PageRequest = { type: 'ehlo/batch-approve', batchId: 'b', revision: 1 };
const TURN_ON: PageRequest = { type: 'ehlo/agents-change', change: { terminalUntil: 1 } };

describe('who may ask what', () => {
  it('lets the review page approve', () => {
    expect(mayAsk(APPROVE, `${OWN}review.html#some-batch`, OWN)).toBe(true);
  });

  it.each([
    'https://mail.google.com/mail/u/0/',
    `https://mail.google.com/${OWN}review.html`,
    'https://evil.example/review.html',
    'chrome-extension://ponmlkjihgfedcbaponmlkjihgfedcba/review.html',
    `${OWN}options.html`,
    `${OWN}popup.html#review.html`,
    undefined,
  ])('does not let %s approve', (url) => {
    expect(mayAsk(APPROVE, url, OWN)).toBe(false);
  });

  it('lets only the options turn anything on', () => {
    expect(mayAsk(TURN_ON, `${OWN}options.html`, OWN)).toBe(true);
    expect(mayAsk(TURN_ON, `${OWN}popup.html`, OWN)).toBe(false);
    expect(mayAsk(TURN_ON, `${OWN}review.html`, OWN)).toBe(false);
    expect(mayAsk(TURN_ON, 'https://mail.google.com/mail/u/0/', OWN)).toBe(false);
  });

  it('keeps these requests out of what Gmail’s page may send', () => {
    expect(isPageRequest(APPROVE)).toBe(true);
    expect(isBackgroundRequest(APPROVE)).toBe(false);
    expect(isBackgroundRequest(TURN_ON)).toBe(false);
  });

  it.each([null, undefined, 'x', {}, { type: 'ehlo/send' }, { type: 'constructor' }])(
    'does not take %j for one',
    (value) => {
      expect(isPageRequest(value)).toBe(false);
    },
  );
});
