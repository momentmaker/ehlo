import { describe, expect, it } from 'vitest';
import { SITE, type SiteConfig } from './config';
import { contentSecurityPolicy, countsVisits, umamiScript, visitEvent } from './policy';

const COUNTED: SiteConfig = {
  ...SITE,
  umamiScriptUrl: 'https://stats.example/script.js',
  umamiWebsiteId: 'abc-123',
};
const UNCOUNTED: SiteConfig = { ...SITE, umamiScriptUrl: '', umamiWebsiteId: '' };

describe('countsVisits', () => {
  it('needs both the script address and the website ID', () => {
    expect(countsVisits(COUNTED)).toBe(true);
    expect(countsVisits({ ...COUNTED, umamiScriptUrl: '' })).toBe(false);
    expect(countsVisits({ ...COUNTED, umamiWebsiteId: '' })).toBe(false);
  });
});

describe('contentSecurityPolicy', () => {
  it('allows the site itself and the DNS service of its check when visits are not counted', () => {
    expect(contentSecurityPolicy(UNCOUNTED)).toBe(
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src https://dns.google; base-uri 'none'; form-action 'none'",
    );
  });

  it('adds the counter, and only its origin, when visits are counted', () => {
    expect(contentSecurityPolicy(COUNTED)).toBe(
      "default-src 'none'; script-src 'self' https://stats.example; style-src 'self'; img-src 'self'; connect-src https://dns.google https://stats.example; base-uri 'none'; form-action 'none'",
    );
  });
});

describe('umamiScript', () => {
  it('counts only on the real domain and respects Do Not Track', () => {
    expect(umamiScript(COUNTED)).toBe(
      '<script defer src="https://stats.example/script.js" data-website-id="abc-123" data-domains="ehlo.orchurate.com" data-do-not-track="true"></script>',
    );
  });

  it('is left out while visits are not counted', () => {
    expect(umamiScript(UNCOUNTED)).toBe('');
  });
});

describe('visitEvent', () => {
  it('names the event, and nothing more', () => {
    expect(visitEvent(COUNTED, 'install pressed')).toBe(' data-count="install pressed"');
  });

  it("stays clear of the counter's own attribute, which holds a link until the counter answers", () => {
    expect(visitEvent(COUNTED, 'guide opened')).not.toContain('data-umami-event');
  });

  it('is left out while visits are not counted', () => {
    expect(visitEvent(UNCOUNTED, 'install pressed')).toBe('');
  });
});
