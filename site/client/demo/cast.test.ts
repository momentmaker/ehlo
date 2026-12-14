// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { cleanSignature } from '../../../src/signature/clean-signature';
import { demoCast } from './cast';

const cast = demoCast('example.org', Date.UTC(2026, 11, 14));

describe('demoCast', () => {
  it('has a Gmail address and two addresses on the visitor’s domain', () => {
    expect(cast.entries.map((entry) => [entry.address, entry.route, entry.marker])).toEqual([
      ['you@gmail.com', 'gmail', 'Gmail'],
      ['ada@example.org', 'ehlo', 'ehlo · Resend'],
      ['hello@example.org', 'ehlo', 'ehlo · Resend'],
    ]);
  });

  it('gives each address a signature of its own', () => {
    const signatures = [cast.gmailSignature, ...cast.identities.map((one) => one.signatureHtml)];
    expect(new Set(signatures).size).toBe(3);
    expect(signatures[1]).toContain('example.org');
  });

  it('writes signatures the extension’s cleaner leaves as they are', () => {
    for (const html of [
      cast.gmailSignature,
      ...cast.identities.map((one) => one.signatureHtml ?? ''),
    ])
      expect(cleanSignature(html)).toBe(html);
  });

  it('is the same after January, when Gmail’s own extra addresses are gone', () => {
    expect(demoCast('example.org', Date.UTC(2027, 5, 1)).entries).toEqual(cast.entries);
  });
});
