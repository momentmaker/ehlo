import { describe, expect, it } from 'vitest';
import { formatAddress } from './format-address';

const address = 'a@b.co';

describe('formatAddress', () => {
  it('puts a plain name before the address', () => {
    expect(formatAddress({ name: 'Ada Lovelace', address })).toBe('Ada Lovelace <a@b.co>');
  });

  it('returns the bare address when there is no name', () => {
    expect(formatAddress({ name: '', address })).toBe('a@b.co');
  });

  it('returns the bare address when the name is the address', () => {
    expect(formatAddress({ name: 'a@b.co', address })).toBe('a@b.co');
  });

  it('quotes a name containing a comma', () => {
    expect(formatAddress({ name: "O'Brien, Bob", address })).toBe('"O\'Brien, Bob" <a@b.co>');
  });

  it('escapes quotes inside a quoted name', () => {
    expect(formatAddress({ name: 'Bob "The Builder"', address })).toBe(
      '"Bob \\"The Builder\\"" <a@b.co>',
    );
  });

  it('escapes backslashes inside a quoted name', () => {
    expect(formatAddress({ name: 'Back\\slash', address })).toBe('"Back\\\\slash" <a@b.co>');
  });

  it('leaves non-ASCII names unquoted', () => {
    expect(formatAddress({ name: 'Zoë Müller', address })).toBe('Zoë Müller <a@b.co>');
  });

  it('removes line breaks so a name cannot start a new header', () => {
    const formatted = formatAddress({ name: 'Bob\r\nBcc: evil@x.co', address });
    expect(formatted).toBe('"Bob Bcc: evil@x.co" <a@b.co>');
  });
});
