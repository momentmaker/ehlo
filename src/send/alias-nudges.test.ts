import { describe, expect, it } from 'vitest';
import { GMAIL, WORK } from '../testing/fixtures';
import { aliasNudge } from './alias-nudges';
import { SEND_AS_CUTOFF } from './from-entries';

const BEFORE = Date.UTC(2026, 11, 12);
const OLD = { address: 'Old@Elsewhere.org', name: 'Me Old' };
const OTHER = { address: 'other@elsewhere.org', name: 'Me Other' };

function nudge(overrides: Partial<Parameters<typeof aliasNudge>[0]> = {}) {
  return aliasNudge({
    gmailAccount: GMAIL,
    addresses: [],
    gmailAliases: [{ address: GMAIL, name: 'Me' }, OLD],
    dismissed: [],
    now: BEFORE,
    ...overrides,
  });
}

describe('aliasNudge', () => {
  it('suggests moving an alias on another domain that ehlo does not have', () => {
    expect(nudge()).toEqual({
      keys: ['me@gmail.com|old@elsewhere.org'],
      aliases: [OLD],
      text: 'Gmail may stop sending as Old@Elsewhere.org in January 2027. Set it up in ehlo to keep using it.',
    });
  });

  it('puts several aliases into one notice', () => {
    const combined = nudge({ gmailAliases: [OLD, OTHER] });
    expect(combined?.aliases).toEqual([OLD, OTHER]);
    expect(combined?.keys).toHaveLength(2);
    expect(combined?.text).toBe(
      'Gmail may stop sending as Old@Elsewhere.org and other@elsewhere.org in January 2027. Set them up in ehlo to keep using them.',
    );
  });

  it('says nothing about an address ehlo already has', () => {
    expect(nudge({ addresses: ['old@elsewhere.org'] })).toBeNull();
    expect(
      nudge({ gmailAliases: [{ address: WORK.address, name: 'x' }], addresses: [WORK.address] }),
    ).toBeNull();
  });

  it('leaves out an alias the user asked not to hear about', () => {
    expect(nudge({ dismissed: ['me@gmail.com|old@elsewhere.org'] })).toBeNull();
    expect(
      nudge({ gmailAliases: [OLD, OTHER], dismissed: ['me@gmail.com|old@elsewhere.org'] })?.aliases,
    ).toEqual([OTHER]);
  });

  it('says nothing after the removal date', () => {
    expect(nudge({ now: SEND_AS_CUTOFF })).toBeNull();
  });
});
