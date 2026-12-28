// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { SITE, type SiteConfig } from './config';
import { PRIVACY_UPDATED, privacyPage } from './privacy';

const COUNTED: SiteConfig = {
  ...SITE,
  umamiScriptUrl: 'https://stats.example/script.js',
  umamiWebsiteId: 'abc-123',
};
const UNCOUNTED: SiteConfig = { ...SITE, umamiScriptUrl: '', umamiWebsiteId: '' };

function text(site: SiteConfig): string {
  const doc = new DOMParser().parseFromString(privacyPage(site).body, 'text/html');
  return doc.body.textContent ?? '';
}

describe('privacyPage', () => {
  it('is the page the footer leads to', () => {
    const page = privacyPage(COUNTED);
    expect(page.path).toBe('/privacy/');
    expect(page.title).toBe('Privacy · ehlo');
  });

  it('says that the people who make ehlo receive nothing', () => {
    expect(text(COUNTED)).toContain('The people who make it receive nothing from it');
  });

  it('says what the extension sends, and to whom', () => {
    expect(text(COUNTED)).toContain('api.resend.com');
    expect(text(COUNTED)).toContain('dns.google');
    expect(text(COUNTED)).toContain('only when you press Check domain');
  });

  it('says that a copy of each message goes to your own Gmail address', () => {
    expect(text(COUNTED)).toContain('your own Gmail address as a hidden recipient');
  });

  it('says where the key is kept, and that removing the extension removes it', () => {
    expect(text(COUNTED)).toContain("Chrome's own storage for extensions, on your computer");
    expect(text(COUNTED)).toContain('Removing the extension removes all of it.');
  });

  it('says what the command on your computer is told, and what it never gets', () => {
    expect(text(COUNTED)).toContain('Agents are off unless you turn them on');
    expect(text(COUNTED)).toContain(
      'never given your key, your signatures, or anything from Gmail',
    );
  });

  it('describes the counter when the site counts visits', () => {
    expect(text(COUNTED)).toContain('Umami');
    expect(text(COUNTED)).toContain('Do Not Track');
  });

  it('says where the counter runs, so the address in the page source is explained', () => {
    expect(text(COUNTED)).toContain('stats.example');
  });

  it('says how closely the counter places a visitor: by country, as the server is set up', () => {
    expect(text(COUNTED)).toContain('screen size, language and country');
    expect(text(COUNTED)).not.toContain('region');
  });

  it('says so when the site does not count visits', () => {
    expect(text(UNCOUNTED)).not.toContain('Umami');
    expect(text(UNCOUNTED)).toContain('Visits are not counted.');
  });

  it('says what the check on this site sends, and that a typed domain stays in the page', () => {
    expect(text(UNCOUNTED)).toContain('When you press Check domain on this site');
    expect(text(UNCOUNTED)).toContain("carries the domain's name and nothing else");
    expect(text(UNCOUNTED)).toContain('stays in the page');
  });

  it('carries the date it was last changed', () => {
    expect(text(COUNTED)).toContain(`Last changed ${PRIVACY_UPDATED}.`);
  });
});
