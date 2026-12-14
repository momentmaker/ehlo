import type { SiteConfig } from './config';
import { escapeHtml } from './html';
import { contentSecurityPolicy, countsVisits, umamiScript, visitEvent } from './policy';

export interface Page {
  path: string;
  title: string;
  description: string;
  /** HTML made by the site's own templates. Nothing a visitor typed ever reaches it. */
  body: string;
  /** Root-absolute paths, loaded after the files every page shares. */
  styles?: string[];
  scripts?: string[];
  unlisted?: boolean;
}

export const INSTALL_SECTION = '/guide/#3-install-ehlo';

// The logo, also used by the pictures for the store listing.
export const MARK =
  '<svg class="mark" viewBox="0 0 128 128" aria-hidden="true">' +
  '<rect width="128" height="128" rx="28" fill="#1c1b19"/>' +
  '<path d="M30 64H90A30 30 0 1 0 81.2 85.2" fill="none" stroke="#fbfaf7" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<circle cx="103" cy="93" r="10" fill="#ff5a36"/>' +
  '</svg>';

export function installButton(site: SiteConfig): string {
  const inStore = site.storeUrl !== '';
  const href = escapeHtml(inStore ? site.storeUrl : INSTALL_SECTION);
  const label = inStore ? 'Add to Chrome' : 'Install from GitHub';
  return `<a class="btn primary install" href="${href}"${visitEvent(site, 'install pressed')}>${label}</a>`;
}

function header(page: Page, site: SiteConfig): string {
  const current = page.path.startsWith('/guide/') ? ' aria-current="page"' : '';
  return `<header class="site-header">
<a class="brand" href="/" aria-label="ehlo, home">${MARK}<span class="wordmark">ehlo</span></a>
<nav class="site-nav" aria-label="Site">
<a class="nav-wide" href="/#how">How it works</a>
<a class="nav-wide" href="/#check">Check your domain</a>
<a href="/guide/"${current}${visitEvent(site, 'guide opened')}>Guide</a>
<a class="nav-mid" href="${escapeHtml(site.repoUrl)}">GitHub</a>
</nav>
${installButton(site)}
</header>`;
}

function footer(site: SiteConfig): string {
  const repo = escapeHtml(site.repoUrl);
  const line = countsVisits(site)
    ? 'No cookies. Visits are counted with Umami, which stores nothing on your device.'
    : 'No cookies, and nothing is stored on your device.';
  return `<footer class="site-footer">
<nav aria-label="Footer">
<a href="${repo}">GitHub</a>
<a href="/guide/">Guide</a>
<a href="/privacy/">Privacy</a>
<a href="${repo}/blob/main/LICENSE">MIT license</a>
</nav>
<p class="muted">${line}</p>
</footer>`;
}

export function layout(page: Page, site: SiteConfig): string {
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const url = escapeHtml(`${site.origin}${page.path}`);
  const listing = page.unlisted
    ? '<meta name="robots" content="noindex">'
    : `<link rel="canonical" href="${url}">`;
  const styles = (page.styles ?? [])
    .map((href) => `<link rel="stylesheet" href="${escapeHtml(href)}">`)
    .join('\n');
  const scripts = (page.scripts ?? [])
    .map((src) => `<script defer src="${escapeHtml(src)}"></script>`)
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${escapeHtml(contentSecurityPolicy(site))}">
<title>${title}</title>
<meta name="description" content="${description}">
${listing}
<meta property="og:type" content="website">
<meta property="og:site_name" content="ehlo">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${escapeHtml(site.origin)}/share.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="text/plain" href="/llms.txt" title="Instructions for AI assistants">
<link rel="stylesheet" href="/assets/ehlo.css">
<link rel="stylesheet" href="/assets/site.css">
${styles}
</head>
<body>
<a class="skip" href="#main">Skip to the content</a>
${header(page, site)}
<main id="main">
${page.body}
</main>
${footer(site)}
<script defer src="/assets/site.js"></script>
${scripts}
${umamiScript(site)}
</body>
</html>
`;
}
