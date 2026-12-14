import { describe, expect, it } from 'vitest';
import type { CheckLine, DomainCheck } from '../domain/domain-check';
import { CONNECTION, GMAIL, WORK } from '../testing/fixtures';
import {
  accountNeedsAttention,
  addressHealth,
  ago,
  domainHealth,
  lineLevel,
  nextStepFor,
  summaryChip,
} from './health';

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

function line(key: CheckLine['key'], state: CheckLine['state'], answered = true): CheckLine {
  return {
    key,
    label: key.toUpperCase(),
    state,
    name: `${key}.example.com`,
    advice: null,
    answered,
  };
}

function checkWith(...lines: CheckLine[]): DomainCheck {
  return { at: NOW, domain: 'example.com', lines };
}

describe('domainHealth', () => {
  it('says nothing before any check', () => {
    expect(domainHealth(undefined)).toEqual({ level: 'none', label: 'domain not checked' });
  });

  it('is fine when every record was found', () => {
    const check = checkWith(line('dkim', 'found'), line('spf', 'found'), line('dmarc', 'found'));
    expect(domainHealth(check)).toEqual({ level: 'ok', label: 'domain ok' });
  });

  it('is still fine when a record is only unclear', () => {
    const check = checkWith(line('dkim', 'found'), line('spf', 'unclear'), line('dmarc', 'found'));
    expect(domainHealth(check)).toEqual({ level: 'ok', label: 'domain ok' });
  });

  it('does not call a domain fine while the DNS service had no answer about DKIM or DMARC', () => {
    const dkim = checkWith(
      line('dkim', 'unclear', false),
      line('spf', 'found'),
      line('dmarc', 'found'),
    );
    const dmarc = checkWith(
      line('dkim', 'found'),
      line('spf', 'found'),
      line('dmarc', 'unclear', false),
    );
    expect(domainHealth(dkim)).toEqual({ level: 'plain', label: 'domain unclear' });
    expect(domainHealth(dmarc)).toEqual({ level: 'plain', label: 'domain unclear' });
  });

  it('puts a record known to be missing ahead of one that is only unclear', () => {
    const check = checkWith(line('dkim', 'unclear', false), line('dmarc', 'missing'));
    expect(domainHealth(check)).toEqual({ level: 'warn', label: 'no DMARC' });
  });

  it('warns about a missing DMARC record', () => {
    const check = checkWith(line('dkim', 'found'), line('spf', 'found'), line('dmarc', 'missing'));
    expect(domainHealth(check)).toEqual({ level: 'warn', label: 'no DMARC' });
  });

  it('treats a missing signing record as the serious one', () => {
    const check = checkWith(
      line('dkim', 'missing'),
      line('spf', 'found'),
      line('dmarc', 'missing'),
    );
    expect(domainHealth(check)).toEqual({ level: 'bad', label: 'no DKIM' });
  });
});

describe('summaryChip', () => {
  const ready = addressHealth({
    connection: CONNECTION,
    lastTest: { at: NOW, ok: true, text: 'Sent' },
    now: NOW,
  });
  const noKey = addressHealth({ connection: undefined, lastTest: undefined, now: NOW });
  const noDmarc = { level: 'warn' as const, label: 'no DMARC' };

  it('shows the address health when the domain is fine or unchecked', () => {
    expect(summaryChip(ready, { level: 'ok', label: 'domain ok' })).toEqual({
      label: 'ready',
      level: 'ok',
    });
    expect(summaryChip(ready, domainHealth(undefined))).toEqual({ label: 'ready', level: 'ok' });
  });

  it('shows "ready" when the domain is only unclear', () => {
    expect(summaryChip(ready, { level: 'plain', label: 'domain unclear' })).toEqual({
      label: 'ready',
      level: 'ok',
    });
  });

  it('shows a missing record ahead of "ready"', () => {
    expect(summaryChip(ready, noDmarc)).toEqual({ label: 'no DMARC', level: 'warn' });
  });

  it('shows a missing key or failed test ahead of a missing record', () => {
    expect(summaryChip(noKey, noDmarc)).toEqual({ label: 'no key', level: 'bad' });
  });
});

describe('nextStepFor', () => {
  const passed = { at: NOW, ok: true, text: 'Sent' };
  const failed = { at: NOW, ok: false, text: 'Rejected' };
  const checked = checkWith(line('dkim', 'found'));

  it('is the test until a test was sent', () => {
    expect(nextStepFor(undefined, undefined)).toBe('test');
    expect(nextStepFor(failed, checked)).toBe('test');
  });

  it('is the domain check once a test was sent', () => {
    expect(nextStepFor(passed, undefined)).toBe('domain');
  });

  it('is nothing once both are done', () => {
    expect(nextStepFor(passed, checked)).toBeNull();
  });
});

describe('lineLevel', () => {
  const line = (key: CheckLine['key'], state: CheckLine['state']): CheckLine => ({
    key,
    label: key.toUpperCase(),
    state,
    name: 'x.example.org',
    advice: null,
    answered: true,
  });

  it('is fine for a record that was found, and plain for one that is unclear', () => {
    expect(lineLevel(line('dkim', 'found'))).toBe('ok');
    expect(lineLevel(line('spf', 'unclear'))).toBe('plain');
  });

  it('is bad for a missing signing key and a warning for any other missing record', () => {
    expect(lineLevel(line('dkim', 'missing'))).toBe('bad');
    expect(lineLevel(line('dmarc', 'missing'))).toBe('warn');
  });
});
