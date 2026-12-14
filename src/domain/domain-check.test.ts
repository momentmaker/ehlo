import { describe, expect, it, vi } from 'vitest';
import { checkDomain, DMARC_RULE, domainOf, isDomainCheck } from './domain-check';
import type { DnsRule, TxtLookup } from './domain-check';

const NOW = Date.UTC(2026, 11, 14);

const SIGNING: DnsRule = {
  key: 'dkim',
  label: 'DKIM',
  names: (domain) => [`key._domainkey.${domain}`],
  matches: (record) => record.startsWith('p='),
  whenAbsent: 'missing',
  advice: (domain) => `Add the signing record for ${domain}.`,
};
const BOUNCES: DnsRule = {
  key: 'spf',
  label: 'SPF',
  names: (domain) => [`send.${domain}`],
  matches: (record) => record.startsWith('v=spf1'),
  whenAbsent: 'unclear',
  advice: () => 'It may be under another name.',
};

function lookupIn(zone: Record<string, string[] | null>) {
  return vi.fn<TxtLookup>(async (name) => (name in zone ? (zone[name] ?? null) : []));
}

describe('domainOf', () => {
  it('is the part after the @, in lower case', () => {
    expect(domainOf(' Me@Mail.Example.COM ')).toBe('mail.example.com');
  });
});

describe('checkDomain', () => {
  it('finds a record at the name the rule gives', async () => {
    const lookup = lookupIn({ 'key._domainkey.example.com': ['p=MIGf'] });
    const check = await checkDomain('example.com', [SIGNING], lookup, NOW);
    expect(check.lines).toEqual([
      {
        key: 'dkim',
        label: 'DKIM',
        state: 'found',
        name: 'key._domainkey.example.com',
        advice: null,
        answered: true,
      },
    ]);
  });

  it('reports a missing record, with what to do about it', async () => {
    const check = await checkDomain('example.com', [SIGNING], lookupIn({}), NOW);
    expect(check.lines[0]).toEqual({
      key: 'dkim',
      label: 'DKIM',
      state: 'missing',
      name: 'key._domainkey.example.com',
      advice: 'Add the signing record for example.com.',
      answered: true,
    });
  });

  it('does not count a record of another kind at the same name', async () => {
    const lookup = lookupIn({ 'key._domainkey.example.com': ['v=spf1 ~all'] });
    const check = await checkDomain('example.com', [SIGNING], lookup, NOW);
    expect(check.lines[0]?.state).toBe('missing');
  });

  it('says unclear, not missing, when a rule says absence proves nothing', async () => {
    const check = await checkDomain('example.com', [BOUNCES], lookupIn({}), NOW);
    expect(check.lines[0]?.state).toBe('unclear');
    expect(check.lines[0]?.advice).toBe('It may be under another name.');
  });

  it('says unclear when the DNS service had no answer for the name', async () => {
    const lookup = lookupIn({ 'key._domainkey.example.com': null });
    const check = await checkDomain('example.com', [SIGNING], lookup, NOW);
    expect(check.lines[0]?.state).toBe('unclear');
  });

  it('looks for DMARC at each parent domain and stops at the first one found', async () => {
    const lookup = lookupIn({ '_dmarc.example.co.uk': ['v=DMARC1; p=none;'] });
    const check = await checkDomain('mail.example.co.uk', [DMARC_RULE], lookup, NOW);
    expect(check.lines[0]).toMatchObject({ state: 'found', name: '_dmarc.example.co.uk' });
    expect(lookup.mock.calls.map(([name]) => name)).toEqual([
      '_dmarc.mail.example.co.uk',
      '_dmarc.example.co.uk',
    ]);
  });

  it('reports DMARC as missing after trying every parent, naming the domain itself', async () => {
    const lookup = lookupIn({ '_dmarc.example.com': ['some other text'] });
    const check = await checkDomain('mail.example.com', [DMARC_RULE], lookup, NOW);
    expect(check.lines[0]).toMatchObject({
      state: 'missing',
      name: '_dmarc.mail.example.com',
      advice: 'Add a TXT record at _dmarc.mail.example.com with the value v=DMARC1; p=none;',
    });
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it('keeps the order of the rules, and records when and what was checked', async () => {
    const check = await checkDomain(
      'example.com',
      [SIGNING, BOUNCES, DMARC_RULE],
      lookupIn({}),
      NOW,
    );
    expect(check.at).toBe(NOW);
    expect(check.domain).toBe('example.com');
    expect(check.lines.map((line) => line.key)).toEqual(['dkim', 'spf', 'dmarc']);
  });

  it('lets a failure to reach the DNS service reach the caller', async () => {
    const lookup: TxtLookup = async () => {
      throw new Error('offline');
    };
    await expect(checkDomain('example.com', [SIGNING], lookup, NOW)).rejects.toThrow('offline');
  });

  it('marks a line the DNS service had no answer for, and does not tell the user to add a record', async () => {
    const lookup = lookupIn({ 'key._domainkey.example.com': null });
    const check = await checkDomain('example.com', [SIGNING], lookup, NOW);
    expect(check.lines[0]).toMatchObject({ state: 'unclear', answered: false });
    expect(check.lines[0]?.advice).toBe(
      'The DNS service had no answer for this name. Try again in a minute.',
    );
  });

  it('says so when DMARC was found at a parent and not at the domain itself', async () => {
    const lookup = lookupIn({ '_dmarc.uk.com': ['v=DMARC1; p=none;'] });
    const check = await checkDomain('brand.uk.com', [DMARC_RULE], lookup, NOW);
    expect(check.lines[0]).toMatchObject({ state: 'found', name: '_dmarc.uk.com' });
    expect(check.lines[0]?.advice).toBe(
      'Found at uk.com, not at brand.uk.com itself. That covers brand.uk.com only if uk.com is your own domain. If it is not, add a TXT record at _dmarc.brand.uk.com with the value v=DMARC1; p=none;',
    );
  });

  it('adds nothing to a DMARC record found at the domain itself', async () => {
    const lookup = lookupIn({ '_dmarc.example.com': ['v=DMARC1; p=none;'] });
    const check = await checkDomain('example.com', [DMARC_RULE], lookup, NOW);
    expect(check.lines[0]?.advice).toBeNull();
  });
});

describe('isDomainCheck', () => {
  const LINE = {
    key: 'dkim',
    label: 'DKIM',
    state: 'found',
    name: 'resend._domainkey.example.com',
    advice: null,
    answered: true,
  };
  const STORED = { at: 1, domain: 'example.com', lines: [LINE] };

  it('accepts a check as ehlo stores it', () => {
    expect(isDomainCheck(STORED)).toBe(true);
    expect(isDomainCheck({ ...STORED, lines: [{ ...LINE, advice: 'Add it.' }] })).toBe(true);
  });

  it.each([
    ['nothing', null],
    ['a bare string', 'found'],
    ['no time', { ...STORED, at: undefined }],
    ['a time that is not a number', { ...STORED, at: Number.NaN }],
    ['no domain', { ...STORED, domain: 7 }],
    ['lines that are not a list', { ...STORED, lines: {} }],
    ['a line that is not an object', { ...STORED, lines: [null] }],
    ['a line with an unknown record', { ...STORED, lines: [{ ...LINE, key: 'bimi' }] }],
    ['a line with an unknown state', { ...STORED, lines: [{ ...LINE, state: 'ok' }] }],
    ['a line without a label', { ...STORED, lines: [{ ...LINE, label: undefined }] }],
    ['a line without a name', { ...STORED, lines: [{ ...LINE, name: undefined }] }],
    ['a line whose advice is not text', { ...STORED, lines: [{ ...LINE, advice: 3 }] }],
    [
      'a line from before answers were recorded',
      { ...STORED, lines: [{ ...LINE, answered: undefined }] },
    ],
  ])('rejects %s', (_what, value) => {
    expect(isDomainCheck(value)).toBe(false);
  });
});
