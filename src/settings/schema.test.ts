import { describe, expect, it } from 'vitest';
import type { Identity } from '../types';
import {
  createIdentity,
  DEFAULT_SETTINGS,
  isValidAddress,
  markDefault,
  normalizeSettings,
  sameAddress,
  validateIdentity,
} from './schema';

const input = {
  gmailAccount: 'me@gmail.com',
  address: 'me@example.com',
  displayName: 'Me Example',
  replyTo: null,
};

function identity(overrides: Partial<Identity> = {}): Identity {
  return { ...createIdentity(input, 'id-1'), ...overrides };
}

describe('isValidAddress', () => {
  it.each(['you@yourdomain.com', 'a.b+c@sub.example.co'])('accepts %s', (value) => {
    expect(isValidAddress(value)).toBe(true);
  });

  it.each(['no-at', 'a@b', 'a b@c.com', '<a@b.co>', 'a@b.co,c@d.co', ''])('rejects %j', (value) => {
    expect(isValidAddress(value)).toBe(false);
  });
});

describe('sameAddress', () => {
  it('ignores case and surrounding spaces', () => {
    expect(sameAddress(' Me@Example.com', 'me@example.com ')).toBe(true);
  });
});

describe('normalizeSettings', () => {
  it('returns the defaults for missing input', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps valid values', () => {
    expect(normalizeSettings({ undoSeconds: 10, blindCopy: false })).toEqual({
      undoSeconds: 10,
      blindCopy: false,
    });
  });

  it('clamps the undo window to 30 seconds', () => {
    expect(normalizeSettings({ undoSeconds: 90 }).undoSeconds).toBe(30);
  });

  it('clamps a negative undo window to zero', () => {
    expect(normalizeSettings({ undoSeconds: -4 }).undoSeconds).toBe(0);
  });

  it('falls back to the default for a non-numeric undo window', () => {
    expect(normalizeSettings({ undoSeconds: 'soon' }).undoSeconds).toBe(5);
  });
});

describe('validateIdentity', () => {
  it('accepts a complete identity', () => {
    expect(validateIdentity(input, [])).toBeNull();
  });

  it('rejects an invalid Gmail address', () => {
    expect(validateIdentity({ ...input, gmailAccount: 'me' }, [])).toBe(
      'Enter the Gmail address this identity belongs to.',
    );
  });

  it('rejects an invalid sending address', () => {
    expect(validateIdentity({ ...input, address: 'me@' }, [])).toBe(
      'Enter a valid sending address.',
    );
  });

  it('rejects a sending address equal to the Gmail address', () => {
    expect(validateIdentity({ ...input, address: 'ME@gmail.com' }, [])).toBe(
      'The sending address must differ from the Gmail address.',
    );
  });

  it('rejects an empty display name', () => {
    expect(validateIdentity({ ...input, displayName: '  ' }, [])).toBe('Enter a display name.');
  });

  it('rejects an invalid reply-to address', () => {
    expect(validateIdentity({ ...input, replyTo: 'nope' }, [])).toBe(
      'Enter a valid reply-to address or leave it empty.',
    );
  });

  it('rejects a duplicate for the same Gmail account', () => {
    expect(validateIdentity({ ...input, address: 'Me@Example.com' }, [identity()])).toBe(
      'That address is already set up for this Gmail account.',
    );
  });

  it('allows the same address under a different Gmail account', () => {
    expect(
      validateIdentity({ ...input, gmailAccount: 'other@gmail.com' }, [identity()]),
    ).toBeNull();
  });
});

describe('markDefault', () => {
  it('makes one identity the default and clears the others for that Gmail account', () => {
    const first = identity({ id: 'a', isDefault: true });
    const second = identity({ id: 'b', address: 'two@example.com' });
    const result = markDefault([first, second], 'b', true);
    expect(result.map((entry) => entry.isDefault)).toEqual([false, true]);
  });

  it('leaves defaults of other Gmail accounts alone', () => {
    const mine = identity({ id: 'a' });
    const theirs = identity({ id: 'b', gmailAccount: 'other@gmail.com', isDefault: true });
    const result = markDefault([mine, theirs], 'a', true);
    expect(result.map((entry) => entry.isDefault)).toEqual([true, true]);
  });

  it('clears a default', () => {
    const result = markDefault([identity({ id: 'a', isDefault: true })], 'a', false);
    expect(result[0]?.isDefault).toBe(false);
  });

  it('returns the list unchanged for an unknown id', () => {
    const list = [identity({ id: 'a' })];
    expect(markDefault(list, 'missing', true)).toEqual(list);
  });
});
