import { describe, expect, it } from 'vitest';
import { GMAIL, WORK } from '../testing/fixtures';
import type { GmailAlias } from '../types';
import {
  aliasesAwaitingSetup,
  buildFromEntries,
  entryLabel,
  findEntry,
  isGoogleMailbox,
  pickStartingAddress,
  SEND_AS_CUTOFF,
} from './from-entries';

const BEFORE = Date.UTC(2026, 11, 12);
const AFTER = SEND_AS_CUTOFF;
const SIDE = {
  ...WORK,
  id: 'id-side',
  address: 'side@example.com',
  displayName: 'Side',
  color: '#d93025',
};

const ME_IN_GMAIL: GmailAlias = { address: GMAIL, name: 'Me' };
const WORK_IN_GMAIL: GmailAlias = { address: 'ME@Example.com', name: 'Me Example' };
const OLD_ALIAS: GmailAlias = { address: 'old@elsewhere.org', name: 'Me Old' };
const SECOND_GMAIL: GmailAlias = { address: 'me.too@googlemail.com', name: 'Me Too' };

function entries(gmailAliases: GmailAlias[], now = BEFORE, identities = [WORK]) {
  return buildFromEntries({ gmailAccount: GMAIL, identities, gmailAliases, now });
}

describe('entryLabel', () => {
  it('shows the name and the address, or the address alone', () => {
    expect(entryLabel({ name: 'Me', address: GMAIL })).toBe('Me <me@gmail.com>');
    expect(entryLabel({ name: '', address: GMAIL })).toBe(GMAIL);
  });
});

describe('isGoogleMailbox', () => {
  it.each(['a@gmail.com', 'a@GoogleMail.com'])('is true for %s', (address) => {
    expect(isGoogleMailbox(address)).toBe(true);
  });

  it.each(['a@example.com', 'a@notgmail.com', 'a@gmail.com.evil.example'])(
    'is false for %s',
    (address) => {
      expect(isGoogleMailbox(address)).toBe(false);
    },
  );
});

describe('buildFromEntries', () => {
  it('lists the Gmail address, then ehlo addresses, then the other Gmail aliases', () => {
    const built = entries([ME_IN_GMAIL, OLD_ALIAS], BEFORE, [WORK, SIDE]);
    expect(built.map((entry) => entry.address)).toEqual([
      GMAIL,
      WORK.address,
      SIDE.address,
      OLD_ALIAS.address,
    ]);
  });

  it('marks the Gmail address as sent by Gmail, with the name Gmail has for it', () => {
    expect(entries([ME_IN_GMAIL])[0]).toEqual({
      address: GMAIL,
      name: 'Me',
      route: 'gmail',
      color: null,
      marker: 'Gmail',
      offersSetup: false,
    });
  });

  it('lists the Gmail address even when Gmail offers no alias list', () => {
    expect(entries([])[0]).toMatchObject({ address: GMAIL, name: '', route: 'gmail' });
  });

  it('marks an ehlo address with its colour and its provider', () => {
    expect(entries([ME_IN_GMAIL])[1]).toEqual({
      address: WORK.address,
      name: 'Me Example',
      route: 'ehlo',
      color: WORK.color,
      marker: 'ehlo · Resend',
      offersSetup: false,
    });
  });

  it('says so when an ehlo address has no key', () => {
    const built = entries([], BEFORE, [{ ...WORK, providerLabel: '', ready: false }]);
    expect(built[1]?.marker).toBe('ehlo · no key');
  });

  it('shows an address that is in both lists once, as ehlo’s, whatever its letter case', () => {
    const built = entries([ME_IN_GMAIL, WORK_IN_GMAIL]);
    expect(built.map((entry) => entry.address)).toEqual([GMAIL, WORK.address]);
    expect(built[1]?.route).toBe('ehlo');
  });

  it('warns that an alias on another domain may end, and offers to set it up', () => {
    expect(entries([ME_IN_GMAIL, OLD_ALIAS])[2]).toEqual({
      address: OLD_ALIAS.address,
      name: 'Me Old',
      route: 'gmail',
      color: null,
      marker: 'Gmail · may end Jan 2027',
      offersSetup: true,
    });
  });

  it('drops the warning and the offer from 1 February 2027', () => {
    expect(entries([ME_IN_GMAIL, OLD_ALIAS], AFTER)[2]).toMatchObject({
      marker: 'Gmail',
      offersSetup: false,
    });
    expect(entries([ME_IN_GMAIL, OLD_ALIAS], AFTER - 1)[2]?.offersSetup).toBe(true);
  });

  it('never warns about an alias Google hosts', () => {
    expect(entries([ME_IN_GMAIL, SECOND_GMAIL])[2]).toMatchObject({
      marker: 'Gmail',
      offersSetup: false,
    });
  });
});

describe('aliasesAwaitingSetup', () => {
  it('returns the aliases on other domains that ehlo does not have yet', () => {
    expect(
      aliasesAwaitingSetup({
        gmailAccount: GMAIL,
        addresses: [WORK.address],
        gmailAliases: [ME_IN_GMAIL, WORK_IN_GMAIL, OLD_ALIAS, SECOND_GMAIL],
        now: BEFORE,
      }),
    ).toEqual([OLD_ALIAS]);
  });

  it('returns none once the cutoff has passed', () => {
    expect(
      aliasesAwaitingSetup({
        gmailAccount: GMAIL,
        addresses: [],
        gmailAliases: [OLD_ALIAS],
        now: AFTER,
      }),
    ).toEqual([]);
  });
});

describe('findEntry', () => {
  it('finds an entry whatever the letter case, and nothing for null', () => {
    const built = entries([ME_IN_GMAIL]);
    expect(findEntry(built, 'ME@EXAMPLE.COM')?.address).toBe(WORK.address);
    expect(findEntry(built, null)).toBeUndefined();
    expect(findEntry(built, 'nobody@example.com')).toBeUndefined();
  });
});

describe('pickStartingAddress', () => {
  function pick(
    overrides: Partial<Parameters<typeof pickStartingAddress>[0]> & { aliases?: GmailAlias[] } = {},
  ) {
    const identities = overrides.identities ?? [WORK];
    return pickStartingAddress({
      entries: entries(overrides.aliases ?? [ME_IN_GMAIL, OLD_ALIAS], BEFORE, identities),
      identities,
      gmailAccount: GMAIL,
      originalRecipients: [],
      gmailFrom: GMAIL,
      ...overrides,
    });
  }

  it('is the Gmail address when nothing else applies', () => {
    expect(pick()).toBe(GMAIL);
  });

  it('is the default ehlo address', () => {
    expect(pick({ identities: [{ ...WORK, isDefault: true }] })).toBe(WORK.address);
  });

  it('is what Gmail itself selected, ahead of the default', () => {
    expect(
      pick({
        identities: [{ ...WORK, isDefault: true }],
        gmailFrom: OLD_ALIAS.address,
      }),
    ).toBe(OLD_ALIAS.address);
  });

  it('is the ehlo entry when Gmail selected an alias that ehlo also has', () => {
    expect(pick({ aliases: [ME_IN_GMAIL, WORK_IN_GMAIL], gmailFrom: 'ME@Example.com' })).toBe(
      WORK.address,
    );
  });

  it('is the ehlo address the conversation was sent to, ahead of what Gmail selected', () => {
    expect(pick({ originalRecipients: ['Me@Example.com'], gmailFrom: OLD_ALIAS.address })).toBe(
      WORK.address,
    );
  });

  it('ignores a Gmail selection that is not in the list', () => {
    expect(pick({ gmailFrom: 'gone@elsewhere.org' })).toBe(GMAIL);
  });
});
