import { describe, expect, it } from 'vitest';
import type { Identity } from '../types';
import {
  ADDRESS_COLORS,
  cleanAliases,
  connectionInUse,
  createConnection,
  createIdentity,
  DEFAULT_SETTINGS,
  isValidAddress,
  markDefault,
  MAX_STORED_ALIASES,
  maskKey,
  normalizeSettings,
  pickColor,
  replaceConnectionKey,
  repointIdentity,
  MAX_SIGNATURE_HTML,
  sameAddress,
  validateConnection,
  validateIdentity,
} from './schema';

const input = {
  gmailAccount: 'me@gmail.com',
  address: 'me@example.com',
  displayName: 'Me Example',
  replyTo: null,
  signatureHtml: null,
};

function identity(overrides: Partial<Identity> = {}): Identity {
  return {
    ...createIdentity(input, 'id-1', { connectionId: 'c1', color: ADDRESS_COLORS[0] as string }),
    ...overrides,
  };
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

  it('accepts a signature, and refuses one too long to keep', () => {
    expect(validateIdentity({ ...input, signatureHtml: '<div>Me</div>' }, [])).toBeNull();
    expect(
      validateIdentity({ ...input, signatureHtml: 'x'.repeat(MAX_SIGNATURE_HTML + 1) }, []),
    ).toBe('That signature is too long for ehlo to keep. Shorten it and save again.');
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

describe('createIdentity', () => {
  it('carries the connection and the color it was given', () => {
    expect(createIdentity(input, 'id-9', { connectionId: 'c2', color: '#d93025' })).toEqual({
      id: 'id-9',
      ...input,
      isDefault: false,
      connectionId: 'c2',
      color: '#d93025',
    });
  });
});

describe('pickColor', () => {
  it('offers eight distinct colors', () => {
    expect(new Set(ADDRESS_COLORS).size).toBe(8);
  });

  it('gives the first color nobody uses', () => {
    expect(pickColor([])).toBe(ADDRESS_COLORS[0]);
    expect(pickColor([ADDRESS_COLORS[0] as string, ADDRESS_COLORS[2] as string])).toBe(
      ADDRESS_COLORS[1],
    );
  });

  it('starts over when every color is used', () => {
    expect(pickColor([...ADDRESS_COLORS])).toBe(ADDRESS_COLORS[0]);
    expect(pickColor([...ADDRESS_COLORS, ADDRESS_COLORS[0] as string])).toBe(ADDRESS_COLORS[1]);
  });
});

describe('connections', () => {
  it('needs a key', () => {
    expect(validateConnection({ label: 'Work', apiKey: '   ' })).toBe('Enter an API key.');
    expect(validateConnection({ label: '', apiKey: 're_abc' })).toBeNull();
  });

  it('is created for Resend, trimmed, with a label that falls back to the provider', () => {
    expect(createConnection({ label: '  ', apiKey: ' re_abc ' }, 'c1')).toEqual({
      id: 'c1',
      provider: 'resend',
      label: 'Resend',
      apiKey: 're_abc',
    });
    expect(createConnection({ label: ' Work ', apiKey: 're_abc' }, 'c2').label).toBe('Work');
  });

  it('shows only the end of a key', () => {
    expect(maskKey('re_1234567890abcd')).toBe('…abcd');
    expect(maskKey('abc')).toBe('…');
  });
});

describe('cleanAliases', () => {
  it('keeps well-formed aliases, trimming names', () => {
    expect(cleanAliases([{ address: 'a@example.com', name: '  Ann  ' }])).toEqual([
      { address: 'a@example.com', name: 'Ann' },
    ]);
  });

  it.each([
    null,
    'text',
    42,
    {},
    [null],
    [{ address: 'not an address', name: 'x' }],
    [{ name: 'x' }],
  ])('keeps nothing of %j', (value) => {
    expect(cleanAliases(value)).toEqual([]);
  });

  it('treats a missing or odd name as empty and cuts a very long one', () => {
    expect(cleanAliases([{ address: 'a@example.com', name: 7 }])[0]?.name).toBe('');
    expect(
      cleanAliases([{ address: 'a@example.com', name: 'x'.repeat(500) }])[0]?.name,
    ).toHaveLength(100);
  });

  it('keeps a bounded number', () => {
    const many = Array.from({ length: 5000 }, (_, index) => ({
      address: `a${index}@example.com`,
      name: '',
    }));
    expect(cleanAliases(many)).toHaveLength(MAX_STORED_ALIASES);
  });
});

describe('changing what is already set up', () => {
  const connections = [
    { id: 'c1', provider: 'resend' as const, label: 'One', apiKey: 're_one' },
    { id: 'c2', provider: 'resend' as const, label: 'Two', apiKey: 're_two' },
  ];

  it('replaces the key of one connection and leaves the rest', () => {
    expect(replaceConnectionKey(connections, 'c2', '  re_new  ')).toEqual([
      connections[0],
      { ...connections[1], apiKey: 're_new' },
    ]);
  });

  it('points one address at another connection, keeping its color and default', () => {
    const first = identity({ id: 'a', isDefault: true, color: '#d93025' });
    const second = identity({ id: 'b' });
    expect(repointIdentity([first, second], 'a', 'c2')).toEqual([
      { ...first, connectionId: 'c2' },
      second,
    ]);
  });

  it('knows whether an address still uses a connection', () => {
    expect(connectionInUse([identity({ connectionId: 'c1' })], 'c1')).toBe(true);
    expect(connectionInUse([identity({ connectionId: 'c1' })], 'c2')).toBe(false);
  });
});
