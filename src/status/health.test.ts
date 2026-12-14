import { describe, expect, it } from 'vitest';
import { CONNECTION, GMAIL, WORK } from '../testing/fixtures';
import { accountNeedsAttention, addressHealth, ago } from './health';

const NOW = Date.UTC(2026, 11, 13, 12);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('ago', () => {
  it.each([
    [0, 'just now'],
    [59_000, 'just now'],
    [MINUTE, '1 minute ago'],
    [59 * MINUTE, '59 minutes ago'],
    [HOUR, '1 hour ago'],
    [23 * HOUR, '23 hours ago'],
    [DAY, '1 day ago'],
    [9 * DAY, '9 days ago'],
  ])('describes %i ms as "%s"', (elapsed, expected) => {
    expect(ago(NOW - elapsed, NOW)).toBe(expected);
  });

  it('treats a time in the future as now', () => {
    expect(ago(NOW + HOUR, NOW)).toBe('just now');
  });
});

describe('addressHealth', () => {
  it('needs attention when the address has no connection', () => {
    expect(addressHealth({ connection: undefined, lastTest: undefined, now: NOW })).toMatchObject({
      level: 'bad',
      label: 'no key',
      needsAttention: true,
    });
  });

  it('needs attention when the connection has no key, even after a passed test', () => {
    const health = addressHealth({
      connection: { ...CONNECTION, apiKey: '' },
      lastTest: { at: NOW, ok: true, text: 'Sent' },
      now: NOW,
    });
    expect(health).toMatchObject({ level: 'bad', label: 'no key', needsAttention: true });
  });

  it('is neither good nor bad before any test', () => {
    expect(addressHealth({ connection: CONNECTION, lastTest: undefined, now: NOW })).toEqual({
      level: 'none',
      label: 'not tested',
      detail: 'not tested yet',
      needsAttention: false,
    });
  });

  it('needs attention after a failed test', () => {
    const health = addressHealth({
      connection: CONNECTION,
      lastTest: { at: NOW - 2 * HOUR, ok: false, text: 'Resend rejected the API key.' },
      now: NOW,
    });
    expect(health).toEqual({
      level: 'bad',
      label: 'test failed',
      detail: 'test failed · 2 hours ago',
      needsAttention: true,
    });
  });

  it('is ready once Resend has accepted a test', () => {
    const health = addressHealth({
      connection: CONNECTION,
      lastTest: { at: NOW - 2 * DAY, ok: true, text: 'Sent' },
      now: NOW,
    });
    expect(health).toEqual({
      level: 'ok',
      label: 'ready',
      detail: 'test sent · 2 days ago',
      needsAttention: false,
    });
  });
});

describe('accountNeedsAttention', () => {
  const base = { gmailAccount: GMAIL, connections: [CONNECTION], lastTests: {}, now: NOW };

  it('is false for an account with no addresses', () => {
    expect(accountNeedsAttention({ ...base, identities: [] })).toBe(false);
  });

  it('is false when every address is fine or untested', () => {
    expect(accountNeedsAttention({ ...base, identities: [WORK] })).toBe(false);
  });

  it('is true when one of its addresses failed its last test', () => {
    const lastTests = { [WORK.id]: { at: NOW, ok: false, text: 'Rejected' } };
    expect(accountNeedsAttention({ ...base, identities: [WORK], lastTests })).toBe(true);
  });

  it('is true when one of its addresses has no key', () => {
    expect(accountNeedsAttention({ ...base, identities: [WORK], connections: [] })).toBe(true);
  });

  it("ignores another account's addresses, whatever the letter case", () => {
    const other = { ...WORK, gmailAccount: 'other@gmail.com' };
    const input = { ...base, identities: [other], connections: [] };
    expect(accountNeedsAttention(input)).toBe(false);
    expect(accountNeedsAttention({ ...input, gmailAccount: 'OTHER@gmail.com' })).toBe(true);
  });
});
