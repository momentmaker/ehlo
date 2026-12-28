import { AGENT_GUIDE } from '../cli/guide';
import type { SiteConfig } from './config';
import { guidePage } from './guide';
import { homePage } from './home';
import { escapeHtml } from './html';
import { layout, type Page } from './layout';
import { llmsFullText, llmsText } from './llms';
import { notFoundPage } from './not-found';
import type { Manifest } from './permissions';
import { privacyPage } from './privacy';

export { SITE } from './config';

export interface SiteInput {
  setup: string;
  cloudflare: string;
  agents: string;
  manifest: Manifest;
  now: number;
  site: SiteConfig;
}

export interface SiteFile {
  path: string;
  content: string;
}

// Every file the pages load. The build script puts them in place and stops if one is missing.
export const STATIC_PATHS = [
  '/assets/ehlo.css',
  '/assets/site.css',
  '/assets/site.js',
  '/assets/home.css',
  '/assets/home.js',
  '/favicon.svg',
  '/grain.svg',
  '/icon-32.png',
  '/share.png',
];

export function sitePages(input: SiteInput): Page[] {
  return [
    homePage(input),
    guidePage(
      '/guide/',
      input.setup,
      "Set up ehlo in about fifteen minutes: verify your domain in Resend, make a key that can only send, and pick your address in Gmail's From.",
    ),
    guidePage(
      '/guide/cloudflare/',
      input.cloudflare,
      "Resend's DNS records for a domain at Cloudflare, and the DMARC record, step by step.",
    ),
    guidePage(
      '/guide/agents/',
      input.agents,
      'Let an AI agent or a script draft your mail, read every message in the browser, and have ehlo send them from your own address, one at a time.',
    ),
    privacyPage(input.site),
    notFoundPage(),
  ];
}

function filePath(path: string): string {
  return path.endsWith('/') ? `${path.slice(1)}index.html` : path.slice(1);
}

function sitemap(pages: Page[], site: SiteConfig): string {
  const urls = pages
    .filter((page) => !page.unlisted)
    .map((page) => `<url><loc>${escapeHtml(`${site.origin}${page.path}`)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
}

export function siteFiles(input: SiteInput): SiteFile[] {
  const pages = sitePages(input);
  return [
    ...pages.map((page) => ({ path: filePath(page.path), content: layout(page, input.site) })),
    { path: 'llms.txt', content: llmsText(input.site) },
    { path: 'llms-full.txt', content: llmsFullText(input) },
    { path: 'agents.txt', content: AGENT_GUIDE },
    { path: 'CNAME', content: `${new URL(input.site.origin).hostname}\n` },
    {
      path: 'robots.txt',
      content: `User-agent: *\nAllow: /\nSitemap: ${input.site.origin}/sitemap.xml\n`,
    },
    { path: 'sitemap.xml', content: sitemap(pages, input.site) },
  ];
}
