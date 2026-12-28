// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import agents from '../docs/agents.md?raw';
import cloudflare from '../docs/dns-cloudflare.md?raw';
import setup from '../docs/setup.md?raw';
import manifestText from '../manifest.json?raw';
import { GUIDE_CLOUDFLARE_URL, GUIDE_DNS_URL, GUIDE_URL } from '../src/ui/links';
import { SITE } from './config';
import { siteFiles, STATIC_PATHS, type SiteInput } from './files';
import type { Manifest } from './permissions';
import { contentSecurityPolicy } from './policy';

const INPUT: SiteInput = {
  setup,
  cloudflare,
  agents,
  manifest: JSON.parse(manifestText) as Manifest,
  now: Date.UTC(2026, 11, 14),
  site: SITE,
};
const files = siteFiles(INPUT);
const pages = files.filter((file) => file.path.endsWith('.html'));

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

function fileContent(path: string): string | undefined {
  return files.find((file) => file.path === path)?.content;
}

describe('siteFiles', () => {
  it('makes every file of the site', () => {
    expect(files.map((file) => file.path)).toEqual([
      'index.html',
      'guide/index.html',
      'guide/cloudflare/index.html',
      'guide/agents/index.html',
      'privacy/index.html',
      '404.html',
      'llms.txt',
      'llms-full.txt',
      'agents.txt',
      'CNAME',
      'robots.txt',
      'sitemap.xml',
    ]);
  });

  it('has instructions for an AI assistant, in the plain text such a reader wants', () => {
    expect(fileContent('llms.txt')).toContain('This file is for an AI assistant');
    expect(fileContent('llms-full.txt')).toContain('## If something goes wrong');
  });

  it('names the domain the site lives at', () => {
    expect(fileContent('CNAME')).toBe('ehlo.orchurate.com\n');
  });

  it('points search engines at the list of pages', () => {
    expect(fileContent('robots.txt')).toBe(
      'User-agent: *\nAllow: /\nSitemap: https://ehlo.orchurate.com/sitemap.xml\n',
    );
  });

  it('leaves the 404 page out of the list of pages', () => {
    expect(fileContent('sitemap.xml')).not.toContain('404');
  });

  it('lists the guide pages for search engines', () => {
    expect(fileContent('sitemap.xml')).toContain('<loc>https://ehlo.orchurate.com/</loc>');
    expect(fileContent('sitemap.xml')).toContain('<loc>https://ehlo.orchurate.com/guide/</loc>');
    expect(fileContent('sitemap.xml')).toContain(
      '<loc>https://ehlo.orchurate.com/guide/cloudflare/</loc>',
    );
    expect(fileContent('sitemap.xml')).toContain('<loc>https://ehlo.orchurate.com/privacy/</loc>');
  });

  it('opens the store listing from the install button', () => {
    expect(SITE.storeUrl).toMatch(/^https:\/\/chromewebstore\.google\.com\/detail\//);
    const home = parse(fileContent('index.html') ?? '');
    expect(home.querySelector('#top a.install')?.getAttribute('href')).toBe(SITE.storeUrl);
  });

  it('names the same listing in the install step of the guide', () => {
    const guide = parse(fileContent('guide/index.html') ?? '');
    const links = [...guide.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toContain(SITE.storeUrl);
  });

  it('keeps the anchors that the extension and the install button lead to', () => {
    const guide = parse(fileContent('guide/index.html') ?? '');
    expect(guide.getElementById('1-verify-your-domain-in-resend')).not.toBeNull();
    expect(guide.getElementById('3-install-ehlo')).not.toBeNull();
  });
});

// A heading that jumps a level (an h3 right under an h1) loses someone who moves through a
// page by its headings with a screen reader.
function skippedLevels(doc: Document): string[] {
  const levels = [...doc.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((heading) => ({
    level: Number(heading.tagName.slice(1)),
    text: heading.textContent ?? '',
  }));
  return levels
    .filter((heading, index) => heading.level > (levels[index - 1]?.level ?? 0) + 1)
    .map((heading) => heading.text);
}

describe('skippedLevels', () => {
  it('names a heading that jumps a level', () => {
    expect(skippedLevels(parse('<h1>A</h1><h3>B</h3><h2>C</h2><h3>D</h3>'))).toEqual(['B']);
  });
});

describe.each(pages)('$path', ({ content }) => {
  const doc = parse(content);

  it('never jumps a heading level', () => {
    expect(skippedLevels(doc)).toEqual([]);
  });

  it('has a title, a description and one main heading', () => {
    expect(doc.title).not.toBe('');
    expect(doc.querySelector('meta[name="description"]')?.getAttribute('content')).toBeTruthy();
    expect(doc.querySelectorAll('h1')).toHaveLength(1);
  });

  it('carries the policy', () => {
    expect(
      doc.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content'),
    ).toBe(contentSecurityPolicy(SITE));
  });

  it('loads only files the build makes, and the counter', () => {
    const loaded = [
      ...doc.querySelectorAll('script[src], img[src], link[rel="stylesheet"], link[rel="icon"]'),
    ].map((element) => element.getAttribute('src') ?? element.getAttribute('href') ?? '');
    for (const address of loaded)
      expect(address === SITE.umamiScriptUrl || STATIC_PATHS.includes(address), address).toBe(true);
  });

  it('has nothing inline that the policy would block', () => {
    expect(doc.querySelectorAll('style, [style], script:not([src])')).toHaveLength(0);
    const handlers = [...doc.querySelectorAll('*')].flatMap((element) =>
      element.getAttributeNames().filter((name) => name.startsWith('on')),
    );
    expect(handlers).toEqual([]);
  });
});

describe('links', () => {
  const documents = new Map(
    pages.map((page) => [`/${page.path.replace(/index\.html$/, '')}`, parse(page.content)]),
  );

  function resolves(href: string, from: Document): boolean {
    const [path = '', fragment = ''] = href.split('#');
    const target = path === '' ? from : documents.get(path);
    if (target === undefined) return STATIC_PATHS.includes(path);
    return fragment === '' || target.getElementById(fragment) !== null;
  }

  it('inside the site all lead to a page, a file or a heading that exists', () => {
    const broken: string[] = [];
    for (const [from, doc] of documents)
      for (const link of doc.querySelectorAll('a[href]')) {
        const href = link.getAttribute('href') ?? '';
        if (/^(https:|mailto:)/.test(href)) continue;
        if (!resolves(href, doc)) broken.push(`${from} → ${href}`);
      }
    expect(broken).toEqual([]);
  });

  it('never turn an example address in the text into a link that opens mail', () => {
    const mail = pages.flatMap((page) =>
      [...parse(page.content).querySelectorAll('a[href^="mailto:"]')].map(
        (a) => `${page.path}: ${a.getAttribute('href')}`,
      ),
    );
    expect(mail).toEqual([]);
  });

  it('to other sites all use https', () => {
    const plain = pages.flatMap((page) =>
      [...parse(page.content).querySelectorAll('a[href^="http:"]')].map((a) =>
        a.getAttribute('href'),
      ),
    );
    expect(plain).toEqual([]);
  });

  it.each([GUIDE_URL, GUIDE_DNS_URL, GUIDE_CLOUDFLARE_URL])(
    'from the extension lead to a page and a heading of the site: %s',
    (address) => {
      const url = new URL(address);
      expect(url.origin).toBe(SITE.origin);
      expect(resolves(`${url.pathname}${url.hash}`, parse(''))).toBe(true);
    },
  );
});
