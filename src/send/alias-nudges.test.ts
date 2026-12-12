import { describe, expect, it } from 'vitest';
import { GMAIL, WORK } from '../testing/fixtures';
import { aliasNudges } from './alias-nudges';
import { SEND_AS_CUTOFF } from './from-entries';

const BEFORE = Date.UTC(2026, 11, 12);
const OLD = { address: 'Old@Elsewhere.org', name: 'Me Old' };

function nudges(overrides: Partial<Parameters<typeof aliasNudges>[0]> = {}) {
  return aliasNudges({
    gmailAccount: GMAIL,
    addresses: [],
    gmailAliases: [{ address: GMAIL, name: 'Me' }, OLD],
    dismissed: [],
    now: BEFORE,
    ...overrides,
  });
}

describe('aliasNudges', () => {
  it('suggests moving an alias on another domain that ehlo does not have', () => {
    expect(nudges()).toEqual([
      {
        key: 'me@gmail.com|old@elsewhere.org',
        alias: OLD,
        text: 'Gmail may stop sending as Old@Elsewhere.org in January 2027. Set it up in ehlo to keep using it.',
      },
    ]);
  });

  it('says nothing about an address ehlo already has', () => {
    expect(nudges({ addresses: ['old@elsewhere.org'] })).toEqual([]);
    expect(
      nudges({ gmailAliases: [{ address: WORK.address, name: 'x' }], addresses: [WORK.address] }),
    ).toEqual([]);
  });

  it('says nothing once dismissed', () => {
    expect(nudges({ dismissed: ['me@gmail.com|old@elsewhere.org'] })).toEqual([]);
  });

  it('says nothing after the removal date', () => {
    expect(nudges({ now: SEND_AS_CUTOFF })).toEqual([]);
  });
});
