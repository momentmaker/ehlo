// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { SITE, type SiteConfig } from './config';
import { installButton, layout, type Page } from './layout';
import { contentSecurityPolicy } from './policy';

const PAGE: Page = {
  path: '/guide/',
  title: 'Setting up ehlo · ehlo',
  description: 'How to set ehlo up.',
  body: '<h1>Setting up ehlo</h1>',
};
const COUNTED: SiteConfig = {
  ...SITE,
  storeUrl: '',
  umamiScriptUrl: 'https://stats.example/script.js',
  umamiWebsiteId: 'abc-123',
};
const UNCOUNTED: SiteConfig = { ...COUNTED, umamiScriptUrl: '', umamiWebsiteId: '' };
const IN_STORE: SiteConfig = {
  ...COUNTED,
  storeUrl: 'https://chromewebstore.google.com/detail/ehlo/abc',
};

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

function render(page: Partial<Page> = {}, site: SiteConfig = COUNTED): Document {
  return parse(layout({ ...PAGE, ...page }, site));
}

function content(doc: Document, selector: string): string | null {
  return doc.querySelector(selector)?.getAttribute('content') ?? null;
}

function links(root: ParentNode | null): [string | null, string | null][] {
  return [...(root?.querySelectorAll('a') ?? [])].map((a) => [
    a.textContent,
    a.getAttribute('href'),
  ]);
}

function scripts(doc: Document): (string | null)[] {
  return [...doc.querySelectorAll('script')].map((script) => script.getAttribute('src'));
}

describe('layout', () => {
  it('gives the page its title and description', () => {
    const doc = render();
    expect(doc.title).toBe('Setting up ehlo · ehlo');
    expect(content(doc, 'meta[name="description"]')).toBe('How to set ehlo up.');
  });

  it('escapes a title and a description', () => {
    const doc = render({ title: 'A <b> & "c"', description: 'D <i> & "e"' });
    expect(doc.title).toBe('A <b> & "c"');
    expect(content(doc, 'meta[name="description"]')).toBe('D <i> & "e"');
    expect(doc.querySelector('head b, head i')).toBeNull();
  });

  it('says where the page lives and what to show when it is shared', () => {
    const doc = render();
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://ehlo.orchurate.com/guide/',
    );
    expect(content(doc, 'meta[property="og:url"]')).toBe('https://ehlo.orchurate.com/guide/');
    expect(content(doc, 'meta[property="og:title"]')).toBe('Setting up ehlo · ehlo');
    expect(content(doc, 'meta[property="og:image"]')).toBe('https://ehlo.orchurate.com/share.png');
  });

  it('keeps an unlisted page out of search engines', () => {
    const doc = render({ path: '/404.html', unlisted: true });
    expect(content(doc, 'meta[name="robots"]')).toBe('noindex');
    expect(doc.querySelector('link[rel="canonical"]')).toBeNull();
  });

  it('carries the policy', () => {
    expect(content(render(), 'meta[http-equiv="Content-Security-Policy"]')).toBe(
      contentSecurityPolicy(COUNTED),
    );
  });

  it('puts the body in the main part of the page, which the skip link leads to', () => {
    const doc = render();
    expect(doc.querySelector('main#main h1')?.textContent).toBe('Setting up ehlo');
    expect(doc.querySelector('a.skip')?.getAttribute('href')).toBe('#main');
  });

  it('has the same header on every page', () => {
    expect(links(render().querySelector('header'))).toEqual([
      ['ehlo', '/'],
      ['How it works', '/#how'],
      ['Check your domain', '/#check'],
      ['Guide', '/guide/'],
      ['GitHub', 'https://github.com/momentmaker/ehlo'],
      ['Install from GitHub', '/guide/#3-install-ehlo'],
    ]);
  });

  it('marks the guide in the header while a guide page is open', () => {
    const current = (path: string) =>
      render({ path }).querySelector('header [aria-current="page"]')?.textContent ?? null;
    expect(current('/guide/')).toBe('Guide');
    expect(current('/guide/cloudflare/')).toBe('Guide');
    expect(current('/privacy/')).toBeNull();
  });

  it('has the same footer on every page', () => {
    const footer = render().querySelector('footer');
    expect(links(footer)).toEqual([
      ['GitHub', 'https://github.com/momentmaker/ehlo'],
      ['Guide', '/guide/'],
      ['Privacy', '/privacy/'],
      ['MIT license', 'https://github.com/momentmaker/ehlo/blob/main/LICENSE'],
    ]);
    expect(footer?.querySelector('p')?.textContent).toBe(
      'No cookies. Visits are counted with Umami, which stores nothing on your device.',
    );
  });

  it('does not claim to count visits when it does not', () => {
    const doc = render({}, UNCOUNTED);
    expect(doc.querySelector('footer p')?.textContent).toBe(
      'No cookies, and nothing is stored on your device.',
    );
    expect(scripts(doc)).toEqual(['/assets/site.js']);
    expect(doc.querySelectorAll('[data-count]')).toHaveLength(0);
  });

  it('counts two things in the header, by name', () => {
    const named = [...render().querySelectorAll('header [data-count]')].map((el) =>
      el.getAttribute('data-count'),
    );
    expect(named).toEqual(['guide opened', 'install pressed']);
  });

  it('loads the page script on every page, and the counter after it', () => {
    expect(scripts(render())).toEqual(['/assets/site.js', 'https://stats.example/script.js']);
  });

  it('loads what a page adds after what every page shares', () => {
    const doc = render({ styles: ['/assets/home.css'], scripts: ['/assets/home.js'] });
    const sheets = [...doc.querySelectorAll('link[rel="stylesheet"]')].map((link) =>
      link.getAttribute('href'),
    );
    expect(sheets).toEqual(['/assets/ehlo.css', '/assets/site.css', '/assets/home.css']);
    expect(scripts(doc)).toEqual([
      '/assets/site.js',
      '/assets/home.js',
      'https://stats.example/script.js',
    ]);
  });

  it('points an AI assistant at the instructions written for it', () => {
    const link = render().querySelector('link[rel="alternate"][type="text/plain"]');
    expect(link?.getAttribute('href')).toBe('/llms.txt');
    expect(link?.getAttribute('title')).toBe('Instructions for AI assistants');
  });

  it('has nothing inline that the policy would block', () => {
    expect(render().querySelectorAll('style, [style], script:not([src])')).toHaveLength(0);
  });
});

describe('installButton', () => {
  it('leads to the install section of the guide until ehlo is in the store', () => {
    const button = parse(installButton(COUNTED)).querySelector('a');
    expect(button?.textContent).toBe('Install from GitHub');
    expect(button?.getAttribute('href')).toBe('/guide/#3-install-ehlo');
  });

  it('leads to the store once there is a listing', () => {
    const button = parse(installButton(IN_STORE)).querySelector('a');
    expect(button?.textContent).toBe('Add to Chrome');
    expect(button?.getAttribute('href')).toBe('https://chromewebstore.google.com/detail/ehlo/abc');
  });
});
