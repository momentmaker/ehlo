# ehlo Website, Part 1: The Site, Standing Still — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put a plain, correct website for ehlo live at `https://ehlo.orchurate.com`: a home page with every section and its three date states, the guide, a privacy page, a 404 page, the permission list read from the manifest, an enforced policy on what the pages may talk to, Umami, and a GitHub Pages deploy.

**Architecture:** The site is made of pure TypeScript functions in `site/` that turn text into text: the two guide documents, the manifest and the current time go in, and a list of files comes out. They share code with the extension by importing from `src/`. A thin script in `scripts/` does all the reading and writing: it bundles those functions for Node with esbuild, asks them for the files, writes them to `dist-site/`, and copies the styles and pictures beside them. Because the functions are pure, the whole built site is checked in ordinary unit tests.

**Tech Stack:** TypeScript 6 (strict), esbuild, Vitest 5 with jsdom, `marked` 18 (new, dev-only), GitHub Actions and GitHub Pages. No framework, no runtime dependency.

**Spec:** `docs/superpowers/specs/2026-12-14-ehlo-website-design.md`. This plan is the first of the two in its section 15. The demo, "Make it yours", the live checker and the eleven effects are the second plan.

## Decisions the spec leaves open

These need the owner's yes with the plan. Task 10 writes them into the spec.

1. **The number of days is written by the page's script.** A count baked in when the site is built would be wrong the next day. Without scripts the date line reads "Starting in January 2027".
2. **This plan's policy allows the site itself and Umami, and nothing else.** Google's DNS service is added to the policy, and to the privacy page's part about this website, by the second plan, together with the checker that uses it. A page should not be allowed what it does not do.
3. **The hero shows a still picture of the compose window,** drawn in HTML and CSS. The second plan puts the live demo in its place and keeps the picture for visitors without scripts. "Check your domain" explains the three records and points at the check in the extension until the live checker arrives.
4. **The guide gains two links:** to the releases page, where "Install from GitHub" leads, and to the README for building from source. The install path only works once a release with the zip exists on GitHub; publishing one is the owner's call (`docs/release.md`, steps 4 to 6).
5. **Three small additions:** `sitemap.xml` and `robots.txt`, because the first reader in the spec arrives from a search; an "On this page" list on the guide pages; a `npm run share-image` script for the share picture.
6. **The `CNAME` file is written, as the spec says, but GitHub ignores it for sites deployed by a workflow.** The domain is set in the repository's Pages settings in "Going live".
7. **Umami is set from the start:** the owner gave the script address and the website ID on 2026-12-14. The Chrome Web Store address stays empty, so the button reads "Install from GitHub".
8. **The Umami tag carries no integrity hash.** The script changes whenever Umami is updated, and a hash would then silently stop the counting. The policy limits what that script can reach to its own origin, and these pages hold nothing secret.

## Global Constraints

- American English everywhere: pages, comments, docs, commit messages.
- The repository is public. Examples use `you@yourdomain.com`, `you@gmail.com`, `grace@example.org` and Ada Lovelace. No personal address, domain, name or `/Users/...` path goes into any file or commit.
- One new dependency, `marked`, in `devDependencies`. Nothing is added to `dependencies`, and `manifest.json` is not touched.
- A page loads nothing from outside the site except the Umami script. No inline `<script>`, no `<style>`, no `style="…"` attribute and no `on…` attribute anywhere: the policy would block them.
- Every link inside the site is root-absolute (`/guide/`, `/assets/site.css`), so the 404 page works at any depth.
- Text that did not come from this repository never reaches a page. Text from the guide documents is escaped or rendered by `renderMarkdown`.
- Test first: write the test, run it, see it fail for the stated reason, then write the code. Styles and the build scripts have no unit tests; they are proven by running the build and looking at the result, as their tasks say.
- Comments say why, never what. No commented-out code.
- Stage files by name. Never `git add -A` or `git add .`. Never `--no-verify`.
- Every commit message ends with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Run `npx prettier --write` on the files a task touched, then `npm run check` (typecheck, lint, format check, tests), before every commit.
- Nothing is pushed and nothing outside the working tree is changed until "Going live".

## Review Focus

1. **A visitor exactly at a boundary, or on the last day of December.** The state must change at the first millisecond of January and of February, and the line must read "1 day", not "1 days" or "0 days". Pinned in Task 5.
2. **A visitor without scripts.** Exactly one of the three date states must be visible in the HTML as written, and nothing on any page may depend on a script to be read. Pinned in Task 7 ("shows one state and keeps the other two in the page") and Task 3 ("has nothing inline that the policy would block").
3. **A guide document that changes under the site.** A renamed heading must not silently break the extension's link, a new link to a file the site has no page for must stop the build, and HTML typed into a document must show as text. Pinned in Task 4 and Task 9.
4. **A manifest that gains a permission.** The build must stop until the site explains it. Pinned in Task 6.
5. **A copy of the site without Umami** (a fork, or the settings emptied). No script tag, no analytics origin in the policy, and a footer and privacy page that do not claim visits are counted. Pinned in Tasks 1 and 8.

What no unit test can show, and Task 11 and "Going live" must: how the pages look at a phone width and in the dark theme; whether GitHub Pages serves the site on the domain with a certificate; whether Umami records a visit from the real domain and none from a preview.

## File Structure

| File | Responsibility |
| --- | --- |
| `site/config.ts` | The site's settings: its address, the repository, the store address, Umami |
| `site/html.ts` | Escaping text for HTML |
| `site/policy.ts` | What a page may talk to: the Content Security Policy, the Umami tag, event names |
| `site/layout.ts` | The shell every page shares: head, header, footer, install button |
| `site/markdown.ts` | A guide document to HTML, with GitHub's heading anchors |
| `site/guide.ts` | A guide page: the rendered document and its "On this page" list |
| `site/dates.ts` | The three date states and the days line |
| `site/permissions.ts` | One sentence per permission, checked against the manifest |
| `site/home.ts` | The home page |
| `site/privacy.ts` | The privacy page |
| `site/not-found.ts` | The 404 page |
| `site/files.ts` | Every text file of the site, from its inputs |
| `site/client/date-state.ts`, `site/client/main.ts` | The script that shows the date state of the visitor's clock |
| `site/site.css` | The site's styles, on top of `src/ui/ehlo.css` |
| `site/raw.d.ts` | Lets tests import the guide documents as text |
| `site/static/share.png`, `assets/share.svg`, `scripts/share-image.mjs` | The share picture and how it is made |
| `scripts/site.mjs`, `scripts/site-serve.mjs` | Build `dist-site/`; serve it locally |
| `.github/workflows/site.yml` | Check, build and deploy |
| `src/ui/links.ts`, `README.md`, `docs/setup.md`, `docs/release.md`, the spec | The extension's links and the documents that name the site |

---

### Task 1: The page shell

**Files:**
- Create: `site/config.ts`, `site/html.ts`, `site/policy.ts`, `site/layout.ts`
- Test: `site/html.test.ts`, `site/policy.test.ts`, `site/layout.test.ts`
- Modify: `src/ui/links.ts`, `tsconfig.json`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `src/ui/links.ts`: `SITE_URL: string`
  - `site/config.ts`: `interface SiteConfig { origin: string; repoUrl: string; storeUrl: string; umamiScriptUrl: string; umamiWebsiteId: string }`, `SITE: SiteConfig`
  - `site/html.ts`: `escapeHtml(text: string): string`
  - `site/policy.ts`: `type VisitEvent = 'install pressed' | 'guide opened'`, `countsVisits(site): boolean`, `contentSecurityPolicy(site): string`, `umamiScript(site): string`, `visitEvent(site, name: VisitEvent): string` (an attribute with a leading space, or `''`)
  - `site/layout.ts`: `interface Page { path: string; title: string; description: string; body: string; script?: boolean; unlisted?: boolean }`, `INSTALL_SECTION: string`, `installButton(site): string`, `layout(page, site): string`

- [ ] **Step 1: Let the type checker see `site/`**

In `tsconfig.json` change `"include": ["src"]` to:

```json
  "include": ["src", "site"]
```

- [ ] **Step 2: Add the site's address to the extension's links**

In `src/ui/links.ts`, add above `const DOCS`:

```ts
// Change this one line if the site moves.
export const SITE_URL = 'https://ehlo.orchurate.com';
```

The guide links in that file change in Task 9, once the pages they point at exist.

- [ ] **Step 3: Write the failing tests**

`site/html.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { escapeHtml } from './html';

describe('escapeHtml', () => {
  it('makes text safe inside an element and inside an attribute', () => {
    expect(escapeHtml(`<a href="x" title='y'>R&D</a>`)).toBe(
      '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;R&amp;D&lt;/a&gt;',
    );
  });
});
```

`site/policy.test.ts`:

```ts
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
  it('allows the site itself and nothing else when visits are not counted', () => {
    expect(contentSecurityPolicy(UNCOUNTED)).toBe(
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'",
    );
  });

  it('adds the counter, and only its origin, when visits are counted', () => {
    expect(contentSecurityPolicy(COUNTED)).toBe(
      "default-src 'none'; script-src 'self' https://stats.example; style-src 'self'; img-src 'self'; connect-src https://stats.example; base-uri 'none'; form-action 'none'",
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
    expect(visitEvent(COUNTED, 'install pressed')).toBe(' data-umami-event="install pressed"');
  });

  it('is left out while visits are not counted', () => {
    expect(visitEvent(UNCOUNTED, 'install pressed')).toBe('');
  });
});
```

`site/layout.test.ts`:

```ts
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
const IN_STORE: SiteConfig = { ...COUNTED, storeUrl: 'https://chromewebstore.google.com/detail/ehlo/abc' };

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
    expect(doc.querySelectorAll('script')).toHaveLength(0);
    expect(doc.querySelectorAll('[data-umami-event]')).toHaveLength(0);
  });

  it('counts two things in the header, by name', () => {
    const named = [...render().querySelectorAll('header [data-umami-event]')].map((el) =>
      el.getAttribute('data-umami-event'),
    );
    expect(named).toEqual(['guide opened', 'install pressed']);
  });

  it('loads the page script only where a page asks for it', () => {
    const own = (doc: Document) => doc.querySelectorAll('script[src="/assets/site.js"]').length;
    expect(own(render())).toBe(0);
    expect(own(render({ script: true }))).toBe(1);
  });

  it('loads the counter last', () => {
    const scripts = [...render({ script: true }).querySelectorAll('script')].map((script) =>
      script.getAttribute('src'),
    );
    expect(scripts).toEqual(['/assets/site.js', 'https://stats.example/script.js']);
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
```

- [ ] **Step 4: Run the tests to see them fail**

Run: `npx vitest run site/`
Expected: three failed files, each with `Failed to resolve import` for `./html`, `./config` or `./layout`.

- [ ] **Step 5: Write the code**

`site/config.ts`:

```ts
import { SITE_URL } from '../src/ui/links';

export interface SiteConfig {
  origin: string;
  repoUrl: string;
  storeUrl: string;
  umamiScriptUrl: string;
  umamiWebsiteId: string;
}

export const SITE: SiteConfig = {
  origin: SITE_URL,
  repoUrl: 'https://github.com/momentmaker/ehlo',
  // Empty until ehlo is in the Chrome Web Store. While it is, the install button leads to the guide.
  storeUrl: '',
  // Empty either of these two and the site is built without counting visits.
  umamiScriptUrl: 'https://analytics.jivx.com/script.js',
  umamiWebsiteId: '7b654a46-1a68-49a6-ac53-ed541a710f2e',
};
```

`site/html.ts`:

```ts
const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ENTITIES[character] ?? character);
}
```

`site/policy.ts`:

```ts
import type { SiteConfig } from './config';
import { escapeHtml } from './html';

export type VisitEvent = 'install pressed' | 'guide opened';

export function countsVisits(site: SiteConfig): boolean {
  return site.umamiScriptUrl !== '' && site.umamiWebsiteId !== '';
}

export function contentSecurityPolicy(site: SiteConfig): string {
  const counter = countsVisits(site) ? new URL(site.umamiScriptUrl).origin : null;
  return [
    "default-src 'none'",
    counter === null ? "script-src 'self'" : `script-src 'self' ${counter}`,
    "style-src 'self'",
    "img-src 'self'",
    ...(counter === null ? [] : [`connect-src ${counter}`]),
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

export function umamiScript(site: SiteConfig): string {
  if (!countsVisits(site)) return '';
  const src = escapeHtml(site.umamiScriptUrl);
  const id = escapeHtml(site.umamiWebsiteId);
  // Limited to the real domain, so a preview or a local copy counts nothing.
  const domain = escapeHtml(new URL(site.origin).hostname);
  return `<script defer src="${src}" data-website-id="${id}" data-domains="${domain}" data-do-not-track="true"></script>`;
}

export function visitEvent(site: SiteConfig, name: VisitEvent): string {
  return countsVisits(site) ? ` data-umami-event="${name}"` : '';
}
```

`site/layout.ts`:

```ts
import type { SiteConfig } from './config';
import { escapeHtml } from './html';
import { contentSecurityPolicy, countsVisits, umamiScript, visitEvent } from './policy';

export interface Page {
  path: string;
  title: string;
  description: string;
  /** HTML made by the site's own templates. Nothing a visitor typed ever reaches it. */
  body: string;
  script?: boolean;
  unlisted?: boolean;
}

export const INSTALL_SECTION = '/guide/#3-install-ehlo';

const MARK =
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
<link rel="stylesheet" href="/assets/ehlo.css">
<link rel="stylesheet" href="/assets/site.css">
</head>
<body>
<a class="skip" href="#main">Skip to the content</a>
${header(page, site)}
<main id="main">
${page.body}
</main>
${footer(site)}
${page.script ? '<script defer src="/assets/site.js"></script>' : ''}
${umamiScript(site)}
</body>
</html>
`;
}
```

- [ ] **Step 6: Run the tests to see them pass**

Run: `npx vitest run site/`
Expected: 3 files passed, 24 tests passed.

- [ ] **Step 7: Format, check, commit**

```bash
npx prettier --write site tsconfig.json src/ui/links.ts
npm run check
git add tsconfig.json src/ui/links.ts site/config.ts site/html.ts site/html.test.ts site/policy.ts site/policy.test.ts site/layout.ts site/layout.test.ts
git commit -m "Give every page of the site one shell and one policy" -m "The head, header, footer and install button are the same on every page, and the policy that limits what a page may load is written in one place so that the pages cannot disagree about it." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

Expected: `npm run check` passes.

---

### Task 2: The share picture

**Files:**
- Create: `assets/share.svg`, `scripts/share-image.mjs`, `site/static/share.png` (written by the script)
- Modify: `package.json`

**Interfaces:**
- Consumes: nothing.
- Produces: `site/static/share.png`, 1200 by 630 pixels, which Task 3's build copies to `dist-site/share.png`.

No unit test: the file is a picture, made once by hand on a Mac and committed, like the icons.

- [ ] **Step 1: Draw the picture**

`assets/share.svg`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#fbfaf7"/>
  <g transform="translate(96 88) scale(0.75)">
    <rect width="128" height="128" rx="28" fill="#1c1b19"/>
    <path d="M30 64H90A30 30 0 1 0 81.2 85.2" fill="none" stroke="#fbfaf7" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="103" cy="93" r="10" fill="#ff5a36"/>
  </g>
  <text x="216" y="160" font-family="ui-monospace, 'SF Mono', Menlo, monospace" font-size="72" font-weight="600" letter-spacing="-3" fill="#1c1b19">ehlo</text>
  <text font-family="-apple-system, 'Helvetica Neue', Arial, sans-serif" font-size="76" font-weight="700" letter-spacing="-2.5" fill="#1c1b19">
    <tspan x="96" y="336">Keep your own address</tspan>
    <tspan x="96" y="424">in Gmail's From.</tspan>
  </text>
  <text x="96" y="522" font-family="-apple-system, 'Helvetica Neue', Arial, sans-serif" font-size="32" fill="#6f6a60">Sends through your own Resend account. Open source.</text>
  <circle cx="1088" cy="524" r="16" fill="#ff5a36"/>
</svg>
```

- [ ] **Step 2: Write the script that turns it into a PNG**

`scripts/share-image.mjs`:

```js
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

// Run by hand on a Mac when assets/share.svg changes. The PNG it writes is committed, so
// building the site needs no Chrome.
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = 'site/static/share.png';

const work = await mkdtemp(join(tmpdir(), 'ehlo-share-'));
await mkdir('site/static', { recursive: true });

execFileSync(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--user-data-dir=${join(work, 'profile')}`,
    '--window-size=1200,630',
    `--screenshot=${resolve(OUT)}`,
    pathToFileURL(resolve('assets/share.svg')).href,
  ],
  { stdio: 'ignore' },
);
await rm(work, { recursive: true, force: true });
```

In `package.json`, add to `"scripts"` after `"icons"`:

```json
    "share-image": "node scripts/share-image.mjs",
```

- [ ] **Step 3: Make the picture and look at it**

Run: `npm run share-image && sips -g pixelWidth -g pixelHeight site/static/share.png`
Expected: `pixelWidth: 1200` and `pixelHeight: 630`.

Open `site/static/share.png` with the Read tool. Expected: the logo and the word `ehlo` at the top left, the two-line sentence, the gray line under it, an orange dot at the lower right, nothing cut off. If the text runs past the right edge, lower the `font-size` of the sentence in `assets/share.svg` and run the script again.

- [ ] **Step 4: Format, check, commit**

```bash
npx prettier --write scripts/share-image.mjs package.json
npm run check
git add assets/share.svg scripts/share-image.mjs site/static/share.png package.json
git commit -m "Draw the picture shown when the site is shared" -m "Link previews need a PNG. It is made from an SVG by hand and committed, the way the icons are, so the build needs no browser." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 3: The build

**Files:**
- Create: `site/not-found.ts`, `site/files.ts`, `site/site.css`, `scripts/site.mjs`, `scripts/site-serve.mjs`
- Test: `site/files.test.ts`
- Modify: `package.json`, `.gitignore`, `.prettierignore`, `eslint.config.js`

**Interfaces:**
- Consumes: `layout`, `Page` (Task 1); `SITE`, `SiteConfig` (Task 1); `site/static/share.png` (Task 2).
- Produces:
  - `site/not-found.ts`: `notFoundPage(): Page`
  - `site/files.ts`: `interface SiteInput { site: SiteConfig }` (Tasks 4 and 7 add fields), `interface SiteFile { path: string; content: string }`, `STATIC_PATHS: string[]`, `sitePages(input): Page[]`, `siteFiles(input): SiteFile[]`, and `SITE` re-exported for the build script
  - `npm run site` writes `dist-site/`; `npm run site:serve` builds and serves it at `http://localhost:4173/`

- [ ] **Step 1: Write the failing test**

`site/files.test.ts`:

```ts
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { SITE } from './config';
import { siteFiles, STATIC_PATHS, type SiteInput } from './files';
import { contentSecurityPolicy } from './policy';

const INPUT: SiteInput = { site: SITE };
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
      '404.html',
      'CNAME',
      'robots.txt',
      'sitemap.xml',
    ]);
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
});

describe.each(pages)('$path', ({ content }) => {
  const doc = parse(content);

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
      expect(address === SITE.umamiScriptUrl || STATIC_PATHS.includes(address), address).toBe(
        true,
      );
  });

  it('has nothing inline that the policy would block', () => {
    expect(doc.querySelectorAll('style, [style], script:not([src])')).toHaveLength(0);
    const handlers = [...doc.querySelectorAll('*')].flatMap((element) =>
      element.getAttributeNames().filter((name) => name.startsWith('on')),
    );
    expect(handlers).toEqual([]);
  });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run site/files.test.ts`
Expected: FAIL with `Failed to resolve import "./files"`.

- [ ] **Step 3: Write the 404 page and the list of files**

`site/not-found.ts`:

```ts
import type { Page } from './layout';

export function notFoundPage(): Page {
  return {
    path: '/404.html',
    title: 'Nothing here · ehlo',
    description: 'This page does not exist.',
    unlisted: true,
    body: `<section class="band narrow">
<p class="eyebrow">550 no such page</p>
<h1>Nothing here.</h1>
<p class="lead">The page you asked for does not exist, or has moved.</p>
<p class="actions"><a class="btn primary" href="/">Go to the start</a> <a class="btn" href="/guide/">Open the guide</a></p>
</section>`,
  };
}
```

`site/files.ts`:

```ts
import type { SiteConfig } from './config';
import { escapeHtml } from './html';
import { layout, type Page } from './layout';
import { notFoundPage } from './not-found';

export { SITE } from './config';

export interface SiteInput {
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
  '/favicon.svg',
  '/icon-32.png',
  '/share.png',
];

export function sitePages(): Page[] {
  return [notFoundPage()];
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
  const pages = sitePages();
  return [
    ...pages.map((page) => ({ path: filePath(page.path), content: layout(page, input.site) })),
    { path: 'CNAME', content: `${new URL(input.site.origin).hostname}\n` },
    {
      path: 'robots.txt',
      content: `User-agent: *\nAllow: /\nSitemap: ${input.site.origin}/sitemap.xml\n`,
    },
    { path: 'sitemap.xml', content: sitemap(pages, input.site) },
  ];
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run site/files.test.ts`
Expected: PASS, 8 tests.

- [ ] **Step 5: Write the build script**

`scripts/site.mjs`:

```js
import { build } from 'esbuild';
import { access, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const OUT = 'dist-site';
const PAGES_BUNDLE = 'node_modules/.cache/ehlo-site/files.mjs';

await rm(OUT, { recursive: true, force: true });
await mkdir(`${OUT}/assets`, { recursive: true });

// The pages are written in TypeScript that shares code with the extension, so that code is
// bundled for Node first and then asked for the files.
await build({
  entryPoints: ['site/files.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: PAGES_BUNDLE,
  logLevel: 'warning',
});
const { siteFiles, SITE, STATIC_PATHS } = await import(pathToFileURL(PAGES_BUNDLE).href);

const files = siteFiles({
  setup: await readFile('docs/setup.md', 'utf8'),
  cloudflare: await readFile('docs/dns-cloudflare.md', 'utf8'),
  manifest: JSON.parse(await readFile('manifest.json', 'utf8')),
  now: Date.now(),
  site: SITE,
});
for (const file of files) {
  const target = join(OUT, file.path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, file.content);
}

await cp('src/ui/ehlo.css', `${OUT}/assets/ehlo.css`);
await cp('site/site.css', `${OUT}/assets/site.css`);
await cp('assets/icon.svg', `${OUT}/favicon.svg`);
await cp('icons/icon-32.png', `${OUT}/icon-32.png`);
await cp('site/static/share.png', `${OUT}/share.png`);

for (const path of STATIC_PATHS) {
  await access(join(OUT, path)).catch(() => {
    throw new Error(`The pages load ${path}, and the build did not make it.`);
  });
}
process.stdout.write(`${files.length} files written to ${OUT}/\n`);
```

The script already hands over the guide documents, the manifest and the time. `siteFiles` ignores them until Tasks 4 and 7 use them.

- [ ] **Step 6: Write the local server**

`scripts/site-serve.mjs`:

```js
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import process from 'node:process';
import { URL } from 'node:url';

// A look at dist-site/ the way GitHub Pages serves it: a folder answers with its index.html,
// and anything missing answers with 404.html.
const ROOT = 'dist-site';
const PORT = Number(process.env.PORT ?? 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
};

// Anything that cannot be read is a 404: a missing file, a folder, a path outside the site.
function read(file) {
  if (!file.startsWith(`${ROOT}/`)) return null;
  return readFile(file).catch(() => null);
}

createServer(async (request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  const path = decodeURIComponent(pathname);
  const file = join(ROOT, path.endsWith('/') ? `${path}index.html` : path);
  const found = await read(file);
  const body = found ?? (await readFile(join(ROOT, '404.html')));
  const type = found === null ? TYPES['.html'] : (TYPES[extname(file)] ?? 'application/octet-stream');
  response.writeHead(found === null ? 404 : 200, { 'Content-Type': type });
  response.end(body);
}).listen(PORT, '127.0.0.1', () => {
  process.stdout.write(`http://localhost:${PORT}/\n`);
});
```

- [ ] **Step 7: Wire the scripts in and keep the output out of the repository**

In `package.json`, add to `"scripts"` after `"share-image"`:

```json
    "site": "node scripts/site.mjs",
    "site:serve": "npm run site && node scripts/site-serve.mjs",
```

Add the line `dist-site/` to `.gitignore` after `dist/`, and to `.prettierignore` after `dist/`.

In `eslint.config.js`, change the ignores line to:

```js
  { ignores: ['dist/**', 'dist-site/**', 'spike/**', 'node_modules/**'] },
```

- [ ] **Step 8: Write the styles every page shares**

`site/site.css`:

```css
/* The site's own styles. Colors, the wordmark, buttons and chips come from ehlo.css, which the
   extension's pages use too. */
:root {
  --dot: #ff5a36;
  --page: 1080px;
  --gap: clamp(20px, 5vw, 40px);
  --mono: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
}

html {
  -webkit-text-size-adjust: 100%;
}

body {
  font-size: 17px;
  line-height: 1.6;
}

a {
  color: inherit;
  text-decoration-color: var(--muted);
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;
}

a:hover {
  text-decoration-color: currentColor;
}

a:focus-visible {
  border-radius: 3px;
  outline: 2px solid var(--ink);
  outline-offset: 3px;
}

h1,
h2,
h3 {
  margin: 0;
  line-height: 1.12;
  letter-spacing: -0.02em;
  text-wrap: balance;
}

h1 {
  font-size: clamp(36px, 6vw, 60px);
}

h2 {
  font-size: clamp(26px, 3.6vw, 38px);
}

h3 {
  font-size: 18px;
  line-height: 1.3;
  letter-spacing: -0.01em;
}

p {
  margin: 0;
}

code {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--plain-bg);
  font: 0.88em var(--mono);
}

:target {
  scroll-margin-top: 24px;
}

.skip {
  position: absolute;
  top: -80px;
  left: 12px;
  z-index: 2;
  padding: 8px 12px;
  border-radius: 7px;
  background: var(--ink);
  color: var(--on-ink);
}

.skip:focus {
  top: 12px;
}

.btn {
  padding: 12px 17px;
  border-radius: 9px;
  font-size: 15px;
}

.site-header {
  display: flex;
  align-items: center;
  gap: 20px;
  max-width: var(--page);
  margin: 0 auto;
  padding: 18px var(--gap);
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  text-decoration: none;
}

.brand .wordmark {
  font-size: 21px;
}

.site-nav {
  display: flex;
  flex: 1;
  justify-content: flex-end;
  gap: 22px;
  font-size: 15px;
}

.site-nav a {
  color: var(--quiet);
  text-decoration: none;
  white-space: nowrap;
}

.site-nav a:hover,
.site-nav a[aria-current] {
  color: var(--ink);
}

.site-header .install {
  padding: 9px 13px;
  font-size: 14px;
}

@media (max-width: 780px) {
  .nav-wide {
    display: none;
  }
}

@media (max-width: 520px) {
  .nav-mid {
    display: none;
  }

  .site-header {
    gap: 12px;
  }
}

.band {
  max-width: var(--page);
  margin: 0 auto;
  padding: clamp(44px, 8vw, 88px) var(--gap);
}

.band + .band {
  border-top: 1px solid var(--line);
}

.band.narrow {
  max-width: 760px;
}

.band p + p {
  margin-top: 14px;
}

.eyebrow {
  margin-bottom: 14px;
  color: var(--muted);
  font: 600 13px/1 var(--mono);
}

.lead {
  max-width: 34em;
  margin-top: 18px;
  color: var(--quiet);
  font-size: clamp(18px, 2vw, 20px);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 26px;
}

.site-footer {
  max-width: var(--page);
  margin: 0 auto;
  padding: 32px var(--gap) 56px;
  border-top: 1px solid var(--line);
  font-size: 14px;
}

.site-footer nav {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 22px;
  margin-bottom: 12px;
}

.site-footer a {
  color: var(--quiet);
}
```

- [ ] **Step 9: Build and look**

Run: `npm run site && find dist-site -type f | sort`
Expected: `4 files written to dist-site/`, then:

```
dist-site/404.html
dist-site/CNAME
dist-site/assets/ehlo.css
dist-site/assets/site.css
dist-site/favicon.svg
dist-site/icon-32.png
dist-site/robots.txt
dist-site/share.png
dist-site/sitemap.xml
```

Start `node scripts/site-serve.mjs` in the background. Run: `curl -s -o /dev/null -w "%{http_code} %{content_type}\n" http://localhost:4173/nothing/here/`
Expected: `404 text/html; charset=utf-8`.

Open `http://localhost:4173/nothing/here/` with the chrome-devtools tools (`new_page`, then `take_screenshot`), once as it is and once after `emulate` with a 390 by 844 viewport. Expected in both: the header with the logo, "Guide" and the install button on one line and nothing running off the right edge; "550 no such page", the heading, two buttons; the footer with its line about Umami. Fix what is off in `site/site.css` and build again. Leave the server running for the next tasks, or stop it and start it when a task says to look.

- [ ] **Step 10: Format, check, commit**

```bash
npx prettier --write site scripts/site.mjs scripts/site-serve.mjs package.json eslint.config.js
npm run check
git add site/not-found.ts site/files.ts site/files.test.ts site/site.css scripts/site.mjs scripts/site-serve.mjs package.json .gitignore .prettierignore eslint.config.js
git commit -m "Build the site from pure functions, starting with its 404 page" -m "The pages are made by functions from text to text, so the whole built site can be checked in unit tests. One script does the reading and writing, and stops if the pages load a file it did not put in place." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 4: The guide pages

**Files:**
- Create: `site/markdown.ts`, `site/guide.ts`, `site/raw.d.ts`
- Test: `site/markdown.test.ts`, `site/guide.test.ts`
- Modify: `site/files.ts`, `site/files.test.ts`, `site/site.css`, `docs/setup.md`, `package.json`, `package-lock.json`

**Interfaces:**
- Consumes: `escapeHtml` (Task 1), `Page` (Task 1), `SiteInput`, `sitePages`, `siteFiles` (Task 3).
- Produces:
  - `site/markdown.ts`: `slug(heading: string): string`, `interface Section { id: string; text: string }`, `interface Rendered { title: string; sections: Section[]; html: string }`, `renderMarkdown(source: string, pages: Record<string, string>): Rendered`
  - `site/guide.ts`: `GUIDE_PAGES: Record<string, string>`, `guidePage(path: string, source: string, description: string): Page`
  - `site/files.ts`: `SiteInput` gains `setup: string` and `cloudflare: string`; `sitePages(input: SiteInput)`
  - Pages `/guide/` and `/guide/cloudflare/`, with GitHub's heading anchors as element IDs

- [ ] **Step 1: Add the one new dependency**

Run: `npm install --save-dev marked`
Expected: `package.json` gains `"marked": "^18.…"` under `devDependencies`, and nothing changes under `dependencies`.

- [ ] **Step 2: Write the failing tests for the renderer**

`site/markdown.test.ts`:

```ts
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderMarkdown, slug } from './markdown';

const PAGES = { 'setup.md': '/guide/', 'dns-cloudflare.md': '/guide/cloudflare/' };

function render(source: string): Document {
  return new DOMParser().parseFromString(renderMarkdown(source, PAGES).html, 'text/html');
}

function hrefs(doc: Document): (string | null)[] {
  return [...doc.querySelectorAll('a')].map((a) => a.getAttribute('href'));
}

describe('slug', () => {
  it.each([
    ['1. Verify your domain in Resend', '1-verify-your-domain-in-resend'],
    ['3. Install ehlo', '3-install-ehlo'],
    ['The quick way: let Resend add them', 'the-quick-way-let-resend-add-them'],
    ['Receiving and sending, side by side', 'receiving-and-sending-side-by-side'],
    ['Über `code` & more', 'über-code--more'],
  ])('gives "%s" the anchor GitHub gives it', (heading, anchor) => {
    expect(slug(heading)).toBe(anchor);
  });
});

describe('renderMarkdown', () => {
  it('gives every heading its anchor', () => {
    const doc = render('# Title\n\n## 2. Create a key\n\n### Updating');
    expect([...doc.querySelectorAll('h1, h2, h3')].map((heading) => heading.id)).toEqual([
      'title',
      '2-create-a-key',
      'updating',
    ]);
  });

  it('keeps two headings with the same words apart', () => {
    const doc = render('## Notes\n\n## Notes\n\n## Notes');
    expect([...doc.querySelectorAll('h2')].map((heading) => heading.id)).toEqual([
      'notes',
      'notes-1',
      'notes-2',
    ]);
  });

  it('reports the title and the sections', () => {
    const rendered = renderMarkdown('# Title\n\n## One\n\n### Deeper\n\n## Two', PAGES);
    expect(rendered.title).toBe('Title');
    expect(rendered.sections).toEqual([
      { id: 'one', text: 'One' },
      { id: 'two', text: 'Two' },
    ]);
  });

  it('points links between the documents at the pages of the site', () => {
    const doc = render('[a](dns-cloudflare.md) and [b](setup.md#5-use-it)');
    expect(hrefs(doc)).toEqual(['/guide/cloudflare/', '/guide/#5-use-it']);
  });

  it('leaves alone a link to another site, to mail, or to a place on the same page', () => {
    const doc = render(
      '[a](https://resend.com/domains) <https://resend.com/docs?a=1&b=2> [c](mailto:a@example.org) [d](#notes)',
    );
    expect(hrefs(doc)).toEqual([
      'https://resend.com/domains',
      'https://resend.com/docs?a=1&b=2',
      'mailto:a@example.org',
      '#notes',
    ]);
  });

  it('stops at a link to a file the site has no page for', () => {
    expect(() => render('[checks](manual-test.md)')).toThrow('manual-test.md');
  });

  it('stops at a link that would run a script', () => {
    expect(() => render('[x](javascript:alert(1))')).toThrow('javascript:alert(1)');
  });

  it('shows HTML typed into a document as text', () => {
    const doc = render('<script>alert(1)</script>\n\nA <img src=x onerror=alert(1)> here.');
    expect(doc.querySelector('script, img')).toBeNull();
    expect(doc.body.textContent).toContain('<script>alert(1)</script>');
    expect(doc.body.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('stops at a picture, which the policy would not load', () => {
    expect(() => render('![a diagram](https://example.org/a.png)')).toThrow('picture');
  });

  it('lets a wide table scroll by itself', () => {
    const doc = render('| a | b |\n| --- | --- |\n| 1 | 2 |');
    expect(doc.querySelectorAll('.table-wrap > table')).toHaveLength(1);
  });

  it('keeps code as code', () => {
    const doc = render('Type `<table>` or `npm ci`.');
    expect([...doc.querySelectorAll('code')].map((code) => code.textContent)).toEqual([
      '<table>',
      'npm ci',
    ]);
    expect(doc.querySelector('.table-wrap')).toBeNull();
  });
});
```

- [ ] **Step 3: Run them to see them fail**

Run: `npx vitest run site/markdown.test.ts`
Expected: FAIL with `Failed to resolve import "./markdown"`.

- [ ] **Step 4: Write the renderer**

`site/markdown.ts`:

```ts
import { Marked, type RendererObject } from 'marked';
import { escapeHtml } from './html';

export interface Section {
  id: string;
  text: string;
}

export interface Rendered {
  title: string;
  sections: Section[];
  html: string;
}

// GitHub's rule for heading anchors. The extension links to them, so the site keeps them.
export function slug(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

function resolveLink(href: string, pages: Record<string, string>): string {
  if (/^(https?:|mailto:)/i.test(href) || href.startsWith('#')) return href;
  const [file = '', fragment] = href.split('#');
  const path = pages[file];
  if (path === undefined)
    throw new Error(`A guide document links to "${href}", and the site has no page for it.`);
  return fragment === undefined ? path : `${path}#${fragment}`;
}

export function renderMarkdown(source: string, pages: Record<string, string>): Rendered {
  let title = '';
  const sections: Section[] = [];
  const seen = new Map<string, number>();

  const renderer: RendererObject = {
    heading({ tokens, depth, text }) {
      const base = slug(text);
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      const id = count === 0 ? base : `${base}-${count}`;
      if (depth === 1 && title === '') title = text;
      if (depth === 2) sections.push({ id, text });
      return `<h${depth} id="${escapeHtml(id)}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
    },
    html({ text }) {
      return escapeHtml(text);
    },
    link({ href, tokens }) {
      const target = escapeHtml(resolveLink(href, pages));
      return `<a href="${target}">${this.parser.parseInline(tokens)}</a>`;
    },
    image({ href }) {
      throw new Error(`A guide document holds a picture (${href}), and the site shows none.`);
    },
  };

  // Raw HTML is escaped above, so every <table> in the output is one the renderer made.
  const html = new Marked({ renderer })
    .parse(source, { async: false })
    .replaceAll('<table>', '<div class="table-wrap"><table>')
    .replaceAll('</table>', '</table></div>');
  return { title, sections, html };
}
```

- [ ] **Step 5: Run them to see them pass**

Run: `npx vitest run site/markdown.test.ts`
Expected: PASS, 16 tests. If the type checker or a test disagrees with how `marked` 18 names something, read `node_modules/marked/lib/marked.d.ts`, fix the renderer, and record a ruling.

- [ ] **Step 6: Write the failing test for a guide page**

`site/guide.test.ts`:

```ts
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { guidePage } from './guide';

const SOURCE = '# Setting up\n\nHello.\n\n## 1. First\n\nText.\n\n## Second part\n\nMore.';
const page = guidePage('/guide/', SOURCE, 'About the guide.');
const doc = new DOMParser().parseFromString(page.body, 'text/html');

describe('guidePage', () => {
  it('takes its title from the document', () => {
    expect(page.title).toBe('Setting up · ehlo');
    expect(page.path).toBe('/guide/');
    expect(page.description).toBe('About the guide.');
  });

  it('lists the sections of the page', () => {
    const list = doc.querySelector('nav[aria-label="On this page"]');
    expect(
      [...(list?.querySelectorAll('a') ?? [])].map((a) => [a.textContent, a.getAttribute('href')]),
    ).toEqual([
      ['1. First', '#1-first'],
      ['Second part', '#second-part'],
    ]);
  });

  it('shows the document', () => {
    expect(doc.querySelector('article h1')?.textContent).toBe('Setting up');
    expect(doc.querySelector('article h2#second-part')?.textContent).toBe('Second part');
  });

  it('stops at a document without a title', () => {
    expect(() => guidePage('/guide/', 'No heading here.', '')).toThrow('/guide/');
  });
});
```

Run: `npx vitest run site/guide.test.ts`
Expected: FAIL with `Failed to resolve import "./guide"`.

- [ ] **Step 7: Write the guide page**

`site/guide.ts`:

```ts
import { escapeHtml } from './html';
import type { Page } from './layout';
import { renderMarkdown } from './markdown';

// The files in docs/ that the site shows, and where.
export const GUIDE_PAGES: Record<string, string> = {
  'setup.md': '/guide/',
  'dns-cloudflare.md': '/guide/cloudflare/',
};

export function guidePage(path: string, source: string, description: string): Page {
  const { title, sections, html } = renderMarkdown(source, GUIDE_PAGES);
  if (title === '') throw new Error(`The document for ${path} has no "# Title" line.`);
  const contents = sections
    .map(({ id, text }) => `<li><a href="#${escapeHtml(id)}">${escapeHtml(text)}</a></li>`)
    .join('\n');
  return {
    path,
    title: `${title} · ehlo`,
    description,
    body: `<div class="doc">
<nav class="toc" aria-label="On this page">
<p class="heading">On this page</p>
<ol>
${contents}
</ol>
</nav>
<article class="prose">
${html}
</article>
</div>`,
  };
}
```

Run: `npx vitest run site/guide.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 8: Link the guide to the release and to the README**

In `docs/setup.md`, under "## 3. Install ehlo", replace the first list item

```
1. Download `ehlo-<version>.zip` from the releases page and unzip it, or build it yourself
   (see the README).
```

with

```
1. Download `ehlo-<version>.zip` from the
   [releases page](https://github.com/momentmaker/ehlo/releases) and unzip it, or build it
   yourself (see the [README](https://github.com/momentmaker/ehlo#development)).
```

- [ ] **Step 9: Put the guide pages into the site, test first**

`site/raw.d.ts`:

```ts
// Vitest can import a file as text with "?raw". This tells the type checker so.
declare module '*?raw' {
  const text: string;
  export default text;
}
```

In `site/files.test.ts`, add these imports and replace the `INPUT` line:

```ts
import cloudflare from '../docs/dns-cloudflare.md?raw';
import setup from '../docs/setup.md?raw';

const INPUT: SiteInput = { setup, cloudflare, site: SITE };
```

Replace the test "makes every file of the site" and add two tests after "leaves the 404 page out of the list of pages":

```ts
  it('makes every file of the site', () => {
    expect(files.map((file) => file.path)).toEqual([
      'guide/index.html',
      'guide/cloudflare/index.html',
      '404.html',
      'CNAME',
      'robots.txt',
      'sitemap.xml',
    ]);
  });
```

```ts
  it('lists the guide pages for search engines', () => {
    expect(fileContent('sitemap.xml')).toContain('<loc>https://ehlo.orchurate.com/guide/</loc>');
    expect(fileContent('sitemap.xml')).toContain(
      '<loc>https://ehlo.orchurate.com/guide/cloudflare/</loc>',
    );
  });

  it('keeps the anchors that the extension and the install button lead to', () => {
    const guide = parse(fileContent('guide/index.html') ?? '');
    expect(guide.getElementById('1-verify-your-domain-in-resend')).not.toBeNull();
    expect(guide.getElementById('3-install-ehlo')).not.toBeNull();
  });
```

Run: `npx vitest run site/files.test.ts`
Expected: FAIL: the type checker aside, "makes every file of the site" reports the two guide paths missing.

In `site/files.ts`, add the import, extend `SiteInput`, and give `sitePages` its input:

```ts
import { guidePage } from './guide';
```

```ts
export interface SiteInput {
  setup: string;
  cloudflare: string;
  site: SiteConfig;
}
```

```ts
export function sitePages(input: SiteInput): Page[] {
  return [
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
    notFoundPage(),
  ];
}
```

and in `siteFiles` change `sitePages()` to `sitePages(input)`.

Run: `npx vitest run site/`
Expected: PASS. `site/files.test.ts` now has 6 tests of its own and 4 for each of 3 pages.

- [ ] **Step 10: Style the guide**

Append to `site/site.css`:

```css
.doc {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 48px;
  max-width: var(--page);
  margin: 0 auto;
  padding: 40px var(--gap) 88px;
}

.toc {
  position: sticky;
  top: 24px;
  align-self: start;
  font-size: 14px;
}

.toc ol {
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.toc li + li {
  margin-top: 7px;
}

.toc a {
  color: var(--quiet);
  text-decoration: none;
}

.toc a:hover {
  color: var(--ink);
}

@media (max-width: 860px) {
  .doc {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }

  .toc {
    position: static;
    padding: 14px 16px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--card);
  }
}

.prose {
  max-width: 720px;
}

.prose h1 {
  margin-bottom: 20px;
  font-size: clamp(32px, 5vw, 46px);
}

.prose h2 {
  margin: 56px 0 14px;
  padding-top: 28px;
  border-top: 1px solid var(--line);
  font-size: 27px;
}

.prose h3 {
  margin: 32px 0 10px;
  font-size: 19px;
}

.prose p,
.prose ul,
.prose ol,
.prose .table-wrap {
  margin: 0 0 16px;
}

.prose ul,
.prose ol {
  padding-left: 22px;
}

.prose li + li {
  margin-top: 6px;
}

.prose li > ul,
.prose li > ol {
  margin: 6px 0 0;
}

.prose strong {
  font-weight: 650;
}

.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
}

.prose table {
  width: 100%;
  border-collapse: collapse;
  font-size: 15px;
}

.prose th,
.prose td {
  padding: 10px 14px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  vertical-align: top;
}

.prose tr:last-child td {
  border-bottom: 0;
}

.prose th {
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
}

.prose pre {
  overflow-x: auto;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--plain-bg);
}

.prose pre code {
  padding: 0;
  background: none;
}
```

- [ ] **Step 11: Build and look**

Run: `npm run site`
Expected: `6 files written to dist-site/`.

With the local server running, look at `http://localhost:4173/guide/` and `http://localhost:4173/guide/cloudflare/` with the chrome-devtools tools: at a desktop width and at 390 by 844, each in the light and the dark color scheme (`emulate`). Expected: the "On this page" list beside the text on a wide screen and above it on a phone; tables inside rounded boxes that scroll sideways on a phone instead of widening the page; the link to the Cloudflare page in step 1 opens `/guide/cloudflare/`, and the link at the top of that page opens `/guide/`. Fix what is off in `site/site.css`.

- [ ] **Step 12: Format, check, commit**

```bash
npx prettier --write site docs/setup.md package.json
npm run check
git add package.json package-lock.json docs/setup.md site/markdown.ts site/markdown.test.ts site/guide.ts site/guide.test.ts site/raw.d.ts site/files.ts site/files.test.ts site/site.css
git commit -m "Show the guide on the site, from the same two documents" -m "The markdown files in docs/ stay the one source. Headings keep the anchors GitHub gives them, because the extension links to them, and anything in a document that the site cannot show safely stops the build instead of reaching a page." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 5: The three date states

**Files:**
- Create: `site/dates.ts`, `site/client/date-state.ts`, `site/client/main.ts`
- Test: `site/dates.test.ts`, `site/client/date-state.test.ts`
- Modify: `scripts/site.mjs`, `site/files.ts`

**Interfaces:**
- Consumes: `SEND_AS_CUTOFF` from `src/send/from-entries.ts` (`Date.UTC(2027, 1, 1)`).
- Produces:
  - `site/dates.ts`: `type DateState = 'before' | 'during' | 'after'`, `DATE_STATES: DateState[]`, `JANUARY_START: number`, `dateState(now: number): DateState`, `daysLine(now: number): string`
  - `site/client/date-state.ts`: `showDateState(doc: Document, now: number): void`. It shows the elements whose `data-when` attribute names the current state, hides the others, and before January writes the days line into every element with a `data-days` attribute.
  - `dist-site/assets/site.js`, listed in `STATIC_PATHS`

- [ ] **Step 1: Write the failing tests**

`site/dates.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { SEND_AS_CUTOFF } from '../src/send/from-entries';
import { dateState, daysLine, JANUARY_START } from './dates';

describe('dateState', () => {
  it.each([
    ['the middle of December 2026', Date.UTC(2026, 11, 14), 'before'],
    ['the last moment of 2026', JANUARY_START - 1, 'before'],
    ['the first moment of January 2027', JANUARY_START, 'during'],
    ['the last moment of January 2027', SEND_AS_CUTOFF - 1, 'during'],
    ['the first moment of February 2027', SEND_AS_CUTOFF, 'after'],
    ['a year later', Date.UTC(2028, 1, 1), 'after'],
  ])('%s', (_moment, now, state) => {
    expect(dateState(now)).toBe(state);
  });

  it('begins January 2027 at the start of its first day', () => {
    expect(JANUARY_START).toBe(Date.UTC(2027, 0, 1));
  });
});

describe('daysLine', () => {
  it('counts the days still to come', () => {
    expect(daysLine(Date.UTC(2026, 11, 14))).toBe('18 days until January 2027');
  });

  it('counts a day that has begun as a whole day', () => {
    expect(daysLine(Date.UTC(2026, 11, 14, 15, 30))).toBe('18 days until January 2027');
  });

  it('says "1 day" throughout the last day of December', () => {
    expect(daysLine(Date.UTC(2026, 11, 31))).toBe('1 day until January 2027');
    expect(daysLine(JANUARY_START - 1)).toBe('1 day until January 2027');
  });
});
```

`site/client/date-state.test.ts`:

```ts
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { SEND_AS_CUTOFF } from '../../src/send/from-entries';
import { JANUARY_START } from '../dates';
import { showDateState } from './date-state';

function page(): Document {
  document.body.innerHTML = `
    <h1>
      <span data-when="before">dropping</span>
      <span data-when="during" hidden>dropping this month</span>
      <span data-when="after" hidden>dropped</span>
    </h1>
    <p>
      <span data-when="before"><span data-days>Starting in January 2027</span></span>
      <span data-when="during" hidden>Happening this month</span>
      <span data-when="after" hidden>Gone since January 2027.</span>
    </p>`;
  return document;
}

function shown(doc: Document): (string | undefined)[] {
  return [...doc.querySelectorAll<HTMLElement>('[data-when]')]
    .filter((element) => !element.hidden)
    .map((element) => element.dataset.when);
}

describe('showDateState', () => {
  it.each([
    ['before January', Date.UTC(2026, 11, 14), 'before'],
    ['during January', JANUARY_START, 'during'],
    ['from February', SEND_AS_CUTOFF, 'after'],
  ])('shows only what belongs to the moment, %s', (_moment, now, state) => {
    const doc = page();
    showDateState(doc, now);
    expect(shown(doc)).toEqual([state, state]);
  });

  it('writes the number of days that are left', () => {
    const doc = page();
    showDateState(doc, Date.UTC(2026, 11, 14));
    expect(doc.querySelector('[data-days]')?.textContent).toBe('18 days until January 2027');
  });

  it('leaves the days line alone once January has begun', () => {
    const doc = page();
    showDateState(doc, JANUARY_START);
    expect(doc.querySelector('[data-days]')?.textContent).toBe('Starting in January 2027');
  });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run site/dates.test.ts site/client/date-state.test.ts`
Expected: FAIL, both with `Failed to resolve import`.

- [ ] **Step 3: Write the code**

`site/dates.ts`:

```ts
import { SEND_AS_CUTOFF } from '../src/send/from-entries';

export type DateState = 'before' | 'during' | 'after';

export const DATE_STATES: DateState[] = ['before', 'during', 'after'];

// Google has said "January 2027" and no day. The month begins here and ends at the moment the
// extension itself stops offering Gmail's own addresses.
export const JANUARY_START = Date.UTC(2027, 0, 1);

const DAY_MS = 86_400_000;

export function dateState(now: number): DateState {
  if (now < JANUARY_START) return 'before';
  return now < SEND_AS_CUTOFF ? 'during' : 'after';
}

export function daysLine(now: number): string {
  const days = Math.ceil((JANUARY_START - now) / DAY_MS);
  return days === 1 ? '1 day until January 2027' : `${days} days until January 2027`;
}
```

`site/client/date-state.ts`:

```ts
import { dateState, daysLine } from '../dates';

// The page is built showing the state of the day it was built. This shows the state of the
// visitor's own clock instead, which matters in the hours after a month turns.
export function showDateState(doc: Document, now: number): void {
  const state = dateState(now);
  for (const element of doc.querySelectorAll<HTMLElement>('[data-when]'))
    element.hidden = element.dataset.when !== state;
  if (state !== 'before') return;
  for (const element of doc.querySelectorAll<HTMLElement>('[data-days]'))
    element.textContent = daysLine(now);
}
```

`site/client/main.ts`:

```ts
import { showDateState } from './date-state';

showDateState(document, Date.now());
```

- [ ] **Step 4: Run them to see them pass**

Run: `npx vitest run site/dates.test.ts site/client/date-state.test.ts`
Expected: PASS, 10 and 5 tests.

- [ ] **Step 5: Bundle the script and list it**

In `scripts/site.mjs`, add after the loop that writes the files:

```js
await build({
  entryPoints: { site: 'site/client/main.ts' },
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  outdir: `${OUT}/assets`,
  logLevel: 'warning',
});
```

In `site/files.ts`, add `'/assets/site.js',` to `STATIC_PATHS` after `'/assets/site.css',`.

Run: `npm run site && wc -c dist-site/assets/site.js`
Expected: `6 files written to dist-site/` and a `site.js` of a few hundred bytes. If it is more than 2,000 bytes, the bundle has pulled in more of `src/` than the one constant: look at what `src/send/from-entries.ts` imports and record a ruling.

- [ ] **Step 6: Format, check, commit**

```bash
npx prettier --write site scripts/site.mjs
npm run check
git add site/dates.ts site/dates.test.ts site/client/date-state.ts site/client/date-state.test.ts site/client/main.ts site/files.ts scripts/site.mjs
git commit -m "Know whether it is before, during or after January 2027" -m "Google named a month and no day, so the site has three states. The second boundary is the extension's own, so the two cannot disagree about when Gmail's addresses are gone." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 6: The permission list

**Files:**
- Create: `site/permissions.ts`
- Test: `site/permissions.test.ts`

**Interfaces:**
- Consumes: `manifest.json` as text, through `?raw` (Task 4's `site/raw.d.ts`).
- Produces: `interface Manifest { permissions: string[]; host_permissions: string[] }`, `interface Permission { name: string; sentence: string }`, `permissionList(manifest: Manifest): Permission[]`. A host is named without its pattern: `https://api.resend.com/*` becomes `api.resend.com`. An entry without a sentence throws.

- [ ] **Step 1: Write the failing test**

`site/permissions.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import manifestText from '../manifest.json?raw';
import { permissionList, type Manifest } from './permissions';

const manifest = JSON.parse(manifestText) as Manifest;

describe('permissionList', () => {
  it('explains everything the extension asks Chrome for', () => {
    const list = permissionList(manifest);
    expect(list.map((permission) => permission.name)).toEqual([
      'storage',
      'scripting',
      'declarativeNetRequest',
      'mail.google.com',
      'mail-attachment.googleusercontent.com',
      'api.resend.com',
    ]);
    for (const permission of list) expect(permission.sentence).toMatch(/^[A-Z].+\.$/);
  });

  it('stops at a permission it has no sentence for', () => {
    expect(() => permissionList({ permissions: ['storage', 'tabs'], host_permissions: [] })).toThrow(
      '"tabs"',
    );
  });

  it('stops at a host it has no sentence for', () => {
    expect(() =>
      permissionList({ permissions: [], host_permissions: ['https://example.org/*'] }),
    ).toThrow('"https://example.org/*"');
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run site/permissions.test.ts`
Expected: FAIL with `Failed to resolve import "./permissions"`.

- [ ] **Step 3: Write the code**

`site/permissions.ts`:

```ts
export interface Manifest {
  permissions: string[];
  host_permissions: string[];
}

export interface Permission {
  name: string;
  sentence: string;
}

const SENTENCES: Record<string, string> = {
  storage:
    "Keeps your addresses, signatures, settings and Resend key in Chrome's own storage for extensions, on your computer.",
  scripting:
    "Reads one value from Gmail's page, and loads the library that finds Gmail's compose windows.",
  declarativeNetRequest:
    "Blocks that library's reports to its maker, so that using ehlo tells nobody anything.",
  'https://mail.google.com/*':
    'Gmail itself, where ehlo adds the From control and reads the message you are about to send.',
  'https://mail-attachment.googleusercontent.com/*':
    'Where Gmail keeps attachments. ehlo fetches yours from there to put them in the message.',
  'https://api.resend.com/*': 'Resend, which is handed the message together with your key.',
};

function shortName(entry: string): string {
  return entry.replace(/^https:\/\//, '').replace(/\/\*$/, '');
}

export function permissionList(manifest: Manifest): Permission[] {
  return [...manifest.permissions, ...manifest.host_permissions].map((entry) => {
    const sentence = SENTENCES[entry];
    if (sentence === undefined)
      throw new Error(
        `manifest.json asks for "${entry}" and the site has no sentence that explains it. Add one to site/permissions.ts.`,
      );
    return { name: shortName(entry), sentence };
  });
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `npx vitest run site/permissions.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 5: Format, check, commit**

```bash
npx prettier --write site
npm run check
git add site/permissions.ts site/permissions.test.ts
git commit -m "Explain every permission, and stop the build when one is unexplained" -m "The site's list is read from the manifest, so it cannot fall behind what the extension really asks for." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 7: The home page

**Files:**
- Create: `site/home.ts`
- Test: `site/home.test.ts`
- Modify: `site/files.ts`, `site/files.test.ts`, `site/site.css`

**Interfaces:**
- Consumes: `dateState`, `DATE_STATES`, `DateState` (Task 5); `permissionList`, `Manifest` (Task 6); `installButton`, `Page` (Task 1); `visitEvent` (Task 1); `escapeHtml` (Task 1); the anchors of `/guide/` (Task 4).
- Produces:
  - `site/home.ts`: `interface HomeInput { now: number; manifest: Manifest; site: SiteConfig }`, `homePage(input: HomeInput): Page`
  - `site/files.ts`: `SiteInput` gains `manifest: Manifest` and `now: number`
  - Section IDs on the home page, which the header and the second plan rely on: `top`, `changing`, `how`, `check`, `features`, `leaves`, `source`, `install`
  - Markup the second plan replaces or animates: `figure.compose` (the still picture), `ul.records` (the checker's place), `ul.routes` (the diagram)

- [ ] **Step 1: Write the failing test**

`site/home.test.ts`:

```ts
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import manifestText from '../manifest.json?raw';
import { SEND_AS_CUTOFF } from '../src/send/from-entries';
import { SITE, type SiteConfig } from './config';
import { DATE_STATES, JANUARY_START, type DateState } from './dates';
import { homePage } from './home';
import { permissionList, type Manifest } from './permissions';

const manifest = JSON.parse(manifestText) as Manifest;
const MOMENTS: Record<DateState, number> = {
  before: Date.UTC(2026, 11, 14),
  during: JANUARY_START,
  after: SEND_AS_CUTOFF,
};
const COUNTED: SiteConfig = {
  ...SITE,
  storeUrl: '',
  umamiScriptUrl: 'https://stats.example/script.js',
  umamiWebsiteId: 'abc-123',
};

function home(state: DateState = 'before', site: SiteConfig = COUNTED): Document {
  const page = homePage({ now: MOMENTS[state], manifest, site });
  return new DOMParser().parseFromString(page.body, 'text/html');
}

function shown(doc: Document, selector: string): string | null {
  return doc.querySelector(`${selector} [data-when]:not([hidden])`)?.textContent ?? null;
}

function texts(doc: Document, selector: string): (string | null)[] {
  return [...doc.querySelectorAll(selector)].map((element) => element.textContent);
}

describe('homePage', () => {
  it('is the front page, and asks for the page script', () => {
    const page = homePage({ now: MOMENTS.before, manifest, site: COUNTED });
    expect(page.path).toBe('/');
    expect(page.title).toBe("ehlo: keep your own address in Gmail's From");
    expect(page.script).toBe(true);
  });

  it('describes itself in the tense of the day it was built', () => {
    const description = (state: DateState) =>
      homePage({ now: MOMENTS[state], manifest, site: COUNTED }).description;
    expect(description('before')).toContain('Gmail is dropping "Send mail as" in January 2027.');
    expect(description('during')).toContain('Gmail is dropping "Send mail as" in January 2027.');
    expect(description('after')).toContain('Gmail dropped "Send mail as" in January 2027.');
  });

  it.each([
    ['before', 'Gmail is dropping Send mail as. Keep your address.'],
    ['during', 'Gmail is dropping Send mail as this month. Keep your address.'],
    ['after', 'Gmail dropped Send mail as. Get your address back.'],
  ] as const)('has the headline of the moment, %s', (state, headline) => {
    expect(shown(home(state), 'h1')).toBe(headline);
  });

  it.each(DATE_STATES)('shows one state and keeps the other two in the page, %s', (state) => {
    const doc = home(state);
    const visible = [...doc.querySelectorAll<HTMLElement>('[data-when]:not([hidden])')];
    expect(visible.map((element) => element.dataset.when)).toEqual([state, state, state, state]);
    for (const other of DATE_STATES)
      expect(doc.querySelectorAll(`[data-when="${other}"]`)).toHaveLength(4);
  });

  it.each([
    ['before', 'Starting in January 2027'],
    ['during', 'Happening this month'],
    ['after', 'Gone since January 2027. Back in about ten minutes.'],
  ] as const)('has the date line of the moment, %s', (state, line) => {
    expect(shown(home(state), '.date-line')).toBe(line);
  });

  it('leaves the number of days to the script, with words that are true without it', () => {
    expect(home('before').querySelector('[data-days]')?.textContent).toBe(
      'Starting in January 2027',
    );
  });

  it.each([
    ['before', 'What is changing in January 2027'],
    ['during', 'What is changing this month'],
    ['after', 'What changed in January 2027'],
  ] as const)('heads the second section for the moment, %s', (state, heading) => {
    expect(shown(home(state), '#changing h2')).toBe(heading);
  });

  it('opens the second section for someone whose address has just stopped', () => {
    expect(shown(home('after'), '#changing p')).toMatch(
      /^Did your address stop sending from Gmail\? Here is why, and the fix\./,
    );
    expect(shown(home('before'), '#changing p')).toContain('will stop');
    expect(shown(home('during'), '#changing p')).toContain('is stopping');
  });

  it('has its eight sections in order', () => {
    expect([...home().querySelectorAll('section')].map((section) => section.id)).toEqual([
      'top',
      'changing',
      'how',
      'check',
      'features',
      'leaves',
      'source',
      'install',
    ]);
  });

  it('offers the install button at the top and at the end, and the source beside it', () => {
    const doc = home();
    expect(texts(doc, '#top .actions a')).toEqual(['Install from GitHub', 'Read the source']);
    expect(doc.querySelector('#top .actions a:last-child')?.getAttribute('href')).toBe(
      'https://github.com/momentmaker/ehlo',
    );
    expect(texts(doc, '#install .actions a')).toEqual(['Install from GitHub', 'Read the guide']);
  });

  it('describes the picture of the compose window to someone who cannot see it', () => {
    const label = home().querySelector('#top [role="img"]')?.getAttribute('aria-label');
    expect(label).toContain('you@yourdomain.com');
    expect(label).toContain('ehlo');
  });

  it('leads from each of the three steps into the guide', () => {
    const doc = home();
    expect(texts(doc, '#how h3')).toEqual([
      'Verify your domain in Resend',
      'Make a key that can only send',
      'Pick your address in From',
    ]);
    expect([...doc.querySelectorAll('#how a')].map((a) => a.getAttribute('href'))).toEqual([
      '/guide/#1-verify-your-domain-in-resend',
      '/guide/#2-create-a-key-that-can-only-send',
      '/guide/#5-use-it',
    ]);
  });

  it('names the three records ehlo looks for', () => {
    expect(texts(home(), '#check .chip')).toEqual(['DKIM', 'SPF', 'DMARC']);
  });

  it('names the five things you get', () => {
    expect(texts(home(), '#features h3')).toEqual([
      'A signature per address',
      'A copy of everything you send',
      'A few seconds to cancel',
      'A color per address',
      'Several Gmail accounts',
    ]);
  });

  it('draws the two things that leave the browser, and says there is nothing else', () => {
    const doc = home();
    expect(texts(doc, '#leaves .node')).toEqual([
      'Your browser',
      'Resend',
      'Your browser',
      "Google's public DNS",
    ]);
    expect(doc.querySelector('#leaves .caption')?.textContent).toBe(
      'That is all of it. There is no ehlo server, and the extension counts nothing.',
    );
  });

  it('lists every permission with its sentence', () => {
    const doc = home();
    const list = permissionList(manifest);
    expect(texts(doc, '#leaves dt')).toEqual(list.map((permission) => permission.name));
    expect(texts(doc, '#leaves dd')).toEqual(list.map((permission) => permission.sentence));
  });

  it('counts a press on any link to the guide', () => {
    const named = [...home().querySelectorAll('a[href^="/guide/"]')].map((a) =>
      a.getAttribute('data-umami-event'),
    );
    expect(named).toEqual([
      'install pressed',
      'guide opened',
      'guide opened',
      'guide opened',
      'guide opened',
      'install pressed',
      'guide opened',
    ]);
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run site/home.test.ts`
Expected: FAIL with `Failed to resolve import "./home"`.

- [ ] **Step 3: Write the home page**

`site/home.ts`:

```ts
import type { SiteConfig } from './config';
import { DATE_STATES, dateState, type DateState } from './dates';
import { escapeHtml } from './html';
import { installButton, type Page } from './layout';
import { permissionList, type Manifest } from './permissions';
import { visitEvent } from './policy';

export interface HomeInput {
  now: number;
  manifest: Manifest;
  site: SiteConfig;
}

const STRUCK = '<s>Send mail as</s>';
const SEND_AS = 'Gmail\'s "Send mail as"';
const EXAMPLE = '<code>you@yourdomain.com</code>';

// All three texts are in the page. The one for the day of the build is shown, and the page's
// script shows the one for the visitor's clock.
function dated(current: DateState, texts: Record<DateState, string>): string {
  return DATE_STATES.map(
    (state) =>
      `<span data-when="${state}"${state === current ? '' : ' hidden'}>${texts[state]}</span>`,
  ).join('');
}

function guideLink(site: SiteConfig, href: string, text: string, classes = ''): string {
  const attribute = classes === '' ? '' : ` class="${classes}"`;
  return `<a${attribute} href="${href}"${visitEvent(site, 'guide opened')}>${text}</a>`;
}

// A still picture for now. The second plan puts the working demo here and keeps this for
// visitors without scripts.
const COMPOSE = `<figure class="compose">
<div class="compose-window" role="img" aria-label="A Gmail compose window with ehlo. From is set to Ada Lovelace, you@yourdomain.com, sent by ehlo through Resend. Beside the Send button a marker reads: as you@yourdomain.com.">
<div class="compose-title">New Message</div>
<div class="compose-row"><span class="compose-label">From</span><span class="compose-from"><span class="dot own"></span>Ada Lovelace &lt;you@yourdomain.com&gt;<small>ehlo · Resend</small></span></div>
<div class="compose-row"><span class="compose-label">To</span>grace@example.org</div>
<div class="compose-row"><span class="compose-label">Subject</span>Friday</div>
<div class="compose-body"><p>See you then.</p><p class="compose-signature"><b>Ada Lovelace</b><br>yourdomain.com</p></div>
<div class="compose-foot"><span class="compose-send">Send</span><span class="compose-chip"><span class="dot own"></span>as you@yourdomain.com</span></div>
</div>
<figcaption class="muted">What ehlo adds to Gmail: one From control, and a marker beside Send.</figcaption>
</figure>`;

function hero(current: DateState, site: SiteConfig): string {
  return `<section class="band hero" id="top">
<div class="hero-text">
<h1>${dated(current, {
    before: `Gmail is dropping ${STRUCK}. Keep your address.`,
    during: `Gmail is dropping ${STRUCK} this month. Keep your address.`,
    after: `Gmail dropped ${STRUCK}. Get your address back.`,
  })}</h1>
<p class="lead">ehlo puts your own address back in Gmail's From and sends through your own Resend account. No server of ours. No Google sign-in. Every line is public.</p>
<p class="actions">${installButton(site)}<a class="btn" href="${escapeHtml(site.repoUrl)}">Read the source</a></p>
<p class="date-line"><span class="dot own"></span>${dated(current, {
    before: '<span data-days>Starting in January 2027</span>',
    during: 'Happening this month',
    after: 'Gone since January 2027. Back in about ten minutes.',
  })}</p>
</div>
${COMPOSE}
</section>`;
}

function changing(current: DateState): string {
  const lets = `${SEND_AS} lets you write from an address on your own domain, such as ${EXAMPLE}, without leaving Gmail.`;
  return `<section class="band narrow" id="changing">
<h2>${dated(current, {
    before: 'What is changing in January 2027',
    during: 'What is changing this month',
    after: 'What changed in January 2027',
  })}</h2>
<p>${dated(current, {
    before: `${lets} In January 2027 that will stop for every address Google does not host.`,
    during: `${lets} This month that is stopping for every address Google does not host.`,
    after: `Did your address stop sending from Gmail? Here is why, and the fix. ${SEND_AS} let you write from an address on your own domain, such as ${EXAMPLE}, without leaving Gmail. In January 2027 Gmail removed it for every address Google does not host.`,
  })}</p>
<p>It is about sending only. Mail to your address still reaches Gmail the way it does today, through whatever forwards it there. Only choosing that address in From is affected.</p>
<p>ehlo puts that choice back. It adds one From control to Gmail's compose window, and when you pick your own address it hands the message to <a href="https://resend.com">Resend</a>, a mail service, under an account that is yours. Nothing passes through a server of ours, because there is none.</p>
</section>`;
}

function how(site: SiteConfig): string {
  return `<section class="band" id="how">
<h2>How it works</h2>
<p class="lead">Three steps, once.</p>
<ol class="steps" role="list">
<li><h3>Verify your domain in Resend</h3><p>Add a few DNS records, so that Resend may send for your domain and receivers can check that it does.</p>${guideLink(site, '/guide/#1-verify-your-domain-in-resend', 'Step 1 in the guide')}</li>
<li><h3>Make a key that can only send</h3><p>A Resend key limited to sending from your domain. It stays in your browser and is never given to Gmail's page.</p>${guideLink(site, '/guide/#2-create-a-key-that-can-only-send', 'Step 2 in the guide')}</li>
<li><h3>Pick your address in From</h3><p>Install ehlo, add your address, and choose it in Gmail's compose window. Then press Send as you always have.</p>${guideLink(site, '/guide/#5-use-it', 'Using it, in the guide')}</li>
</ol>
</section>`;
}

function check(site: SiteConfig): string {
  return `<section class="band" id="check">
<h2>Check your domain</h2>
<p class="lead">Mail from your address is trusted when three records can be seen from the outside. ehlo looks for all three.</p>
<ul class="records" role="list">
<li><span class="chip plain">DKIM</span><code>resend._domainkey</code><span>Lets a receiver check that Resend may sign mail for your domain.</span></li>
<li><span class="chip plain">SPF</span><code>send</code><span>Says which servers may send for you, and where a message that bounces returns to.</span></li>
<li><span class="chip plain">DMARC</span><code>_dmarc</code><span>Tells receivers that your domain has a policy. Without it, mail from an address they have not seen before lands in spam more often.</span></li>
</ul>
<p>In ehlo's options, <b>Check domain</b> on an address's card shows which of the three the outside world can see, and what to add for one that is missing. ${guideLink(site, '/guide/#1-verify-your-domain-in-resend', 'How to add the records')}</p>
</section>`;
}

const FEATURES = `<section class="band" id="features">
<h2>What you get</h2>
<ul class="features" role="list">
<li><h3>A signature per address</h3><p>Each address has its own, and it takes the place of Gmail's when you choose that address.</p></li>
<li><h3>A copy of everything you send</h3><p>Filed in Gmail under "Sent with ehlo", out of your inbox.</p></li>
<li><h3>A few seconds to cancel</h3><p>Every send waits a moment first. Cancel with a click or the Escape key.</p></li>
<li><h3>A color per address</h3><p>In the From list, beside Send and during the send, so you see which address a message leaves as.</p></li>
<li><h3>Several Gmail accounts</h3><p>Each account has its own addresses, and a second domain can have its own key.</p></li>
</ul>
</section>`;

function leaves(manifest: Manifest): string {
  const permissions = permissionList(manifest)
    .map(
      ({ name, sentence }) =>
        `<div><dt><code>${escapeHtml(name)}</code></dt><dd>${escapeHtml(sentence)}</dd></div>`,
    )
    .join('\n');
  return `<section class="band" id="leaves">
<h2>What leaves your browser</h2>
<ul class="routes" role="list">
<li class="route"><span class="node">Your browser</span><span class="wire"><span class="visually-hidden">sends </span>your message, with your key<span class="visually-hidden"> to</span></span><span class="node">Resend</span></li>
<li class="route dashed"><span class="node">Your browser</span><span class="wire"><span class="visually-hidden">sends </span>your domain's name, only when you press Check domain<span class="visually-hidden"> to</span></span><span class="node">Google's public DNS</span></li>
</ul>
<p class="caption">That is all of it. There is no ehlo server, and the extension counts nothing.</p>
<h3>What ehlo asks Chrome for</h3>
<dl class="permissions">
${permissions}
</dl>
<p><a href="/privacy/">The privacy page</a> says the same at length.</p>
</section>`;
}

function source(site: SiteConfig): string {
  return `<section class="band narrow" id="source">
<h2>Open source</h2>
<p>Every line of ehlo is <a href="${escapeHtml(site.repoUrl)}">public on GitHub</a> under the MIT license. Read it, build it yourself, or change it.</p>
<p>A published zip can be checked against the source: build the tagged commit with <code>npm ci &amp;&amp; npm run package</code> and compare the files.</p>
</section>`;
}

function arrival(site: SiteConfig): string {
  return `<section class="band arrival" id="install">
<h2>Your address, back in From.</h2>
<p class="lead">Install ehlo, follow the guide, and send yourself a test.</p>
<p class="actions">${installButton(site)}${guideLink(site, '/guide/', 'Read the guide', 'btn')}</p>
</section>`;
}

export function homePage(input: HomeInput): Page {
  const current = dateState(input.now);
  const description =
    current === 'after'
      ? 'Gmail dropped "Send mail as" in January 2027. ehlo is an open-source Chrome extension that puts your own address back in Gmail\'s From, sending through your own Resend account.'
      : 'Gmail is dropping "Send mail as" in January 2027. ehlo is an open-source Chrome extension that keeps your own address in Gmail\'s From, sending through your own Resend account.';
  return {
    path: '/',
    title: "ehlo: keep your own address in Gmail's From",
    description,
    script: true,
    body: [
      hero(current, input.site),
      changing(current),
      how(input.site),
      check(input.site),
      FEATURES,
      leaves(input.manifest),
      source(input.site),
      arrival(input.site),
    ].join('\n'),
  };
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `npx vitest run site/home.test.ts`
Expected: PASS, 26 tests. The texts with `.wire` in them are not compared, so the words for screen readers do not disturb the test of `.node`.

- [ ] **Step 5: Put the home page into the site, test first**

In `site/files.test.ts`, add the imports and replace the `INPUT` line:

```ts
import manifestText from '../manifest.json?raw';
import type { Manifest } from './permissions';

const INPUT: SiteInput = {
  setup,
  cloudflare,
  manifest: JSON.parse(manifestText) as Manifest,
  now: Date.UTC(2026, 11, 14),
  site: SITE,
};
```

In "makes every file of the site", add `'index.html',` as the first path. In "lists the guide pages for search engines", add as the first line:

```ts
    expect(fileContent('sitemap.xml')).toContain('<loc>https://ehlo.orchurate.com/</loc>');
```

Run: `npx vitest run site/files.test.ts`
Expected: FAIL: `index.html` is missing from the list of files.

In `site/files.ts`, add the imports, extend `SiteInput`, and put the home page first in `sitePages`:

```ts
import { homePage } from './home';
import type { Manifest } from './permissions';
```

```ts
export interface SiteInput {
  setup: string;
  cloudflare: string;
  manifest: Manifest;
  now: number;
  site: SiteConfig;
}
```

```ts
  return [
    homePage(input),
    guidePage(
```

Run: `npx vitest run site/`
Expected: PASS. `site/files.test.ts` has 6 tests of its own and 4 for each of 4 pages.

- [ ] **Step 6: Style the home page**

Append to `site/site.css`:

```css
.dot.own {
  background: var(--dot);
}

.band h2 + p {
  margin-top: 18px;
}

.hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
  gap: clamp(28px, 5vw, 64px);
  align-items: center;
}

.hero h1 s {
  color: var(--bad-ink);
  text-decoration-thickness: 0.09em;
}

.date-line {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 22px;
  padding: 5px 12px;
  border-radius: 14px;
  background: var(--warn-bg);
  color: var(--warn-ink);
  font-size: 14px;
}

@media (max-width: 860px) {
  .hero {
    grid-template-columns: minmax(0, 1fr);
  }
}

.compose {
  margin: 0;
}

.compose-window {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--card);
  box-shadow:
    0 1px 2px rgb(0 0 0 / 0.04),
    0 18px 40px -18px rgb(0 0 0 / 0.25);
  font-size: 14px;
}

.compose-title {
  padding: 10px 16px;
  background: var(--ink);
  color: var(--on-ink);
  font-size: 13px;
  font-weight: 600;
}

.compose-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--line);
}

.compose-label {
  flex: none;
  width: 54px;
  color: var(--muted);
  font-size: 13px;
}

.compose-from {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
  padding: 4px 10px;
  border: 1px solid var(--field-line);
  border-radius: 8px;
}

.compose-from small {
  color: var(--muted);
  font-size: 12px;
}

.compose-body {
  min-height: 150px;
  padding: 16px;
}

.compose-body p + p {
  margin-top: 14px;
}

.compose-signature {
  padding-left: 10px;
  border-left: 3px solid var(--dot);
  color: var(--quiet);
  font-size: 13px;
}

.compose-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-top: 1px solid var(--line);
}

.compose-send {
  padding: 8px 20px;
  border-radius: 18px;
  background: #0b57d0;
  color: #ffffff;
  font-weight: 600;
}

.compose-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 12px;
  color: var(--quiet);
  font-size: 12px;
}

.compose figcaption {
  margin-top: 12px;
  font-size: 13px;
  text-align: center;
}

.steps {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 16px;
  margin: 32px 0 0;
  padding: 0;
  list-style: none;
  counter-reset: step;
}

.steps li {
  padding: 22px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--card);
  counter-increment: step;
}

.steps li::before {
  display: inline-grid;
  width: 28px;
  height: 28px;
  margin-bottom: 14px;
  border-radius: 50%;
  background: var(--ink);
  color: var(--on-ink);
  content: counter(step);
  font: 600 13px/1 var(--mono);
  place-items: center;
}

.steps p {
  margin: 8px 0 12px;
  color: var(--quiet);
  font-size: 15px;
}

.steps a {
  font-size: 14px;
}

.records {
  display: grid;
  gap: 12px;
  margin: 28px 0 24px;
  padding: 0;
  list-style: none;
}

.records li {
  display: grid;
  grid-template-columns: 76px 190px minmax(0, 1fr);
  gap: 14px;
  align-items: baseline;
  padding: 14px 18px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  font-size: 15px;
}

.records .chip,
.records code {
  justify-self: start;
}

.records .chip {
  font-size: 12px;
}

@media (max-width: 640px) {
  .records li {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
  }
}

.features {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 28px 32px;
  margin: 32px 0 0;
  padding: 0;
  list-style: none;
}

.features li {
  padding-top: 16px;
  border-top: 2px solid var(--ink);
}

.features p {
  margin-top: 6px;
  color: var(--quiet);
  font-size: 15px;
}

.routes {
  display: grid;
  gap: 14px;
  margin: 32px 0 0;
  padding: 0;
  list-style: none;
}

.route {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 14px;
  align-items: center;
}

.node {
  padding: 10px 16px;
  border: 1px solid var(--field-line);
  border-radius: 10px;
  background: var(--card);
  font-size: 15px;
  font-weight: 600;
  white-space: nowrap;
}

.wire {
  padding-bottom: 8px;
  border-bottom: 2px solid var(--ink);
  color: var(--quiet);
  font-size: 14px;
  text-align: center;
}

.route.dashed .wire {
  border-bottom-style: dashed;
  border-bottom-color: var(--muted);
}

@media (max-width: 640px) {
  .route {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
    justify-items: start;
  }

  .wire {
    padding: 6px 0 6px 14px;
    border-bottom: 0;
    border-left: 2px solid var(--ink);
    text-align: left;
  }

  .route.dashed .wire {
    border-left-style: dashed;
    border-left-color: var(--muted);
  }
}

.caption {
  margin-top: 16px;
  color: var(--quiet);
}

#leaves h3 {
  margin-top: 44px;
}

.permissions {
  margin: 14px 0 20px;
}

.permissions div {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: 16px;
  padding: 12px 0;
  border-top: 1px solid var(--line);
  font-size: 15px;
}

.permissions dd {
  margin: 0;
  color: var(--quiet);
}

@media (max-width: 640px) {
  .permissions div {
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
  }
}

.arrival {
  text-align: center;
}

.arrival .lead {
  margin-right: auto;
  margin-left: auto;
}

.arrival .actions {
  justify-content: center;
}
```

- [ ] **Step 7: Build, weigh and look**

Run: `npm run site && cat dist-site/index.html dist-site/assets/ehlo.css dist-site/assets/site.css dist-site/assets/site.js dist-site/favicon.svg dist-site/icon-32.png | wc -c`
Expected: `7 files written to dist-site/` and a total far below 250,000 bytes (about 40,000).

With the local server running, take four full-page screenshots of `http://localhost:4173/` with the chrome-devtools tools: a 1280 by 900 viewport and a 390 by 844 viewport, each in the light and the dark color scheme. Look at every one. Expected:

- The hero: the headline with "Send mail as" struck through in red, the paragraph, two buttons, the amber date line reading "18 days until January 2027" (or the count for the day), and the compose window beside the text on a wide screen and under it on a phone.
- No section wider than the screen, no text touching an edge, no text hard to read in either theme.
- The three steps as cards with numbers; the three records; five features; the two routes, as rows on a wide screen and stacked on a phone; the permission list; the last section centered.

Then, with `evaluate_script`, run `document.querySelectorAll('[data-when]').forEach((e) => { e.hidden = e.dataset.when !== 'after'; })` and take the desktop and phone screenshots again, to see the longest headline and the longest opening paragraph. Do the same for `'during'`.

Fix what is off in `site/site.css`, build, and look again.

- [ ] **Step 8: Format, check, commit**

```bash
npx prettier --write site
npm run check
git add site/home.ts site/home.test.ts site/files.ts site/files.test.ts site/site.css
git commit -m "Write the home page, with all three of its date states in it" -m "Every section is there as plain content, so the site is useful before anything on it moves. All three date texts are in the page and one is shown, so a visitor without scripts still reads a page that is true for the month it was built in." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 8: The privacy page, and every link checked

**Files:**
- Create: `site/privacy.ts`
- Test: `site/privacy.test.ts`
- Modify: `site/files.ts`, `site/files.test.ts`

**Interfaces:**
- Consumes: `countsVisits` (Task 1), `Page` (Task 1), `escapeHtml` (Task 1), `sitePages`, `STATIC_PATHS` (Task 3).
- Produces: `site/privacy.ts`: `PRIVACY_UPDATED: string`, `privacyPage(site: SiteConfig): Page` at `/privacy/`. This is the privacy policy address the Chrome Web Store asks for.

- [ ] **Step 1: Write the failing test**

`site/privacy.test.ts`:

```ts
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

  it('says where the key is kept, and that removing the extension removes it', () => {
    expect(text(COUNTED)).toContain("Chrome's own storage for extensions, on your computer");
    expect(text(COUNTED)).toContain('Removing the extension removes all of it.');
  });

  it('describes the counter when the site counts visits', () => {
    expect(text(COUNTED)).toContain('Umami');
    expect(text(COUNTED)).toContain('Do Not Track');
  });

  it('says so when the site does not count visits', () => {
    expect(text(UNCOUNTED)).not.toContain('Umami');
    expect(text(UNCOUNTED)).toContain('Visits are not counted.');
  });

  it('carries the date it was last changed', () => {
    expect(text(COUNTED)).toContain(`Last changed ${PRIVACY_UPDATED}.`);
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run site/privacy.test.ts`
Expected: FAIL with `Failed to resolve import "./privacy"`.

- [ ] **Step 3: Write the page**

`site/privacy.ts`:

```ts
import type { SiteConfig } from './config';
import { escapeHtml } from './html';
import type { Page } from './layout';
import { countsVisits } from './policy';

// Change this whenever the words below change.
export const PRIVACY_UPDATED = 'December 14, 2026';

const COUNTED = `<p>Visits are counted with <a href="https://umami.is">Umami</a>, an open-source counter that uses no cookies and stores nothing on your device. For each page opened it records the page, the site you came from, and your browser, system, screen size, language and country in general terms. It does not store your IP address, and it cannot follow you to another site. It also counts presses of the install button and of links to the guide, by name only. If your browser sends Do Not Track, nothing is counted.</p>`;

const UNCOUNTED = '<p>Visits are not counted.</p>';

export function privacyPage(site: SiteConfig): Page {
  const repo = escapeHtml(site.repoUrl);
  return {
    path: '/privacy/',
    title: 'Privacy · ehlo',
    description:
      'What leaves your browser when you use ehlo, what is kept and where, and what this website records.',
    body: `<article class="band narrow prose">
<h1>Privacy</h1>
<p class="muted">Last changed ${PRIVACY_UPDATED}.</p>
<p>ehlo is a browser extension with no server behind it. The people who make it receive nothing from it: no message, no address, no key, and no count of who uses it.</p>
<h2 id="extension">The extension</h2>
<h3>What leaves your browser</h3>
<ul>
<li><b>The messages you send from your own address</b> go to Resend (<code>api.resend.com</code>) with your own Resend key, so that Resend can deliver them. That is their recipients, their text and their attachments. Resend handles them under <a href="https://resend.com/legal/privacy-policy">its own privacy policy</a>.</li>
<li><b>Your domain's name</b> goes to Google's public DNS service (<code>dns.google</code>), only when you press Check domain. No address, key or message goes with it.</li>
<li><b>Nothing else.</b> ehlo uses the InboxSDK library to find Gmail's compose windows, and blocks that library's own reports to its maker.</li>
</ul>
<p>To send your attachments, ehlo fetches them from Gmail inside your own signed-in session. They go into the message and nowhere else.</p>
<h3>What is kept, and where</h3>
<p>Your addresses, names, colors, signatures, settings and Resend key are kept in Chrome's own storage for extensions, on your computer. The key is never given to Gmail's page. Removing the extension removes all of it.</p>
<h3>What ehlo does not do</h3>
<p>It has no accounts and no sign-in with Google. It counts nothing and reports nothing. It shows no advertising, and no data is sold or shared, because none is collected.</p>
<h2 id="website">This website</h2>
<p>This site sets no cookies and stores nothing on your device.</p>
${countsVisits(site) ? COUNTED : UNCOUNTED}
<p>The pages are served by GitHub Pages, which, like any web host, sees the requests made to it. <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub's privacy statement</a> covers that.</p>
<h2 id="questions">Questions</h2>
<p>Open an issue <a href="${repo}/issues">on GitHub</a>.</p>
</article>`,
  };
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `npx vitest run site/privacy.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Put the page into the site and check every link, test first**

In `site/files.test.ts`: in "makes every file of the site", add `'privacy/index.html',` after `'guide/cloudflare/index.html',`. In "lists the guide pages for search engines", add:

```ts
    expect(fileContent('sitemap.xml')).toContain('<loc>https://ehlo.orchurate.com/privacy/</loc>');
```

Add at the end of the file:

```ts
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

  it('to other sites all use https', () => {
    const plain = pages.flatMap((page) =>
      [...parse(page.content).querySelectorAll('a[href^="http:"]')].map((a) =>
        a.getAttribute('href'),
      ),
    );
    expect(plain).toEqual([]);
  });
});
```

Run: `npx vitest run site/files.test.ts`
Expected: FAIL: `privacy/index.html` is missing from the list of files, and "inside the site all lead to…" lists `→ /privacy/` once for every page, from the footer.

In `site/files.ts`, add the import and put the page before the 404 page in `sitePages`:

```ts
import { privacyPage } from './privacy';
```

```ts
    privacyPage(input.site),
    notFoundPage(),
```

Run: `npx vitest run site/`
Expected: PASS. `site/files.test.ts` has 6 tests of its own, 4 for each of 5 pages, and 2 about links.

- [ ] **Step 6: Build, look, and try the links to other sites**

Run: `npm run site`
Expected: `8 files written to dist-site/`.

Look at `http://localhost:4173/privacy/` at a desktop and a phone width. Expected: a narrow column that reads like the guide.

Run:

```bash
grep -oh 'href="https://[^"]*"' dist-site/*.html dist-site/*/*.html dist-site/*/*/*.html | sort -u | grep -v ehlo.orchurate.com | sed 's/^href="//; s/"$//' | while read -r url; do printf '%s %s\n' "$(curl -s -o /dev/null -L -w '%{http_code}' "$url")" "$url"; done
```

Expected: `200` before every address. A `403` or `429` from a site that turns away command-line clients is fine if the address opens in a browser. Anything else is a broken link: fix it in the page or the document it comes from.

- [ ] **Step 7: Format, check, commit**

```bash
npx prettier --write site
npm run check
git add site/privacy.ts site/privacy.test.ts site/files.ts site/files.test.ts
git commit -m "Say on one page what ehlo and this site do with your data" -m "The Chrome Web Store asks for a privacy policy address, and a visitor deciding whether to trust the extension asks the same. With the last page in place, a test now follows every link between the pages." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 9: Point the extension at the site

**Files:**
- Modify: `src/ui/links.ts`, `src/options/getting-started.test.ts`, `site/files.test.ts`, `README.md`, `docs/release.md`, and `docs/manual-test.md` if Step 6 finds something

**Interfaces:**
- Consumes: the pages and anchors of the built site (Tasks 4 and 8); `resolves` and `documents` in the `links` block of `site/files.test.ts` (Task 8).
- Produces: `GUIDE_URL`, `GUIDE_DNS_URL` and `GUIDE_CLOUDFLARE_URL` in `src/ui/links.ts` point at `https://ehlo.orchurate.com/guide/…`. Nothing else in the extension changes.

- [ ] **Step 1: Write the failing tests**

In `site/files.test.ts`, add the import:

```ts
import { GUIDE_CLOUDFLARE_URL, GUIDE_DNS_URL, GUIDE_URL } from '../src/ui/links';
```

and add inside `describe('links', …)`, after the two tests there:

```ts
  it.each([GUIDE_URL, GUIDE_DNS_URL, GUIDE_CLOUDFLARE_URL])(
    'from the extension lead to a page and a heading of the site: %s',
    (address) => {
      const url = new URL(address);
      expect(url.origin).toBe(SITE.origin);
      expect(resolves(`${url.pathname}${url.hash}`, parse(''))).toBe(true);
    },
  );
```

In `src/options/getting-started.test.ts`, in "links to the right pages of Resend and of the guide", change the two guide addresses to:

```ts
      'using Cloudflare': 'https://ehlo.orchurate.com/guide/cloudflare/',
      'any other provider': 'https://ehlo.orchurate.com/guide/#1-verify-your-domain-in-resend',
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run site/files.test.ts src/options/getting-started.test.ts`
Expected: FAIL. The three new tests report `https://github.com` where `https://ehlo.orchurate.com` is expected, and the getting-started test reports the two old addresses.

- [ ] **Step 3: Change the links**

In `src/ui/links.ts`, delete the comment and the `DOCS` constant, and make the top of the file read:

```ts
// Change this one line if the site moves.
export const SITE_URL = 'https://ehlo.orchurate.com';

export const GUIDE_URL = `${SITE_URL}/guide/`;
export const GUIDE_DNS_URL = `${SITE_URL}/guide/#1-verify-your-domain-in-resend`;
export const GUIDE_CLOUDFLARE_URL = `${SITE_URL}/guide/cloudflare/`;
```

The two Resend constants below stay as they are.

- [ ] **Step 4: Run them to see them pass**

Run: `npx vitest run site/files.test.ts src/options/getting-started.test.ts && grep -rn "blob/main/docs" src`
Expected: PASS, and no line from `grep`.

- [ ] **Step 5: Name the site in the README and the release notes**

In `README.md`, replace the line `**Setup guide:** [docs/setup.md](docs/setup.md)` with:

```
**Website:** <https://ehlo.orchurate.com>

**Setup guide:** <https://ehlo.orchurate.com/guide/> (its source is [docs/setup.md](docs/setup.md))
```

In the code block under "## Development", add two lines after the `npm run package` line:

```
npm run site       # the website, in dist-site/
npm run site:serve # build it and serve it at http://localhost:4173/
```

and add this paragraph after the one that begins "`src/gmail/` is the only code":

```
`site/` is the website. Its pages are made by pure functions that import the extension's own
code wherever they show the extension, and `.github/workflows/site.yml` builds and deploys
them to GitHub Pages on every push to `main`.
```

In `docs/release.md`, add to step 7, after the sentence about the privacy disclosure:

```
   The privacy policy address the listing asks for is <https://ehlo.orchurate.com/privacy/>.
   Once the listing is public, put its address in `storeUrl` in `site/config.ts`: the site's
   install button then reads "Add to Chrome" and opens the store.
```

and add at the end of the file:

```
## The website

The site at <https://ehlo.orchurate.com> is built from `site/` and deployed by
`.github/workflows/site.yml` on every push to `main`. `npm run site:serve` shows it locally.

- A new permission or host in `manifest.json` stops the site's build until it has a sentence
  in `site/permissions.ts`.
- A change to the words of `site/privacy.ts` needs a new date in `PRIVACY_UPDATED`.
- The picture shown when the site is shared is drawn in `assets/share.svg`. If it changes, run
  `npm run share-image` on a Mac with Chrome installed and commit `site/static/share.png`.
```

- [ ] **Step 6: Look for the old place of the guide in the manual checklist**

Run: `grep -n -i "guide\|github.com" docs/manual-test.md`
Expected: read each line it prints. Where an item says the guide opens on GitHub, change it to say it opens `https://ehlo.orchurate.com/guide/`. If no item names where the guide opens, change nothing.

- [ ] **Step 7: Format, check, build the extension, commit**

```bash
npx prettier --write src/ui/links.ts src/options/getting-started.test.ts site/files.test.ts README.md docs/release.md docs/manual-test.md
npm run check
npm run build
git add src/ui/links.ts src/options/getting-started.test.ts site/files.test.ts README.md docs/release.md
git commit -m "Open the guide on the site instead of on GitHub" -m "The site shows the same two documents with a readable layout, and a test now fails if a heading the extension links to is renamed." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

Add `docs/manual-test.md` to the `git add` line only if Step 6 changed it. `npm run build` leaves the new links in `dist/`, which is not committed; the extension loaded in Chrome picks them up when it is reloaded.

---

### Task 10: The deploy, and the spec brought up to date

**Files:**
- Create: `.github/workflows/site.yml`
- Modify: `docs/superpowers/specs/2026-12-14-ehlo-website-design.md`

**Interfaces:**
- Consumes: `npm run check`, `npm run site` and `dist-site/` (Tasks 1 to 9).
- Produces: a workflow named "Site" that checks, builds and deploys on every push to `main`, at 00:05 UTC on the first of January and of February, and by hand.

No unit test: a workflow can only be proven by running it, which "Going live" does.

- [ ] **Step 1: Write the workflow**

`.github/workflows/site.yml`:

```yaml
name: Site

on:
  push:
    branches: [main]
  # The home page is built showing one of three date states. These two runs keep that right
  # for visitors without scripts when January 2027 begins and when it ends.
  schedule:
    - cron: '5 0 1 1,2 *'
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 26
          cache: npm
      - run: npm ci
      - run: npm run check
      - run: npm run site
      - uses: actions/upload-pages-artifact@v5
        with:
          path: dist-site

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v5
```

The action versions are the newest major versions on 2026-12-14, and Node 26 is the version the project is developed with.

- [ ] **Step 2: Check that it parses, and that a clean install builds the site**

Run: `npx prettier --check .github/workflows/site.yml`
Expected: `All matched files use Prettier code style!` (Prettier refuses a file that is not valid YAML. If it only asks for formatting, run it with `--write`.)

Run: `rm -rf dist-site && npm ci && npm run check && npm run site`
Expected: the same three commands the workflow runs all pass, ending with `8 files written to dist-site/`.

- [ ] **Step 3: Write the decisions of this plan into the spec**

In `docs/superpowers/specs/2026-12-14-ehlo-website-design.md`:

At the end of section 4, add:

```
The site also has a `sitemap.xml` and a `robots.txt`, and each guide page has an "On this page"
list of its sections.
```

At the end of section 5.1, add:

```
The number of days in the date line is written by the page's script, because a number baked in
when the site is built would be wrong the next day. Without scripts the line reads "Starting
in January 2027".
```

At the end of section 9, add:

```
The first plan's policy allows the site itself and Umami only. Google's DNS service is added to
the policy, and to the privacy page's part about this website, by the second plan, together
with the checker that uses it. The Umami tag carries no integrity hash: the script changes
whenever Umami is updated, and a hash would then silently stop the counting. The policy limits
what that script can reach to its own origin.
```

At the end of section 12, add:

```
GitHub ignores the `CNAME` file for a site deployed by a workflow. The domain is set in the
repository's Pages settings.
```

Replace the body of section 16 with:

```
- The Chrome Web Store address, when the listing exists. It goes in `storeUrl` in
  `site/config.ts`.
- A release on GitHub with the zip attached, so that "Install from GitHub" leads somewhere
  (`docs/release.md`, steps 4 to 6).

Given on 2026-12-14: the Umami script address and website ID, and the yes for the DNS record.
```

- [ ] **Step 4: Format, check, commit**

```bash
npx prettier --write .github/workflows/site.yml
npm run check
git add .github/workflows/site.yml docs/superpowers/specs/2026-12-14-ehlo-website-design.md
git commit -m "Deploy the site from main, and again when January begins and ends" -m "The two scheduled runs rebuild the page so that a visitor without scripts reads the right one of its three date states. The spec now records what this plan decided where it was silent." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 11: The look before the hand-over

**Files:**
- Modify: `site/site.css` and any page module, only where this task finds a fault

**Interfaces:**
- Consumes: the whole built site.
- Produces: a record, in the ledger, of what was looked at and what was fixed.

- [ ] **Step 1: Build fresh and serve**

Run: `npm run site` and start `node scripts/site-serve.mjs` in the background.
Expected: `8 files written to dist-site/`.

- [ ] **Step 2: Lighthouse**

Run `lighthouse_audit` from the chrome-devtools tools on `http://localhost:4173/` and on `http://localhost:4173/guide/`, for a phone and for a desktop.
Expected: accessibility, best practices and SEO at 95 or above, and no contrast failure. Performance on a local server says little; note it and move on. Fix every accessibility finding, with a test first where the fault is in a page module's markup (a missing label, a wrong heading order) and by looking again where it is in the styles.

- [ ] **Step 3: The keyboard**

On the home page, press Tab from the top with `press_key` and take a screenshot after the first, second and sixth press.
Expected: the first press shows "Skip to the content" at the top left; every later stop has a visible outline; the order follows the page.

- [ ] **Step 4: Without scripts**

Run: `curl -s http://localhost:4173/ | grep -c 'data-when="before">'` and `curl -s http://localhost:4173/ | grep -c 'data-when="during" hidden>'`
Expected: `4` and `4` while it is still December 2026 (the built page shows the "before" state by itself). Every paragraph of the page is in that HTML: nothing waits for a script.

- [ ] **Step 5: Every page, both themes, both widths**

Take a full-page screenshot of `/`, `/guide/`, `/guide/cloudflare/`, `/privacy/` and `/nothing-here` at 1280 by 900 and at 390 by 844, in the light and in the dark color scheme, and look at each.
Expected: nothing wider than the screen, nothing overlapping, the header on one line, the same footer everywhere. There is no motion in this plan, so there is no reduced-motion picture to take.

- [ ] **Step 6: Commit what was fixed**

If Steps 2 to 5 changed a file:

```bash
npx prettier --write site
npm run check
git add site/site.css
git commit -m "Fix what the last look at the site found" -m "<one sentence per fault: what a visitor would have seen, and why>" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

Name every changed file in `git add`. If nothing changed, write `Task 11: nothing to fix` in the ledger and make no commit.

---

## Going live

These steps change things outside the working tree. They run after the final review, and after the owner has chosen to merge the branch into `main`. The owner said yes to the DNS record on 2026-12-14. Push `main` by name; never `--all` or `--mirror`.

- [ ] **1. Turn GitHub Pages on, with a workflow as its source.**

Run: `gh api -X POST repos/momentmaker/ehlo/pages -f build_type=workflow`
Expected: a JSON answer with `"build_type":"workflow"`.

- [ ] **2. Push `main`.**

Run: `git push origin main`, then `gh run watch --exit-status $(gh run list --workflow=site.yml --limit 1 --json databaseId --jq '.[0].databaseId')`
Expected: both jobs of the "Site" workflow succeed. If `deploy` fails because Pages was not ready, run `gh workflow run site.yml` and watch again.

- [ ] **3. Give the site its domain.** GitHub then keeps the name for this repository, which is why this comes before the DNS record.

Run: `gh api -X PUT repos/momentmaker/ehlo/pages -f cname=ehlo.orchurate.com`
Expected: no error. `gh api repos/momentmaker/ehlo/pages --jq .cname` prints `ehlo.orchurate.com`.

- [ ] **4. Add the DNS record.**

With the Cloudflare tools, find the zone `orchurate.com` and create: type `CNAME`, name `ehlo`, target `momentmaker.github.io`, proxy off (DNS only), TTL automatic. The proxy must stay off, or GitHub cannot issue the certificate.
Expected: `dig +short ehlo.orchurate.com CNAME` prints `momentmaker.github.io.` within a few minutes. If the zone is not in the Cloudflare account the tools reach, stop and give the owner the record to add.

- [ ] **5. Wait for the certificate, then require HTTPS.**

Run: `gh api repos/momentmaker/ehlo/pages --jq '.https_certificate.state'` every few minutes until it prints `approved` (it can take up to an hour), then `gh api -X PUT repos/momentmaker/ehlo/pages -F https_enforced=true`.
Expected: `curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" http://ehlo.orchurate.com/` prints `301 https://ehlo.orchurate.com/`.

- [ ] **6. Check the live site.**

Run:

```bash
for path in / /guide/ /guide/cloudflare/ /privacy/ /sitemap.xml /robots.txt /share.png /assets/site.js; do printf '%s %s\n' "$(curl -s -o /dev/null -w '%{http_code}' "https://ehlo.orchurate.com$path")" "$path"; done
curl -s -o /dev/null -w '%{http_code}\n' https://ehlo.orchurate.com/no-such-page
```

Expected: `200` for each of the eight, then `404`. Open the home page in a browser with the console open: no message about the Content Security Policy.

- [ ] **7. Hand over to the owner.** The owner looks at the site on a phone and a desktop, opens it once without Do Not Track and sees the visit in Umami, and presses **Guide** in the extension's options (after reloading the extension from `dist/`) to see it open the site.

Still the owner's, and not part of this plan: a GitHub release with the zip, so that "Install from GitHub" leads to a download; the Chrome Web Store listing, whose address then goes into `storeUrl`.
