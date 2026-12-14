# ehlo Website, Part 2: The Site, Alive — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the live site to life: a compose window in the hero that really works and plays itself, a box that turns every example address into the visitor's own, a domain check that runs for real, and the eleven motion effects of the spec.

**Architecture:** The home page gains its own script and stylesheet (`/assets/home.js`, `/assets/home.css`); the other pages keep the small shared ones. The demo is a mock window around the extension's real parts, imported from `src/`: the From list, the entries, the marker beside Send, the countdown overlay, the signature block and the page notice. What the demo does is decided by a pure state machine, and every effect that needs arithmetic (where the envelope is, which sections it has passed, the frames of a flipping address, the path of the dot) is a pure function with unit tests. The DOM code around them only applies classes and runs Web Animations.

**Tech Stack:** TypeScript 6, esbuild, Vitest 5 with jsdom, CSS and the Web Animations API. No animation library, no new dependency.

**Spec:** `docs/superpowers/specs/2026-12-14-ehlo-website-design.md`, sections 6, 6.1, 7, 9, 10, 11 and 14. This is the second of the two plans in its section 15. The first is `docs/superpowers/plans/2026-12-14-ehlo-website-standing-still.md`, which is live.

## Decisions the spec leaves open

These need the owner's yes with the plan. Task 10 writes them into the spec.

1. **The demo window looks like Gmail in both themes:** light, as Gmail's compose window is, because the extension's own styles (`src/gmail/content.css`) are written for Gmail's page. On the dark theme it is a lit window on the desk.
2. **The message always gets underway.** The envelope of effect 3 sets off when a send completes, and also when the visitor scrolls past the hero before any send has completed. Otherwise a visitor who scrolls at once would never see the envelope, the postmarks or the arrival.
3. **The envelope's line needs a gutter.** On screens narrower than 1180 pixels there is no room beside the text, so the line and the envelope are left out and each section is stamped as it comes into view.
4. **The demo's message cannot be edited,** and its countdown is the extension's default of five seconds.
5. **Playing by itself never opens the From list and never takes the keyboard's focus.** It changes the address the way a choice would, and the list opens only for the visitor. The real overlay takes focus when it appears; while the demo plays itself, focus is put back where it was.
6. **Two events are counted by name:** "demo used", the first time a visitor touches the demo, and "domain checked", a press of the check button. The domain is never sent.
7. **One function moves inside the extension:** `lineLevel`, which turns a line of a domain check into the color of its chip, moves from `src/options/address-views.ts` to `src/status/health.ts` so that the site and the options page share it. The extension's behavior does not change.
8. **The paper grain is a file** (`/grain.svg`), because the policy does not allow a picture written into the stylesheet.
9. **Instructions for AI assistants are new,** asked for by the owner on 2026-12-14 after the spec was written. The site serves `/llms.txt` and `/llms-full.txt`, and the home page shows a prompt to give an assistant. Task 10 builds it and Task 11 adds it to the spec as section 17.
10. **The demo's first address is `ada@` the visitor's domain,** and the still picture from the first plan changes to match, so that the picture, the demo and the arriving message all name the same sender.

## Global Constraints

- American English everywhere. The repository is public: examples use `yourdomain.com`, `you@gmail.com`, `grace@example.org`, Ada Lovelace.
- No new dependency. `manifest.json` is not touched.
- What a visitor types reaches the page only as the return value of `readDomain`, which lets through nothing but lowercase letters, digits, hyphens and dots. It is kept in memory only: never stored, never put in the address bar, never sent to Umami.
- The policy stays as strict as it is, with one addition in Task 6: `https://dns.google` under `connect-src`. No inline `<script>`, `<style>`, `style="…"` or `on…` attribute in any markup. Setting a style from script through `element.style` or the Web Animations API is allowed by the policy and is how positions are set.
- Motion: only `transform` and `opacity` are animated. Nothing animates while it is off screen. No effect changes the page's layout. Decoration carries `aria-hidden="true"`. With `prefers-reduced-motion: reduce` every effect stands still in its finished state, as the spec's table says.
- The page stays usable without scripts: the still picture, the three records and every word remain, and a `<noscript>` line says what needs scripts.
- The home page transfers at most 250 KB, not counting Umami.
- Test first: write the test, run it, see it fail for the stated reason, then write the code. Styles are proven by looking, as their tasks say.
- Comments say why, never what. No commented-out code.
- Stage files by name. Never `git add -A` or `git add .`. Never `--no-verify`.
- Every commit message ends with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Run `npx prettier --write` on the files a task touched, then `npm run check`, before every commit.
- A push to `main` publishes the site. Nothing is pushed until "Going live".

## Review Focus

1. **A visitor who types something that is not a domain** into "Make it yours" or the checker: an address, a URL with a path, markup, a very long string, nothing at all. The page must keep `yourdomain.com`, say so plainly, and never put the typed text into the page. Pinned in Task 2.
2. **A visitor with reduced motion.** The demo must not play itself, nothing may move, and everything an effect would have revealed must already be there. Pinned in Tasks 5, 7 and 8, and looked at in Task 10.
3. **A visitor using the keyboard or a screen reader while the demo plays itself.** Focus must not move, the page must not scroll, and the first key pressed inside the window must stop the playing for good. Pinned in Tasks 4 and 5.
4. **The DNS service failing or answering nothing.** The checker must say that nothing was checked, in the options page's words, and must not show a domain as fine. Pinned in Task 6.
5. **A visitor who cancels, sends again, or changes the domain in the middle of a countdown.** The demo must never show a countdown without a window to cancel it in, and never count a send twice. Pinned in Tasks 3 and 4.

What no unit test can show, and Task 10 must: how each effect looks in motion, in both themes and at a phone width; that nothing stutters while scrolling; that the page weighs under 250 KB.

## File Structure

| File | Responsibility |
| --- | --- |
| `site/layout.ts`, `site/files.ts`, `scripts/site.mjs` | A page may name extra stylesheets and scripts; the build makes `home.css` and `home.js` |
| `site/client/home.ts` | The home page's entry: wires everything below |
| `site/client/motion.ts` | Whether motion is allowed; seeing an element come into view |
| `site/client/domain.ts` | Reading a typed domain, keeping it in memory, writing it into the page |
| `site/client/flip.ts` | The frames of an address flipping to another (effect 4) |
| `site/client/yours.ts` | The "Make it yours" box |
| `site/client/demo/cast.ts` | The demo's addresses and signatures for a domain |
| `site/client/demo/model.ts` | What the demo does: a pure state machine |
| `site/client/demo/view.ts` | The mock window around the extension's real parts |
| `site/client/demo/autoplay.ts` | The demo playing itself (effect 2) |
| `site/client/checker.ts` | The live domain check (section 7, effect 6) |
| `site/client/story.ts` | The envelope, its line, the postmarks and the arrival (effects 3, 5, 8) |
| `site/client/dot.ts` | The dot leaving the logo (effect 1) |
| `site/client/secret.ts` | Typing `ehlo` (effect 9) |
| `site/client/track.ts` | Counting an event by name |
| `site/llms.ts`, `site/client/copy.ts` | The instructions for AI assistants; the button that copies the prompt |
| `site/home.ts`, `site/privacy.ts`, `site/policy.ts` | The markup the scripts bring to life; the DNS service in the policy and the privacy page |
| `site/site.css`, `site/home.css` | Page turns, paper and ink for every page; the demo and the home page's effects |
| `site/static/grain.svg` | The paper grain |
| `src/status/health.ts`, `src/options/address-views.ts` | `lineLevel`, shared |

---

### Task 1: Room for the home page's own script and styles

**Files:**
- Create: `site/client/home.ts`, `site/client/motion.ts`, `site/home.css`
- Modify: `site/layout.ts`, `site/layout.test.ts`, `site/home.ts`, `site/home.test.ts`, `site/files.ts`, `scripts/site.mjs`

**Interfaces:**
- Consumes: `Page`, `layout` (plan 1).
- Produces:
  - `site/layout.ts`: `Page` gains `styles?: string[]` and `scripts?: string[]`, root-absolute paths loaded after the shared ones
  - `site/client/motion.ts`: `motionAllowed(view: Window): boolean`, `whenSeen(element: Element, seen: () => void): void` (once), `whileSeen(element: Element, change: (visible: boolean) => void): void`
  - The home page loads `/assets/home.css` and `/assets/home.js`. `home.css` is `src/gmail/content.css` followed by `site/home.css`.
  - `site.js`, which every page loads first, puts the class `alive` on `<html>` when motion is allowed and `still` when it is not. Styles that hide something until an effect reveals it are written under `.alive` only. `home.js` reads the class.

- [ ] **Step 1: Write the failing tests**

In `site/layout.test.ts`, add inside `describe('layout', …)`:

```ts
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
```

In `site/home.test.ts`, add inside `describe('homePage', …)`:

```ts
  it('brings its own stylesheet and script', () => {
    const page = homePage({ now: MOMENTS.before, manifest, site: COUNTED });
    expect(page.styles).toEqual(['/assets/home.css']);
    expect(page.scripts).toEqual(['/assets/home.js']);
  });
```

Run: `npx vitest run site/layout.test.ts site/home.test.ts`
Expected: FAIL: the type checker rejects `styles`, and both new tests fail.

- [ ] **Step 2: Let a page name extra files**

In `site/layout.ts`, add to `Page` after `body`:

```ts
  /** Root-absolute paths, loaded after the files every page shares. */
  styles?: string[];
  scripts?: string[];
```

In `layout`, add before the `return`:

```ts
  const styles = (page.styles ?? [])
    .map((href) => `<link rel="stylesheet" href="${escapeHtml(href)}">`)
    .join('\n');
  const scripts = (page.scripts ?? [])
    .map((src) => `<script defer src="${escapeHtml(src)}"></script>`)
    .join('\n');
```

and put `${styles}` on its own line after the `/assets/site.css` link, and `${scripts}` on its own line after the `/assets/site.js` script.

In `site/home.ts`, add to the object `homePage` returns, after `description,`:

```ts
    styles: ['/assets/home.css'],
    scripts: ['/assets/home.js'],
```

In `site/files.ts`, add `'/assets/home.css',` and `'/assets/home.js',` to `STATIC_PATHS` after `'/assets/site.js',`.

Run: `npx vitest run site/`
Expected: PASS.

- [ ] **Step 3: Write the entry, the motion helpers and the first styles**

`site/client/motion.ts`:

```ts
export function motionAllowed(view: Window): boolean {
  return !view.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Calls back once, the first time any part of the element is on screen.
export function whenSeen(element: Element, seen: () => void): void {
  const watcher = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    watcher.disconnect();
    seen();
  });
  watcher.observe(element);
}

// Calls back every time the element comes on screen or leaves it, so that nothing has to
// animate while nobody can see it.
export function whileSeen(element: Element, change: (visible: boolean) => void): void {
  new IntersectionObserver((entries) => {
    for (const entry of entries) change(entry.isIntersecting);
  }).observe(element);
}
```

In `site/client/main.ts`, add the import and, as the first statement after the imports:

```ts
import { motionAllowed } from './motion';

// Styles that hide something until an effect reveals it are written under .alive, so a page
// without scripts, and a visitor who asked for less motion, see everything from the start.
document.documentElement.classList.add(motionAllowed(window) ? 'alive' : 'still');
```

`site/client/home.ts`, which has nothing to do yet:

```ts
// The home page's own script. Task 2 gives it its first work.
export {};
```

`site/home.css`:

```css
/* The home page's own styles: the demo, the checker and the effects. The extension's styles
   for its parts (src/gmail/content.css) are put in front of this file by the build. */
```

- [ ] **Step 4: Build both files**

In `scripts/site.mjs`, change the second `build` call's `entryPoints` to:

```js
  entryPoints: { site: 'site/client/main.ts', home: 'site/client/home.ts' },
```

Add `readFile` use after the `cp` of `site/site.css`:

```js
const homeStyles = [await readFile('src/gmail/content.css', 'utf8'), await readFile('site/home.css', 'utf8')];
await writeFile(`${OUT}/assets/home.css`, homeStyles.join('\n'));
```

Run: `npm run site && wc -c dist-site/assets/home.js dist-site/assets/home.css`
Expected: `8 files written to dist-site/`; `home.js` under 300 bytes; `home.css` about the size of `src/gmail/content.css`.

- [ ] **Step 5: Format, check, commit**

```bash
npx prettier --write site scripts/site.mjs
npm run check
git add site/layout.ts site/layout.test.ts site/home.ts site/home.test.ts site/files.ts site/client/home.ts site/client/motion.ts site/home.css scripts/site.mjs
git commit -m "Give the home page a script and a stylesheet of its own" -m "The demo and the effects are for the home page only. The guide and the privacy page keep loading the two small files every page shares." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 2: Make it yours

**Files:**
- Create: `site/client/domain.ts`, `site/client/flip.ts`, `site/client/yours.ts`
- Test: `site/client/domain.test.ts`, `site/client/flip.test.ts`, `site/client/yours.test.ts`
- Modify: `site/home.ts`, `site/home.test.ts`, `site/client/home.ts`, `site/home.css`

**Interfaces:**
- Consumes: `motionAllowed` (Task 1).
- Produces:
  - `site/client/domain.ts`: `DEFAULT_DOMAIN = 'yourdomain.com'`; `readDomain(typed: string): string | null`; `interface DomainStore { get(): string; set(typed: string): boolean; onChange(listener: (domain: string) => void): void }` where `set` returns whether the text was a domain or empty, and an empty or invalid text means the default; `createDomainStore(): DomainStore`; `withDomain(template: string, domain: string): string`, which replaces every `%`
  - `site/client/flip.ts`: `flipFrames(from: string, to: string): string[]`
  - `site/client/yours.ts`: `connectYours(root: ParentNode, store: DomainStore, options: { animate: boolean }): void`
  - Markup: any element with `data-with-domain="you@%"` shows that template with the visitor's domain. `site/home.ts` exports nothing new; its private helper `yours(template)` writes such an element.

- [ ] **Step 1: Write the failing tests for reading a domain**

`site/client/domain.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createDomainStore, DEFAULT_DOMAIN, readDomain, withDomain } from './domain';

describe('readDomain', () => {
  it.each([
    ['example.org', 'example.org'],
    ['  Example.ORG  ', 'example.org'],
    ['mail.example.co.uk', 'mail.example.co.uk'],
    ['ada@example.org', 'example.org'],
    ['https://example.org/pricing?x=1#top', 'example.org'],
    ['example.org.', 'example.org'],
    ['xn--bcher-kva.example', 'xn--bcher-kva.example'],
  ])('reads %j as %j', (typed, domain) => {
    expect(readDomain(typed)).toBe(domain);
  });

  it.each([
    [''],
    ['   '],
    ['localhost'],
    ['example'],
    ['-bad.example.org'],
    ['bad-.example.org'],
    ['exa mple.org'],
    ['example..org'],
    ['<b>example.org</b>'],
    ['"><img src=x onerror=alert(1)>.org'],
    ['192.168.1.1'],
    ['bücher.example'],
    [`${'a'.repeat(64)}.example.org`],
    [`${'a.'.repeat(130)}org`],
  ])('does not take %j for a domain', (typed) => {
    expect(readDomain(typed)).toBeNull();
  });
});

describe('createDomainStore', () => {
  it('starts with the example domain', () => {
    expect(createDomainStore().get()).toBe(DEFAULT_DOMAIN);
  });

  it('takes a domain and tells whoever listens, once per change', () => {
    const store = createDomainStore();
    const heard: string[] = [];
    store.onChange((domain) => heard.push(domain));
    expect(store.set('example.org')).toBe(true);
    store.set('EXAMPLE.org');
    expect(store.get()).toBe('example.org');
    expect(heard).toEqual(['example.org']);
  });

  it('goes back to the example for an empty box, which is not a mistake', () => {
    const store = createDomainStore();
    store.set('example.org');
    expect(store.set('')).toBe(true);
    expect(store.get()).toBe(DEFAULT_DOMAIN);
  });

  it('goes back to the example for something that is not a domain, and says so', () => {
    const store = createDomainStore();
    store.set('example.org');
    expect(store.set('not a domain')).toBe(false);
    expect(store.get()).toBe(DEFAULT_DOMAIN);
  });
});

describe('withDomain', () => {
  it('puts the domain wherever the template asks for it', () => {
    expect(withDomain('ada@% (%)', 'example.org')).toBe('ada@example.org (example.org)');
  });
});
```

Run: `npx vitest run site/client/domain.test.ts`
Expected: FAIL with `Failed to resolve import "./domain"`.

- [ ] **Step 2: Write the domain module**

`site/client/domain.ts`:

```ts
export const DEFAULT_DOMAIN = 'yourdomain.com';

const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const LONGEST_NAME = 253;

// The only way typed text becomes part of the page. What comes out holds nothing but lowercase
// letters, digits, hyphens and dots, so it is safe wherever an address is written.
export function readDomain(typed: string): string | null {
  const name = typed
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/^[^@\s]*@/, '')
    .replace(/\.$/, '');
  const labels = name.split('.');
  if (name.length > LONGEST_NAME || labels.length < 2) return null;
  if (!labels.every((label) => LABEL.test(label))) return null;
  // All digits at the end is an IP address, not a name.
  return /^\d+$/.test(labels[labels.length - 1] ?? '') ? null : name;
}

export interface DomainStore {
  get(): string;
  // False when the text was neither empty nor a domain. The example domain is used either way.
  set(typed: string): boolean;
  onChange(listener: (domain: string) => void): void;
}

// Memory only: nothing here is stored, put in the address bar or sent anywhere.
export function createDomainStore(): DomainStore {
  let current = DEFAULT_DOMAIN;
  const listeners: ((domain: string) => void)[] = [];
  return {
    get: () => current,
    set(typed) {
      const read = readDomain(typed);
      const next = read ?? DEFAULT_DOMAIN;
      if (next !== current) {
        current = next;
        for (const listener of listeners) listener(current);
      }
      return read !== null || typed.trim() === '';
    },
    onChange(listener) {
      listeners.push(listener);
    },
  };
}

export function withDomain(template: string, domain: string): string {
  return template.replaceAll('%', domain);
}
```

Run: `npx vitest run site/client/domain.test.ts`
Expected: PASS, 26 tests.

- [ ] **Step 3: Write the failing test for the flipping letters**

`site/client/flip.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { flipFrames } from './flip';

describe('flipFrames', () => {
  it('ends on the new text', () => {
    const frames = flipFrames('you@yourdomain.com', 'you@example.org');
    expect(frames[frames.length - 1]).toBe('you@example.org');
  });

  it('has nothing to show when nothing changes', () => {
    expect(flipFrames('you@example.org', 'you@example.org')).toEqual([]);
  });

  it('leaves alone the letters both texts begin with', () => {
    for (const frame of flipFrames('you@yourdomain.com', 'you@example.org'))
      expect(frame.startsWith('you@')).toBe(true);
  });

  it('settles one letter at a time, from the left', () => {
    expect(flipFrames('ab', 'xy')).toEqual(['·b', 'x·', 'xy']);
  });

  it('never grows longer than the longer of the two texts', () => {
    for (const frame of flipFrames('a@b.co', 'a@a-much-longer-name.example'))
      expect(frame.length).toBeLessThanOrEqual('a@a-much-longer-name.example'.length);
  });
});
```

Run: `npx vitest run site/client/flip.test.ts`
Expected: FAIL with `Failed to resolve import "./flip"`.

- [ ] **Step 4: Write the frames**

`site/client/flip.ts`:

```ts
const PASSING = '·';

// A departures board: the letters arrive from the left, one per frame, with a passing mark on
// the letter that is turning.
export function flipFrames(from: string, to: string): string[] {
  if (from === to) return [];
  let same = 0;
  while (same < from.length && from[same] === to[same]) same += 1;
  const length = Math.max(from.length, to.length);
  const frames: string[] = [];
  for (let turning = same; turning < length; turning += 1)
    frames.push(`${to.slice(0, turning)}${PASSING}${from.slice(turning + 1)}`.slice(0, length));
  frames.push(to);
  return frames;
}
```

Run: `npx vitest run site/client/flip.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 5: Write the failing test for the box**

`site/client/yours.test.ts`:

```ts
// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { createDomainStore, type DomainStore } from './domain';
import { connectYours } from './yours';

let store: DomainStore;

function type(text: string): void {
  const box = document.querySelector<HTMLInputElement>('#your-domain');
  if (box === null) throw new Error('no box');
  box.value = text;
  box.dispatchEvent(new Event('input', { bubbles: true }));
}

const shown = () => [...document.querySelectorAll('[data-with-domain]')].map((el) => el.textContent);
const note = () => document.querySelector('.yours-note')?.textContent;

beforeEach(() => {
  document.body.innerHTML = `
    <p class="yours" hidden>
      <label for="your-domain">Make it yours</label>
      <input id="your-domain">
      <span class="yours-note" role="status"></span>
    </p>
    <code data-with-domain="you@%">you@yourdomain.com</code>
    <span data-with-domain="%">yourdomain.com</span>`;
  store = createDomainStore();
  connectYours(document.body, store, { animate: false });
});

describe('connectYours', () => {
  it('shows the box, which is of no use without scripts', () => {
    expect(document.querySelector<HTMLElement>('.yours')?.hidden).toBe(false);
  });

  it('writes a typed domain into every example address', () => {
    type('example.org');
    expect(shown()).toEqual(['you@example.org', 'example.org']);
    expect(note()).toBe('Showing example.org. It stays in this page.');
  });

  it('goes back to the example when the box is emptied, without complaint', () => {
    type('example.org');
    type('');
    expect(shown()).toEqual(['you@yourdomain.com', 'yourdomain.com']);
    expect(note()).toBe('');
  });

  it('keeps the example and says so when the text is not a domain', () => {
    type('<b>nope</b>');
    expect(shown()).toEqual(['you@yourdomain.com', 'yourdomain.com']);
    expect(note()).toBe('That does not look like a domain.');
    expect(document.querySelector('b')).toBeNull();
  });

  it('follows a change made elsewhere, such as in the checker', () => {
    store.set('example.org');
    expect(shown()).toEqual(['you@example.org', 'example.org']);
  });
});
```

Run: `npx vitest run site/client/yours.test.ts`
Expected: FAIL with `Failed to resolve import "./yours"`.

- [ ] **Step 6: Write the box**

`site/client/yours.ts`:

```ts
import { DEFAULT_DOMAIN, withDomain, type DomainStore } from './domain';
import { flipFrames } from './flip';

const FRAME_MS = 26;
const turning = new WeakMap<Element, number>();

function onScreen(element: Element): boolean {
  const box = element.getBoundingClientRect();
  return box.bottom > 0 && box.top < window.innerHeight;
}

// Effect 4. A text that is off screen, or changing again before it has settled, is written at
// once: nothing animates where nobody can see it.
function write(element: Element, text: string, animate: boolean): void {
  window.clearTimeout(turning.get(element));
  const frames = animate && onScreen(element) ? flipFrames(element.textContent ?? '', text) : [];
  if (frames.length === 0) {
    element.textContent = text;
    return;
  }
  const show = (index: number): void => {
    element.textContent = frames[index] ?? text;
    if (index < frames.length - 1)
      turning.set(
        element,
        window.setTimeout(() => show(index + 1), FRAME_MS),
      );
  };
  show(0);
}

export function connectYours(
  root: ParentNode,
  store: DomainStore,
  options: { animate: boolean },
): void {
  const row = root.querySelector<HTMLElement>('.yours');
  const box = root.querySelector<HTMLInputElement>('#your-domain');
  const note = root.querySelector<HTMLElement>('.yours-note');
  if (row === null || box === null || note === null) return;
  row.hidden = false;

  store.onChange((domain) => {
    for (const element of root.querySelectorAll('[data-with-domain]'))
      write(element, withDomain(element.getAttribute('data-with-domain') ?? '', domain), options.animate);
  });

  box.addEventListener('input', () => {
    const understood = store.set(box.value);
    const domain = store.get();
    if (!understood) note.textContent = 'That does not look like a domain.';
    else note.textContent = domain === DEFAULT_DOMAIN ? '' : `Showing ${domain}. It stays in this page.`;
  });
}
```

Run: `npx vitest run site/client/yours.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 7: Put the box and the marked addresses into the home page, test first**

In `site/home.test.ts`, add inside `describe('homePage', …)`:

```ts
  it('has the box for a domain, hidden until scripts can use it', () => {
    const row = home().querySelector<HTMLElement>('#top .yours');
    expect(row?.hasAttribute('hidden')).toBe(true);
    expect(row?.querySelector('label')?.textContent).toBe('Make it yours');
    expect(row?.querySelector('input')?.getAttribute('placeholder')).toBe('yourdomain.com');
  });

  it('marks every example address, so the box can change them', () => {
    const doc = home();
    const marked = [...doc.querySelectorAll('[data-with-domain]')];
    expect(marked.length).toBeGreaterThanOrEqual(3);
    for (const element of marked)
      expect(element.textContent).toBe(
        (element.getAttribute('data-with-domain') ?? '').replaceAll('%', 'yourdomain.com'),
      );
    const unmarked = [...doc.querySelectorAll('main *, section *')].filter(
      (element) =>
        element.children.length === 0 &&
        (element.textContent ?? '').includes('yourdomain.com') &&
        !element.hasAttribute('data-with-domain'),
    );
    expect(unmarked.map((element) => element.outerHTML)).toEqual([]);
  });
```

Run: `npx vitest run site/home.test.ts`
Expected: FAIL: no `.yours`, no marked element.

In `site/home.ts`, add the helper above `COMPOSE`, and remove the `EXAMPLE` constant:

```ts
// An example address the "Make it yours" box can rewrite. The % is where the domain goes.
function yours(template: string, tag = 'span'): string {
  return `<${tag} data-with-domain="${template}">${template.replaceAll('%', 'yourdomain.com')}</${tag}>`;
}
```

Then:

- In `COMPOSE`, write the address in the From row as `Ada Lovelace &lt;${yours('ada@%')}&gt;`, the last line of the signature as `${yours('%')}`, and the marker as `as ${yours('ada@%')}`. In the picture's `aria-label`, write `ada@yourdomain.com` in both places (its words stay fixed: Task 4 replaces the picture for anyone with scripts). In `site/home.test.ts`, change "describes the picture of the compose window…" to expect `ada@yourdomain.com`.
- In `changing`, use `${yours('you@%', 'code')}` where `EXAMPLE` was, in all three texts.
- In `hero`, add after the `actions` paragraph:

```ts
<p class="yours" hidden><label for="your-domain">Make it yours</label><input id="your-domain" type="text" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="253" placeholder="yourdomain.com"><span class="yours-note muted" role="status"></span></p>
```

Run: `npx vitest run site/`
Expected: PASS. If "marks every example address" names an element, wrap its address with `yours(…)`.

- [ ] **Step 8: Wire it and style it**

Make `site/client/home.ts` read:

```ts
import { createDomainStore } from './domain';
import { connectYours } from './yours';

// Set by the script every page loads before this one.
const alive = document.documentElement.classList.contains('alive');

const domain = createDomainStore();
connectYours(document, domain, { animate: alive });
```

Append to `site/home.css`:

```css
.yours {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  align-items: center;
  margin-top: 20px;
  font-size: 14px;
}

.yours label {
  color: var(--quiet);
}

.yours input {
  width: 13em;
  padding: 7px 10px;
  border: 1px solid var(--field-line);
  border-radius: 7px;
  background: var(--card);
  color: var(--ink);
  font: 14px var(--mono);
}

.yours-note {
  flex-basis: 100%;
  min-height: 1.4em;
  font-size: 13px;
}

[data-with-domain] {
  font-variant-ligatures: none;
}
```

Run: `npm run site`, open the home page (`npm run site:serve` in the background), type a domain into the box in a real browser or with the browser tools, and look: every example address changes, letter by letter when motion is allowed and at once with reduced motion; the address bar does not change.

- [ ] **Step 9: Format, check, commit**

```bash
npx prettier --write site
npm run check
git add site/client/domain.ts site/client/domain.test.ts site/client/flip.ts site/client/flip.test.ts site/client/yours.ts site/client/yours.test.ts site/client/home.ts site/home.ts site/home.test.ts site/home.css
git commit -m "Let a visitor see the page with their own domain" -m "Whatever is typed passes through one function that lets through nothing but a domain name, and it lives in the page's memory only." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 3: What the demo does

**Files:**
- Create: `site/client/demo/cast.ts`, `site/client/demo/model.ts`
- Test: `site/client/demo/cast.test.ts`, `site/client/demo/model.test.ts`

**Interfaces:**
- Consumes: `buildFromEntries`, `FromEntry` from `src/send/from-entries.ts`; `ComposeIdentity` from `src/types.ts`.
- Produces:
  - `site/client/demo/cast.ts`: `interface Cast { gmailAccount: string; identities: ComposeIdentity[]; gmailSignature: string; entries: FromEntry[] }`, `demoCast(domain: string, now: number): Cast`. `entries[0]` is the Gmail address; `entries[1]` and `entries[2]` are the two ehlo addresses, in the order of `identities`.
  - `site/client/demo/model.ts`: `UNDO_SECONDS = 5`; `type Phase = 'writing' | 'counting' | 'sent'`; `interface DemoState { selected: number; phase: Phase; remaining: number; sends: number }`; `type DemoEvent = { type: 'choose'; index: number } | { type: 'send' } | { type: 'tick' } | { type: 'cancel' } | { type: 'again' }`; `startState(): DemoState`; `step(state: DemoState, event: DemoEvent): DemoState`. Entry 0 is sent by Gmail at once; the others count down first.

- [ ] **Step 1: Write the failing tests**

`site/client/demo/cast.test.ts`:

```ts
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
    for (const html of [cast.gmailSignature, ...cast.identities.map((one) => one.signatureHtml ?? '')])
      expect(cleanSignature(html)).toBe(html);
  });

  it('is the same after January, when Gmail’s own extra addresses are gone', () => {
    expect(demoCast('example.org', Date.UTC(2027, 5, 1)).entries).toEqual(cast.entries);
  });
});
```

`site/client/demo/model.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { startState, step, UNDO_SECONDS, type DemoEvent, type DemoState } from './model';

function after(...events: DemoEvent[]): DemoState {
  return events.reduce(step, startState());
}

const TICKS: DemoEvent[] = Array.from({ length: UNDO_SECONDS }, () => ({ type: 'tick' }));

describe('the demo', () => {
  it('opens on the first of the visitor’s own addresses, with a message being written', () => {
    expect(startState()).toEqual({ selected: 1, phase: 'writing', remaining: 0, sends: 0 });
  });

  it('lets another address be chosen', () => {
    expect(after({ type: 'choose', index: 2 }).selected).toBe(2);
  });

  it('counts down before sending from one of your own addresses', () => {
    expect(after({ type: 'send' })).toMatchObject({ phase: 'counting', remaining: UNDO_SECONDS });
    expect(after({ type: 'send' }, { type: 'tick' }).remaining).toBe(UNDO_SECONDS - 1);
  });

  it('sends when the countdown ends, and counts the send once', () => {
    expect(after({ type: 'send' }, ...TICKS)).toMatchObject({ phase: 'sent', sends: 1 });
    expect(after({ type: 'send' }, ...TICKS, { type: 'tick' }).sends).toBe(1);
  });

  it('goes back to the message when the send is canceled', () => {
    expect(after({ type: 'send' }, { type: 'tick' }, { type: 'cancel' })).toMatchObject({
      phase: 'writing',
      remaining: 0,
      sends: 0,
    });
  });

  it('lets Gmail send from the Gmail address at once, as it always has', () => {
    expect(after({ type: 'choose', index: 0 }, { type: 'send' })).toMatchObject({
      phase: 'sent',
      sends: 1,
    });
  });

  it('starts over with the same address after "Send again"', () => {
    expect(after({ type: 'choose', index: 2 }, { type: 'send' }, ...TICKS, { type: 'again' })).toEqual({
      selected: 2,
      phase: 'writing',
      remaining: 0,
      sends: 1,
    });
  });

  it.each<[string, DemoEvent[], DemoEvent]>([
    ['a choice during the countdown', [{ type: 'send' }], { type: 'choose', index: 2 }],
    ['a second press on Send', [{ type: 'send' }], { type: 'send' }],
    ['a tick while writing', [], { type: 'tick' }],
    ['a cancel while writing', [], { type: 'cancel' }],
    ['a cancel after the message has gone', [{ type: 'send' }, ...TICKS], { type: 'cancel' }],
    ['"Send again" before anything was sent', [], { type: 'again' }],
    ['a choice that is not on the list', [], { type: 'choose', index: 7 }],
  ])('ignores %s', (_what, before, event) => {
    const state = after(...before);
    expect(step(state, event)).toEqual(state);
  });
});
```

Run: `npx vitest run site/client/demo/`
Expected: FAIL, both with `Failed to resolve import`.

- [ ] **Step 2: Write the cast and the model**

`site/client/demo/cast.ts`:

```ts
import { buildFromEntries, type FromEntry } from '../../../src/send/from-entries';
import type { ComposeIdentity } from '../../../src/types';

export interface Cast {
  gmailAccount: string;
  identities: ComposeIdentity[];
  gmailSignature: string;
  entries: FromEntry[];
}

const GMAIL_ACCOUNT = 'you@gmail.com';

function identity(
  id: string,
  address: string,
  displayName: string,
  color: string,
  signatureHtml: string,
): ComposeIdentity {
  return {
    id,
    gmailAccount: GMAIL_ACCOUNT,
    address,
    displayName,
    replyTo: null,
    isDefault: id === 'ada',
    connectionId: 'demo',
    color,
    signatureHtml,
    providerLabel: 'Resend',
    ready: true,
  };
}

// The domain comes from readDomain, so it holds nothing that could be markup.
export function demoCast(domain: string, now: number): Cast {
  const identities = [
    identity(
      'ada',
      `ada@${domain}`,
      'Ada Lovelace',
      '#ff5a36',
      `<div><b>Ada Lovelace</b><br>${domain}</div>`,
    ),
    identity(
      'engines',
      `hello@${domain}`,
      'Analytical Engines',
      '#188038',
      `<div><b>Analytical Engines</b><br>Numbers, woven.<br>hello@${domain}</div>`,
    ),
  ];
  return {
    gmailAccount: GMAIL_ACCOUNT,
    identities,
    gmailSignature: '<div>Ada<br>Sent from Gmail</div>',
    entries: buildFromEntries({
      gmailAccount: GMAIL_ACCOUNT,
      identities,
      gmailAliases: [{ address: GMAIL_ACCOUNT, name: 'Ada Lovelace' }],
      now,
    }),
  };
}
```

`site/client/demo/model.ts`:

```ts
export const UNDO_SECONDS = 5;

const GMAIL = 0;
const ENTRIES = 3;

export type Phase = 'writing' | 'counting' | 'sent';

export interface DemoState {
  // Which From entry is chosen. An index, so that it survives a change of domain.
  selected: number;
  phase: Phase;
  remaining: number;
  sends: number;
}

export type DemoEvent =
  | { type: 'choose'; index: number }
  | { type: 'send' }
  | { type: 'tick' }
  | { type: 'cancel' }
  | { type: 'again' };

export function startState(): DemoState {
  return { selected: 1, phase: 'writing', remaining: 0, sends: 0 };
}

function sent(state: DemoState): DemoState {
  return { ...state, phase: 'sent', remaining: 0, sends: state.sends + 1 };
}

export function step(state: DemoState, event: DemoEvent): DemoState {
  if (state.phase === 'writing') {
    if (event.type === 'choose' && event.index >= 0 && event.index < ENTRIES)
      return { ...state, selected: event.index };
    if (event.type === 'send')
      return state.selected === GMAIL
        ? sent(state)
        : { ...state, phase: 'counting', remaining: UNDO_SECONDS };
    return state;
  }
  if (state.phase === 'counting') {
    if (event.type === 'cancel') return { ...state, phase: 'writing', remaining: 0 };
    if (event.type === 'tick')
      return state.remaining > 1 ? { ...state, remaining: state.remaining - 1 } : sent(state);
    return state;
  }
  return event.type === 'again' ? { ...state, phase: 'writing' } : state;
}
```

- [ ] **Step 3: Run the tests to see them pass**

Run: `npx vitest run site/client/demo/`
Expected: PASS, 4 and 14 tests. If "writes signatures the extension's cleaner leaves as they are" fails, the cleaner writes the same markup differently (for example `<br>` or the order of attributes): change the signature strings in `cast.ts` to exactly what `cleanSignature` returns, and record a ruling.

- [ ] **Step 4: Format, check, commit**

```bash
npx prettier --write site
npm run check
git add site/client/demo/cast.ts site/client/demo/cast.test.ts site/client/demo/model.ts site/client/demo/model.test.ts
git commit -m "Decide what the demo does, apart from how it looks" -m "A small state machine answers every press, tick and cancel, so the rules of the demo are tested without a page. Its From entries are built by the extension's own function." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 4: The demo window

**Files:**
- Create: `site/client/demo/view.ts`, `site/client/track.ts`
- Test: `site/client/demo/view.test.ts`
- Modify: `site/client/home.ts`, `site/home.ts`, `site/home.test.ts`, `site/policy.ts`, `site/home.css`

**Interfaces:**
- Consumes: `demoCast`, `Cast` (Task 3); `startState`, `step`, `UNDO_SECONDS`, `DemoEvent`, `DemoState` (Task 3); `DomainStore` (Task 2); from the extension: `createFromMenu` (`src/gmail/from-menu.ts`), `createSendingChip` (`src/gmail/sending-chip.ts`), `createOverlay` (`src/gmail/compose-ui.ts`), `createPageBanner` (`src/gmail/page-banner.ts`), `createSignatureBlock` (`src/gmail/signature-block.ts`), `signatureFragment` (`src/signature/clean-signature.ts`), `startCountdown` (`src/send/countdown.ts`), `el` (`src/ui/dom.ts`).
- Produces:
  - `site/client/demo/view.ts`: `type By = 'visitor' | 'play'`; `interface DemoDeps { now(): number; countdown: typeof startCountdown; onUsed(): void; onSent(): void }`; `interface Demo { dispatch(event: DemoEvent, by: By): void; setDomain(domain: string): void; state(): DemoState }`; `createDemo(mount: HTMLElement, domain: string, deps: DemoDeps): Demo`. `mount` is the still picture's `.compose-window`, whose contents the demo replaces.
  - `site/client/track.ts`: `track(name: VisitEvent): void`
  - `site/policy.ts`: `VisitEvent` gains `'demo used'` and `'domain checked'`
  - The figure's caption reads "A demo. Nothing is sent." once the demo is in place.

- [ ] **Step 1: Write the failing test**

`site/client/demo/view.test.ts`:

```ts
// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { startCountdown } from '../../../src/send/countdown';
import { UNDO_SECONDS } from './model';
import { createDemo, type Demo } from './view';

let demo: Demo;
let mount: HTMLElement;
let used: number;
let sent: number;
let running: { tick(): void; canceled: boolean } | null;

const countdown: typeof startCountdown = (seconds, onTick, onDone) => {
  let remaining = seconds;
  const mine = {
    canceled: false,
    tick() {
      remaining -= 1;
      if (remaining > 0) onTick(remaining);
      else onDone();
    },
  };
  running = mine;
  return {
    cancel() {
      mine.canceled = true;
    },
  };
};

const text = (selector: string) => document.querySelector(selector)?.textContent ?? null;
const press = (selector: string) => document.querySelector<HTMLElement>(selector)?.click();
const finishCountdown = () => {
  for (let second = 0; second < UNDO_SECONDS; second += 1) running?.tick();
};

beforeEach(() => {
  document.body.innerHTML =
    '<button id="elsewhere">Elsewhere</button><div class="compose-window" role="img" aria-label="A picture">still</div>';
  mount = document.querySelector<HTMLElement>('.compose-window') ?? document.body;
  used = 0;
  sent = 0;
  running = null;
  demo = createDemo(mount, 'example.org', {
    now: () => Date.UTC(2026, 11, 14),
    countdown,
    onUsed: () => (used += 1),
    onSent: () => (sent += 1),
  });
});

describe('createDemo', () => {
  it('takes the place of the picture, as something that can be used', () => {
    expect(mount.textContent).not.toContain('still');
    expect(mount.getAttribute('role')).toBe('group');
    expect(mount.getAttribute('aria-label')).toBe('A compose window you can try');
  });

  it('offers three addresses in From, two of them on the visitor’s domain', () => {
    press('.ehlo-from-button');
    expect([...document.querySelectorAll('.ehlo-from-option')].map((option) => option.textContent)).toEqual([
      'Ada Lovelace <you@gmail.com>Gmail',
      'Ada Lovelace <ada@example.org>ehlo · Resend',
      'Analytical Engines <hello@example.org>ehlo · Resend',
    ]);
  });

  it('opens on the first of your own addresses, marked beside Send', () => {
    expect(text('.ehlo-from-text')).toBe('Ada Lovelace <ada@example.org>');
    expect(text('.ehlo-chip-text')).toBe('as ada@example.org');
    expect(text('.demo-body')).toContain('Ada Lovelace');
  });

  it('swaps the signature with the address, and puts Gmail’s back for the Gmail address', () => {
    demo.dispatch({ type: 'choose', index: 2 }, 'visitor');
    expect(text('.demo-body')).toContain('Numbers, woven.');
    expect(text('.demo-body')).not.toContain('Sent from Gmail');
    demo.dispatch({ type: 'choose', index: 0 }, 'visitor');
    expect(text('.demo-body')).toContain('Sent from Gmail');
    expect(text('.demo-body')).not.toContain('Numbers, woven.');
    expect(document.querySelector('.ehlo-chip')).toBeNull();
  });

  it('follows a choice made in the real From list', () => {
    press('.ehlo-from-button');
    document.querySelectorAll<HTMLElement>('.ehlo-from-option')[2]?.click();
    expect(demo.state().selected).toBe(2);
    expect(text('.ehlo-chip-text')).toBe('as hello@example.org');
  });

  it('counts down after Send, and Cancel goes back to the message', () => {
    press('.compose-send');
    expect(text('.ehlo-overlay-text')).toBe(`Sending as ada@example.org in ${UNDO_SECONDS}s`);
    running?.tick();
    expect(text('.ehlo-overlay-text')).toBe(`Sending as ada@example.org in ${UNDO_SECONDS - 1}s`);
    press('.ehlo-overlay .ehlo-button-primary');
    expect(document.querySelector('.ehlo-overlay')).toBeNull();
    expect(running?.canceled).toBe(true);
    expect(sent).toBe(0);
  });

  it('cancels with the Escape key too', () => {
    press('.compose-send');
    mount.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(document.querySelector('.ehlo-overlay')).toBeNull();
    expect(demo.state().phase).toBe('writing');
  });

  it('says the message has gone, once, and offers to send again', () => {
    press('.compose-send');
    finishCountdown();
    expect(text('.ehlo-banner-text')).toBe('Sent as ada@example.org.');
    expect(sent).toBe(1);
    const again = [...document.querySelectorAll<HTMLElement>('.ehlo-banner button')].find(
      (button) => button.textContent === 'Send again',
    );
    again?.click();
    expect(document.querySelector('.ehlo-banner')).toBeNull();
    expect(demo.state().phase).toBe('writing');
  });

  it('says Gmail sent it when the Gmail address was chosen', () => {
    demo.dispatch({ type: 'choose', index: 0 }, 'visitor');
    press('.compose-send');
    expect(text('.ehlo-banner-text')).toBe('Gmail sent this one itself, as before.');
  });

  it('tells the page the first time a visitor uses it, and not when it plays itself', () => {
    demo.dispatch({ type: 'choose', index: 2 }, 'play');
    expect(used).toBe(0);
    press('.compose-send');
    press('.ehlo-overlay .ehlo-button-primary');
    expect(used).toBe(1);
  });

  it('leaves the keyboard where it was while it plays itself', () => {
    const elsewhere = document.querySelector<HTMLElement>('#elsewhere');
    elsewhere?.focus();
    demo.dispatch({ type: 'send' }, 'play');
    expect(document.activeElement).toBe(elsewhere);
  });

  it('takes a new domain: same choice, new addresses, and no countdown left running', () => {
    demo.dispatch({ type: 'choose', index: 2 }, 'visitor');
    press('.compose-send');
    demo.setDomain('example.net');
    expect(document.querySelector('.ehlo-overlay')).toBeNull();
    expect(running?.canceled).toBe(true);
    expect(demo.state()).toMatchObject({ selected: 2, phase: 'writing' });
    expect(text('.ehlo-chip-text')).toBe('as hello@example.net');
    expect(text('.demo-body')).toContain('hello@example.net');
  });
});
```

Run: `npx vitest run site/client/demo/view.test.ts`
Expected: FAIL with `Failed to resolve import "./view"`.

- [ ] **Step 2: Write the window**

`site/client/demo/view.ts`:

```ts
import { createOverlay } from '../../../src/gmail/compose-ui';
import { createFromMenu } from '../../../src/gmail/from-menu';
import { createPageBanner } from '../../../src/gmail/page-banner';
import { createSendingChip } from '../../../src/gmail/sending-chip';
import { createSignatureBlock, type SignatureBlock } from '../../../src/gmail/signature-block';
import type { Countdown, startCountdown } from '../../../src/send/countdown';
import { signatureFragment } from '../../../src/signature/clean-signature';
import { el } from '../../../src/ui/dom';
import { demoCast, type Cast } from './cast';
import { startState, step, UNDO_SECONDS, type DemoEvent, type DemoState } from './model';

export type By = 'visitor' | 'play';

export interface DemoDeps {
  now(): number;
  countdown: typeof startCountdown;
  // The first time a visitor, not the demo itself, does something.
  onUsed(): void;
  // A message has gone, by whoever's hand.
  onSent(): void;
}

export interface Demo {
  dispatch(event: DemoEvent, by: By): void;
  setDomain(domain: string): void;
  state(): DemoState;
}

function row(label: string, value: string): HTMLElement {
  return el('div', { class: 'compose-row' }, [el('span', { class: 'compose-label', text: label }), value]);
}

// A mock window around the extension's real parts: the From list, the marker beside Send, the
// countdown, the signature block and the notice are the ones that run in Gmail.
export function createDemo(mount: HTMLElement, domain: string, deps: DemoDeps): Demo {
  const doc = mount.ownerDocument;
  const menu = createFromMenu(doc);
  const chip = createSendingChip(mount);
  const overlay = createOverlay(mount);
  const banner = createPageBanner(doc);
  const body = el('div', { class: 'demo-body' });
  const send = el('div', {
    class: 'compose-send',
    text: 'Send',
    attrs: { role: 'button', tabindex: '0' },
  });
  // The marker finds its place by the shape of Gmail's own toolbar, so the mock has that shape.
  const foot = el('div', { class: 'compose-foot IZ' }, [el('div', { class: 'Up' }, [el('div', {}, [send])])]);

  mount.setAttribute('role', 'group');
  mount.setAttribute('aria-label', 'A compose window you can try');
  mount.classList.add('demo');
  mount.replaceChildren(
    el('div', { class: 'compose-title', text: 'New Message' }),
    el('div', { class: 'compose-row' }, [
      el('span', { class: 'compose-label', text: 'From' }),
      menu.element,
    ]),
    row('To', 'grace@example.org'),
    row('Subject', 'Friday'),
    body,
    foot,
  );

  let state = startState();
  let cast: Cast = demoCast(domain, deps.now());
  let signature: SignatureBlock;
  let timer: Countdown | null = null;
  let used = false;
  let noticeKey: string | null = null;

  function writeMessage(): void {
    const gmails = el('div', {
      class: 'gmail_signature',
      attrs: { 'data-smartmail': 'gmail_signature' },
    });
    gmails.append(signatureFragment(cast.gmailSignature, doc));
    body.replaceChildren(el('div', { text: 'See you then.' }), el('div', {}, [el('br')]), gmails);
    signature = createSignatureBlock({
      body: () => body,
      gmailFrom: () => cast.gmailAccount,
      onGmailSignature: () => undefined,
      now: deps.now,
    });
    signature.know({
      ehlo: cast.identities.map((one) => one.signatureHtml ?? ''),
      gmail: [cast.gmailSignature],
    });
  }

  function showNotice(): void {
    const entry = cast.entries[state.selected];
    const key = `sent-${state.sends}`;
    if (noticeKey === key) return;
    noticeKey = key;
    const again = (): void => dispatch({ type: 'again' }, 'visitor');
    banner.show(
      key,
      entry.route === 'ehlo' ? `Sent as ${entry.address}.` : 'Gmail sent this one itself, as before.',
      {
        kind: 'done',
        emphasis: [entry.address],
        actions: [{ label: 'Send again', run: again }],
        onDismiss: again,
        ...(entry.color === null ? {} : { color: entry.color }),
      },
    );
  }

  function hideNotice(): void {
    if (noticeKey !== null) banner.hide(noticeKey);
    noticeKey = null;
  }

  function render(): void {
    const entry = cast.entries[state.selected];
    const identity = cast.identities.find((one) => one.address === entry.address);
    menu.update(cast.entries, entry.address, {
      onChange: (address) =>
        dispatch(
          { type: 'choose', index: cast.entries.findIndex((one) => one.address === address) },
          'visitor',
        ),
      onSetup: () => undefined,
    });
    signature.set(identity?.signatureHtml ?? null);
    if (identity)
      chip.show({
        address: identity.address,
        name: identity.displayName,
        via: identity.providerLabel,
        color: identity.color,
      });
    else chip.hide();
    send.setAttribute('aria-disabled', String(state.phase !== 'writing'));

    if (state.phase === 'counting')
      overlay.show({
        text: `Sending as ${entry.address} in ${state.remaining}s`,
        countdown: { total: UNDO_SECONDS, remaining: state.remaining },
        onCancel: () => dispatch({ type: 'cancel' }, 'visitor'),
        ...(entry.color === null ? {} : { color: entry.color }),
      });
    else overlay.hide();

    if (state.phase === 'sent') showNotice();
    else hideNotice();
  }

  function dispatch(event: DemoEvent, by: By): void {
    const before = state;
    const next = step(before, event);
    if (next === before) return;
    if (by === 'visitor' && !used) {
      used = true;
      deps.onUsed();
    }
    state = next;

    const tick = (): void => dispatch({ type: 'tick' }, by);
    if (before.phase !== 'counting' && next.phase === 'counting')
      timer = deps.countdown(UNDO_SECONDS, tick, tick);
    if (before.phase === 'counting' && next.phase !== 'counting') {
      timer?.cancel();
      timer = null;
    }

    const focused = doc.activeElement;
    render();
    // The real overlay takes the keyboard's focus when it appears. While the demo plays itself
    // that would pull a reader away from wherever they are, so focus goes back.
    if (by === 'play' && focused instanceof HTMLElement && doc.activeElement !== focused)
      focused.focus({ preventScroll: true });
    // The overlay took the focus with it when it left. A visitor gets it back on Send.
    if (by === 'visitor' && before.phase === 'counting' && next.phase !== 'counting') send.focus();
    if (next.sends > before.sends) deps.onSent();
  }

  send.addEventListener('click', () => dispatch({ type: 'send' }, 'visitor'));
  send.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    dispatch({ type: 'send' }, 'visitor');
  });

  writeMessage();
  render();

  return {
    dispatch,
    setDomain(next) {
      timer?.cancel();
      timer = null;
      // A countdown or a notice names an address that no longer exists.
      state = { ...state, phase: 'writing', remaining: 0 };
      cast = demoCast(next, deps.now());
      writeMessage();
      render();
    },
    state: () => state,
  };
}
```

Run: `npx vitest run site/client/demo/view.test.ts`
Expected: PASS, 12 tests. Two places may need a ruling, each decided by reading the extension's module and never by changing it: how the real signature block treats a message that opens with Gmail's signature (`src/gmail/signature-block.ts`), and the exact text of a From option.

- [ ] **Step 3: Count the first use, and put the demo on the page**

In `site/policy.ts`, change `VisitEvent` to:

```ts
export type VisitEvent = 'install pressed' | 'guide opened' | 'demo used' | 'domain checked';
```

`site/client/track.ts`:

```ts
import type { VisitEvent } from '../policy';

declare global {
  interface Window {
    // Set by the Umami script, when the site loads it and it is allowed to run.
    umami?: { track(name: string): void };
  }
}

// For a name read from the page's own markup (data-count).
export function trackByName(name: string): void {
  window.umami?.track(name);
}

// By name only. Nothing a visitor typed is ever passed here.
export function track(name: VisitEvent): void {
  trackByName(name);
}
```

In `site/client/main.ts`, delete the `declare global` block, import `trackByName` from `./track`, and write the last line as `countPresses(document.body, trackByName);`.

In `site/client/home.ts`, add:

```ts
import { startCountdown } from '../../src/send/countdown';
import { createDemo } from './demo/view';
import { track } from './track';

const picture = document.querySelector<HTMLElement>('.compose-window');
const caption = document.querySelector<HTMLElement>('.compose figcaption');
if (picture !== null) {
  const demo = createDemo(picture, domain.get(), {
    now: () => Date.now(),
    countdown: startCountdown,
    onUsed: () => track('demo used'),
    onSent: () => undefined,
  });
  domain.onChange((next) => demo.setDomain(next));
  if (caption !== null) caption.textContent = 'A demo. Nothing is sent.';
}
```

In `site/home.ts`, add inside the `<figure class="compose">`, after the `figcaption`:

```ts
<noscript><p class="muted">With scripts on, this picture is a demo you can try.</p></noscript>
```

and add to `site/home.test.ts`:

```ts
  it('says what the picture becomes with scripts', () => {
    expect(home().querySelector('#top noscript')?.textContent).toContain('a demo you can try');
  });
```

- [ ] **Step 4: Style the window**

Append to `site/home.css`:

```css
/* Gmail's compose window is light whatever the system's theme, and the extension's parts are
   styled for it. */
.demo {
  position: relative;
  overflow: visible;
  border-color: #e0ddd6;
  background: #ffffff;
  color: #202124;
  color-scheme: light;
}

.demo .compose-title {
  border-radius: 13px 13px 0 0;
  background: #1c1b19;
  color: #ffffff;
}

.demo .compose-row,
.demo .compose-foot {
  border-color: #eceae4;
}

.demo .compose-label {
  color: #5f6368;
}

.demo-body {
  min-height: 150px;
  padding: 16px;
  font-size: 14px;
}

.demo-body .gmail_signature {
  color: #5f6368;
  font-size: 13px;
}

.demo .compose-foot {
  border-radius: 0 0 13px 13px;
}

.demo .compose-send {
  cursor: pointer;
  user-select: none;
}

.demo .compose-send:focus-visible {
  outline: 2px solid #0b57d0;
  outline-offset: 3px;
}

.demo .compose-send[aria-disabled='true'] {
  opacity: 0.5;
  cursor: default;
}

.demo .ehlo-overlay {
  border-radius: 13px;
}

/* On a narrow screen the notice sits above the bottom edge instead of Gmail's place for it. */
@media (max-width: 640px) {
  .ehlo-banners {
    bottom: 16px;
    left: 16px;
    width: calc(100vw - 32px);
  }
}
```

- [ ] **Step 5: Build and try it**

Run: `npm run site` and, with the local server running, open `http://localhost:4173/` in a browser.
Expected, by hand or with the browser tools:

- From opens a list of three addresses; choosing one changes the marker beside Send and the signature in the message.
- Send shows "Sending as … in 5s" over the window with a draining line; Cancel and the Escape key stop it; left alone it ends in a notice at the lower left, "Sent as …", with "Send again".
- Typing a domain into "Make it yours" changes the addresses in the list, the marker and the signatures.
- The console shows no Content Security Policy message.
- With the keyboard alone: Tab reaches From and Send, the arrow keys move in the list, Enter chooses and sends.

Fix what is off in `site/home.css`. A fault in a real part is recorded as a ruling and worked around in the mock, not changed in `src/`.

- [ ] **Step 6: Format, check, commit**

```bash
npx prettier --write site
npm run check
git add site/client/demo/view.ts site/client/demo/view.test.ts site/client/track.ts site/client/main.ts site/client/home.ts site/home.ts site/home.test.ts site/policy.ts site/home.css
git commit -m "Put a compose window that works into the hero" -m "The window is a mock; what is in it is not. The From list, the marker beside Send, the countdown, the signature swap and the notice are the extension's own code, so the demo cannot drift from what a visitor installs." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 5: The demo plays itself

**Files:**
- Create: `site/client/demo/autoplay.ts`, `site/client/demo/stage.ts`
- Test: `site/client/demo/autoplay.test.ts`, `site/client/demo/stage.test.ts`
- Modify: `site/client/home.ts`, `site/home.css`

**Interfaces:**
- Consumes: `Demo`, `createDemo`, `DemoDeps` (Task 4); `DemoEvent` (Task 3); `whileSeen` (Task 1).
- Produces:
  - `site/client/demo/autoplay.ts`: `interface PlayStep { wait: number; event: DemoEvent }`; `SCRIPT: PlayStep[]`; `interface Clock { set(run: () => void, ms: number): number; clear(id: number): void }`; `interface Player { play(): void; pause(): void; stop(): void; status(): 'idle' | 'playing' | 'paused' | 'stopped' }`; `createPlayer(act: (event: DemoEvent) => void, clock: Clock, script?: PlayStep[]): Player`. The script loops. `stop` is for good.
  - `site/client/demo/stage.ts`: `stageDemo(figure: HTMLElement, demo: Demo, options: { alive: boolean; clock: Clock }): void`. It adds the pause control, plays while the window is on screen, and stops for good at the first press, key or focus of the visitor's inside the window.

- [ ] **Step 1: Write the failing tests for the player**

`site/client/demo/autoplay.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { createPlayer, SCRIPT, type Clock, type PlayStep } from './autoplay';
import { startState, step, type DemoEvent } from './model';

const TWO: PlayStep[] = [
  { wait: 100, event: { type: 'choose', index: 2 } },
  { wait: 200, event: { type: 'send' } },
];

let waiting: { run: () => void; ms: number } | null;
let acted: DemoEvent[];

const clock: Clock = {
  set(run, ms) {
    waiting = { run, ms };
    return 1;
  },
  clear() {
    waiting = null;
  },
};

function elapse(): number {
  const due = waiting;
  waiting = null;
  due?.run();
  return due?.ms ?? -1;
}

beforeEach(() => {
  waiting = null;
  acted = [];
});

describe('createPlayer', () => {
  it('does nothing until told to play', () => {
    const player = createPlayer((event) => acted.push(event), clock, TWO);
    expect(player.status()).toBe('idle');
    expect(waiting).toBeNull();
  });

  it('acts out the steps in order, each after its wait, and starts over', () => {
    const player = createPlayer((event) => acted.push(event), clock, TWO);
    player.play();
    expect([elapse(), elapse(), elapse()]).toEqual([100, 200, 100]);
    expect(acted).toEqual([TWO[0]?.event, TWO[1]?.event, TWO[0]?.event]);
  });

  it('waits while paused, and goes on with the same step afterwards', () => {
    const player = createPlayer((event) => acted.push(event), clock, TWO);
    player.play();
    elapse();
    player.pause();
    expect(waiting).toBeNull();
    expect(player.status()).toBe('paused');
    player.play();
    elapse();
    expect(acted).toEqual([TWO[0]?.event, TWO[1]?.event]);
  });

  it('stops for good', () => {
    const player = createPlayer((event) => acted.push(event), clock, TWO);
    player.play();
    player.stop();
    player.play();
    expect(waiting).toBeNull();
    expect(player.status()).toBe('stopped');
  });
});

describe('the script', () => {
  it('shows a change of address, a send that goes through, and a send from Gmail', () => {
    const kinds = SCRIPT.map((one) => one.event.type);
    expect(kinds.filter((kind) => kind === 'send')).toHaveLength(2);
    expect(kinds).toContain('choose');
    expect(kinds[kinds.length - 1]).toBe('choose');
  });

  it('ends where it began, so that it can start over', () => {
    let state = startState();
    for (const one of SCRIPT) {
      state = step(state, one.event);
      while (state.phase === 'counting') state = step(state, { type: 'tick' });
    }
    expect(state).toMatchObject({ selected: startState().selected, phase: 'writing' });
  });

  it('waits out the whole countdown before pressing "Send again"', () => {
    SCRIPT.forEach((one, index) => {
      if (SCRIPT[index - 1]?.event.type === 'send' && one.event.type === 'again')
        expect(one.wait).toBeGreaterThan(5_000);
    });
  });
});
```

Run: `npx vitest run site/client/demo/autoplay.test.ts`
Expected: FAIL with `Failed to resolve import "./autoplay"`.

- [ ] **Step 2: Write the player**

`site/client/demo/autoplay.ts`:

```ts
import type { DemoEvent } from './model';

export interface PlayStep {
  wait: number;
  event: DemoEvent;
}

export interface Clock {
  set(run: () => void, ms: number): number;
  clear(id: number): void;
}

export interface Player {
  play(): void;
  pause(): void;
  // For good: nothing starts it again.
  stop(): void;
  status(): 'idle' | 'playing' | 'paused' | 'stopped';
}

// One round: send from the second address, then from Gmail, then back to where it began. A
// send from one of your own addresses takes the five seconds of the countdown.
export const SCRIPT: PlayStep[] = [
  { wait: 2_000, event: { type: 'choose', index: 2 } },
  { wait: 2_200, event: { type: 'send' } },
  { wait: 8_200, event: { type: 'again' } },
  { wait: 1_400, event: { type: 'choose', index: 0 } },
  { wait: 2_200, event: { type: 'send' } },
  { wait: 3_200, event: { type: 'again' } },
  { wait: 1_400, event: { type: 'choose', index: 1 } },
];

export function createPlayer(
  act: (event: DemoEvent) => void,
  clock: Clock,
  script: PlayStep[] = SCRIPT,
): Player {
  let status: ReturnType<Player['status']> = 'idle';
  let next = 0;
  let timer: number | null = null;

  function wait(): void {
    const due = script[next];
    if (due === undefined) return;
    timer = clock.set(() => {
      next = (next + 1) % script.length;
      act(due.event);
      if (status === 'playing') wait();
    }, due.wait);
  }

  function halt(to: 'paused' | 'stopped'): void {
    if (timer !== null) clock.clear(timer);
    timer = null;
    status = to;
  }

  return {
    play() {
      if (status === 'playing' || status === 'stopped') return;
      status = 'playing';
      wait();
    },
    pause() {
      if (status === 'playing') halt('paused');
    },
    stop: () => halt('stopped'),
    status: () => status,
  };
}
```

Run: `npx vitest run site/client/demo/autoplay.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 3: Write the failing tests for the stage**

`site/client/demo/stage.test.ts`:

```ts
// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Clock } from './autoplay';
import type { DemoEvent } from './model';
import { stageDemo } from './stage';
import type { Demo } from './view';

let seen: ((visible: boolean) => void) | null;
let waiting: (() => void) | null;
let played: DemoEvent[];

const clock: Clock = {
  set(run) {
    waiting = run;
    return 1;
  },
  clear() {
    waiting = null;
  },
};

function stage(alive: boolean): HTMLElement {
  document.body.innerHTML =
    '<figure class="compose"><div class="compose-window"><button id="inside">From</button></div><figcaption>A demo. Nothing is sent.</figcaption></figure>';
  const figure = document.querySelector<HTMLElement>('figure') ?? document.body;
  const demo: Demo = {
    dispatch: (event, by) => {
      if (by === 'play') played.push(event);
    },
    setDomain: () => undefined,
    state: () => ({ selected: 1, phase: 'writing', remaining: 0, sends: 0 }),
  };
  stageDemo(figure, demo, { alive, clock });
  return figure;
}

const control = () => document.querySelector<HTMLButtonElement>('.demo-pause');

beforeEach(() => {
  seen = null;
  waiting = null;
  played = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        seen = (visible) => callback([{ isIntersecting: visible }]);
      }
      observe(): void {}
      disconnect(): void {}
    },
  );
});

describe('stageDemo', () => {
  it('plays only while the window is on screen', () => {
    stage(true);
    expect(waiting).toBeNull();
    seen?.(true);
    expect(waiting).not.toBeNull();
    seen?.(false);
    expect(waiting).toBeNull();
  });

  it('acts through the demo, as the demo and not as a visitor', () => {
    stage(true);
    seen?.(true);
    waiting?.();
    expect(played).toHaveLength(1);
  });

  it('has a control that pauses and plays, and keeps a pause the visitor asked for', () => {
    stage(true);
    seen?.(true);
    expect(control()?.textContent).toBe('Pause the demo');
    control()?.click();
    expect(waiting).toBeNull();
    expect(control()?.textContent).toBe('Play the demo');
    seen?.(false);
    seen?.(true);
    expect(waiting).toBeNull();
    control()?.click();
    expect(waiting).not.toBeNull();
  });

  it.each([
    ['a press', new Event('pointerdown', { bubbles: true })],
    ['a key', new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })],
    ['the keyboard’s focus', new FocusEvent('focusin', { bubbles: true })],
  ])('stops for good at %s inside the window, and takes the control away', (_what, event) => {
    stage(true);
    seen?.(true);
    document.querySelector('#inside')?.dispatchEvent(event);
    expect(waiting).toBeNull();
    expect(control()).toBeNull();
    seen?.(false);
    seen?.(true);
    expect(waiting).toBeNull();
  });

  it('does not play at all for a visitor who asked for less motion', () => {
    stage(false);
    seen?.(true);
    expect(waiting).toBeNull();
    expect(control()).toBeNull();
  });
});
```

Run: `npx vitest run site/client/demo/stage.test.ts`
Expected: FAIL with `Failed to resolve import "./stage"`.

- [ ] **Step 4: Write the stage**

`site/client/demo/stage.ts`:

```ts
import { button } from '../../../src/ui/dom';
import { whileSeen } from '../motion';
import { createPlayer, type Clock } from './autoplay';
import type { Demo } from './view';

// Effect 2. The demo shows what it does until the visitor wants it for themselves.
export function stageDemo(
  figure: HTMLElement,
  demo: Demo,
  options: { alive: boolean; clock: Clock },
): void {
  const window = figure.querySelector<HTMLElement>('.compose-window');
  if (!options.alive || window === null) return;

  // The real overlay takes focus when the demo sends by itself. That focus is the demo's own
  // doing, not the visitor's, and must not end the playing.
  let acting = false;
  const player = createPlayer((event) => {
    acting = true;
    demo.dispatch(event, 'play');
    acting = false;
  }, options.clock);

  let wanted = true;
  let visible = false;
  const control = button('Pause the demo', () => {
    wanted = !wanted;
    control.textContent = wanted ? 'Pause the demo' : 'Play the demo';
    if (wanted && visible) player.play();
    else player.pause();
  }, 'quiet');
  control.classList.add('demo-pause');
  figure.append(control);

  function leaveToVisitor(): void {
    if (acting || player.status() === 'stopped') return;
    player.stop();
    control.remove();
  }
  for (const type of ['pointerdown', 'keydown', 'focusin'])
    window.addEventListener(type, leaveToVisitor);

  whileSeen(window, (now) => {
    visible = now;
    if (visible && wanted) player.play();
    else player.pause();
  });
}
```

Run: `npx vitest run site/client/demo/`
Expected: PASS.

- [ ] **Step 5: Wire it and style the control**

In `site/client/home.ts`, inside the `if (picture !== null)` block, after `createDemo`:

```ts
  const figure = picture.closest<HTMLElement>('figure');
  if (figure !== null)
    stageDemo(figure, demo, {
      alive,
      clock: {
        set: (run, ms) => window.setTimeout(run, ms),
        clear: (id) => window.clearTimeout(id),
      },
    });
```

with `import { stageDemo } from './demo/stage';` at the top.

Append to `site/home.css`:

```css
.demo-pause {
  display: block;
  margin: 6px auto 0;
  padding: 6px 10px;
  font-size: 13px;
}
```

Run: `npm run site` and watch the home page for half a minute. Expected: after two seconds the address changes and the signature with it; the demo sends, counts down, shows "Sent as …", starts again, sends once from Gmail, and returns to the first address. Scrolling away pauses it. "Pause the demo" pauses it. A click inside the window stops it and removes the control. With reduced motion (system setting, or the browser tools' emulation) it never starts.

- [ ] **Step 6: Format, check, commit**

```bash
npx prettier --write site
npm run check
git add site/client/demo/autoplay.ts site/client/demo/autoplay.test.ts site/client/demo/stage.ts site/client/demo/stage.test.ts site/client/home.ts site/home.css
git commit -m "Let the demo show itself until someone wants to try it" -m "It plays only while it can be seen, can always be paused, never takes the keyboard's focus, and stops for good at the visitor's first touch." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 6: Check your domain, for real

**Files:**
- Create: `site/client/checker.ts`
- Test: `site/client/checker.test.ts`
- Modify: `src/status/health.ts`, `src/status/health.test.ts`, `src/options/address-views.ts`, `site/policy.ts`, `site/policy.test.ts`, `site/privacy.ts`, `site/privacy.test.ts`, `site/home.ts`, `site/home.test.ts`, `site/client/home.ts`, `site/home.css`

**Interfaces:**
- Consumes: `checkDomain`, `DMARC_RULE`, `TxtLookup`, `CheckLine` (`src/domain/domain-check.ts`); `RESEND_DNS_RULES` (`src/providers/resend-dns.ts`); `createTxtLookup` (`src/domain/dns-google.ts`); `domainHealth` (`src/status/health.ts`); `chip`, `el` (`src/ui/dom.ts`); `readDomain`, `DomainStore`, `DEFAULT_DOMAIN` (Task 2).
- Produces:
  - `src/status/health.ts`: `lineLevel(line: CheckLine): 'ok' | 'plain' | 'bad' | 'warn'`, moved from `src/options/address-views.ts`, which now imports it
  - `site/client/checker.ts`: `connectChecker(root: ParentNode, store: DomainStore, deps: { lookup: TxtLookup; now(): number }): void`
  - `site/policy.ts`: the policy always has `connect-src https://dns.google`, followed by the counter's origin when visits are counted

- [ ] **Step 1: Share `lineLevel`, test first**

In `src/status/health.test.ts`, add `lineLevel` to the import from `./health` and add:

```ts
describe('lineLevel', () => {
  const line = (key: 'dkim' | 'spf' | 'dmarc', state: 'found' | 'missing' | 'unclear') => ({
    key,
    label: key.toUpperCase(),
    state,
    name: `x.example.org`,
    advice: null,
    answered: true,
  });

  it('is fine for a record that was found, and plain for one that is unclear', () => {
    expect(lineLevel(line('dkim', 'found'))).toBe('ok');
    expect(lineLevel(line('spf', 'unclear'))).toBe('plain');
  });

  it('is bad for a missing signing key and a warning for any other missing record', () => {
    expect(lineLevel(line('dkim', 'missing'))).toBe('bad');
    expect(lineLevel(line('dmarc', 'missing'))).toBe('warn');
  });
});
```

Run: `npx vitest run src/status/health.test.ts`
Expected: FAIL: `lineLevel` is not exported by `./health`.

Move the function `lineLevel` from `src/options/address-views.ts` to `src/status/health.ts`, exported, with its return type written as `'ok' | 'plain' | 'bad' | 'warn'` and `CheckLine` imported as a type from `../domain/domain-check`. In `address-views.ts`, import it from `../status/health` and drop the `CheckLine` and `ChipLevel` imports if nothing else there uses them.

Run: `npx vitest run src/status src/options`
Expected: PASS, with every test of the options page unchanged.

- [ ] **Step 2: Write the failing tests for the checker**

`site/client/checker.test.ts`:

```ts
// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { TxtLookup } from '../../src/domain/domain-check';
import { connectChecker } from './checker';
import { createDomainStore, type DomainStore } from './domain';

const ALL_THERE: Record<string, string[]> = {
  'resend._domainkey.example.org': ['p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC'],
  'send.example.org': ['v=spf1 include:amazonses.com ~all'],
  '_dmarc.example.org': ['v=DMARC1; p=none;'],
};

let store: DomainStore;
let asked: string[];

function connect(lookup: TxtLookup): void {
  document.body.innerHTML = `
    <form class="checker" hidden>
      <label for="check-domain">Your domain</label>
      <input id="check-domain" placeholder="yourdomain.com">
      <button type="submit">Check domain</button>
    </form>
    <ul class="records"><li>DKIM</li><li>SPF</li><li>DMARC</li></ul>
    <p class="checker-result" role="status"></p>`;
  store = createDomainStore();
  asked = [];
  connectChecker(document.body, store, {
    lookup: (name) => {
      asked.push(name);
      return lookup(name);
    },
    now: () => Date.UTC(2026, 11, 14),
  });
}

const from = (records: Record<string, string[]>): TxtLookup => (name) =>
  Promise.resolve(records[name] ?? []);

async function check(typed: string): Promise<void> {
  const box = document.querySelector<HTMLInputElement>('#check-domain');
  if (box) box.value = typed;
  document.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((done) => setTimeout(done, 0));
}

const chips = () => [...document.querySelectorAll('.records .chip')].map((chip) => chip.textContent);
const result = () => document.querySelector('.checker-result')?.textContent;

beforeEach(() => connect(from(ALL_THERE)));

describe('connectChecker', () => {
  it('shows the form, which is of no use without scripts', () => {
    expect(document.querySelector<HTMLElement>('.checker')?.hidden).toBe(false);
  });

  it('starts with the domain the visitor gave the page', () => {
    store.set('example.org');
    expect(document.querySelector<HTMLInputElement>('#check-domain')?.value).toBe('example.org');
  });

  it('looks up the three records and says the domain is fine', async () => {
    await check('example.org');
    expect(chips()).toEqual(['found', 'found', 'found']);
    expect(result()).toBe('Checked example.org: domain ok.');
    expect(asked).toEqual(['resend._domainkey.example.org', 'send.example.org', '_dmarc.example.org']);
  });

  it('names where each record was looked for, and what to add for one that is missing', async () => {
    connect(from({ ...ALL_THERE, '_dmarc.example.org': [] }));
    await check('example.org');
    expect(chips()).toEqual(['found', 'found', 'missing']);
    expect(document.querySelector('.records li:last-child')?.textContent).toContain(
      '_dmarc.example.org',
    );
    expect(document.querySelector('.records li:last-child')?.textContent).toContain(
      'Add a TXT record at _dmarc.example.org with the value v=DMARC1; p=none;',
    );
    expect(result()).toBe('Checked example.org: no DMARC.');
  });

  it('says nothing was checked when the DNS service cannot be reached', async () => {
    connect(() => Promise.reject(new Error('offline')));
    await check('example.org');
    expect(result()).toBe(
      'This page could not reach the DNS service, so nothing was checked. Try again in a minute.',
    );
    expect(chips()).toEqual([]);
  });

  it('says nothing was checked when the DNS service answers nothing', async () => {
    connect(() => Promise.resolve(null));
    await check('example.org');
    expect(result()).toBe(
      'The DNS service gave no usable answer, so nothing was checked. Try again in a minute.',
    );
    expect(chips()).toEqual([]);
  });

  it('asks for a domain instead of looking anything up when the text is not one', async () => {
    await check('<b>nope</b>');
    expect(result()).toBe('Type a domain, such as example.org.');
    expect(asked).toEqual([]);
  });

  it('shows the rest of the page with the domain that was checked', async () => {
    await check('ada@example.org');
    expect(store.get()).toBe('example.org');
  });

  it('cannot be pressed twice while it is checking', async () => {
    const button = document.querySelector<HTMLButtonElement>('button');
    const checking = check('example.org');
    expect(button?.disabled).toBe(true);
    expect(button?.textContent).toBe('Checking…');
    await checking;
    expect(button?.disabled).toBe(false);
    expect(button?.textContent).toBe('Check domain');
  });
});
```

Run: `npx vitest run site/client/checker.test.ts`
Expected: FAIL with `Failed to resolve import "./checker"`.

- [ ] **Step 3: Write the checker**

`site/client/checker.ts`:

```ts
import { checkDomain, DMARC_RULE, type DomainCheck, type TxtLookup } from '../../src/domain/domain-check';
import { RESEND_DNS_RULES } from '../../src/providers/resend-dns';
import { domainHealth, lineLevel } from '../../src/status/health';
import { chip, el } from '../../src/ui/dom';
import { DEFAULT_DOMAIN, readDomain, type DomainStore } from './domain';

const RULES = [...RESEND_DNS_RULES, DMARC_RULE];

function lines(check: DomainCheck): HTMLElement[] {
  return check.lines.map((line) =>
    el('li', { class: 'checked' }, [
      el('span', { class: 'record-what' }, [chip(line.state, lineLevel(line)), el('b', { text: line.label })]),
      el('code', { text: line.name }),
      el('span', { text: line.advice ?? '' }),
    ]),
  );
}

// The extension's own check, with the extension's own rules and words.
export function connectChecker(
  root: ParentNode,
  store: DomainStore,
  deps: { lookup: TxtLookup; now(): number },
): void {
  const form = root.querySelector<HTMLFormElement>('.checker');
  const box = root.querySelector<HTMLInputElement>('#check-domain');
  const press = form?.querySelector<HTMLButtonElement>('button') ?? null;
  const records = root.querySelector<HTMLElement>('.records');
  const result = root.querySelector<HTMLElement>('.checker-result');
  if (form === null || box === null || press === null || records === null || result === null) return;
  form.hidden = false;

  store.onChange((domain) => {
    if (box.ownerDocument.activeElement !== box) box.value = domain === DEFAULT_DOMAIN ? '' : domain;
  });

  async function run(domain: string): Promise<void> {
    press.disabled = true;
    press.textContent = 'Checking…';
    records.classList.add('scanning');
    try {
      const check = await checkDomain(domain, RULES, deps.lookup, deps.now());
      if (check.lines.every((line) => !line.answered)) {
        result.textContent =
          'The DNS service gave no usable answer, so nothing was checked. Try again in a minute.';
        return;
      }
      records.replaceChildren(...lines(check));
      result.textContent = `Checked ${domain}: ${domainHealth(check).label}.`;
    } catch {
      result.textContent =
        'This page could not reach the DNS service, so nothing was checked. Try again in a minute.';
    } finally {
      records.classList.remove('scanning');
      press.disabled = false;
      press.textContent = 'Check domain';
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const domain = readDomain(box.value);
    if (domain === null) {
      result.textContent = 'Type a domain, such as example.org.';
      return;
    }
    store.set(domain);
    void run(domain);
  });
}
```

Run: `npx vitest run site/client/checker.test.ts`
Expected: PASS, 9 tests.

- [ ] **Step 4: Allow the lookups and say so, test first**

In `site/policy.test.ts`, change the two expected policies to:

```ts
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src https://dns.google; base-uri 'none'; form-action 'none'",
```

```ts
      "default-src 'none'; script-src 'self' https://stats.example; style-src 'self'; img-src 'self'; connect-src https://dns.google https://stats.example; base-uri 'none'; form-action 'none'",
```

In `site/privacy.test.ts`, add:

```ts
  it('says what the check on this site sends, and that a typed domain stays in the page', () => {
    expect(text(UNCOUNTED)).toContain('When you press Check domain on this site');
    expect(text(UNCOUNTED)).toContain('carries the domain’s name and nothing else');
    expect(text(UNCOUNTED)).toContain('stays in the page');
  });
```

In `site/home.test.ts`, replace "names the three records ehlo looks for" with:

```ts
  it('has the check, hidden until scripts can run it, over the three records it looks for', () => {
    const doc = home();
    expect(doc.querySelector('#check form.checker')?.hasAttribute('hidden')).toBe(true);
    expect(doc.querySelector('#check form button')?.textContent).toBe('Check domain');
    expect(doc.querySelector('#check form button')?.getAttribute('data-count')).toBe('domain checked');
    expect(doc.querySelector('#check form')?.textContent).toContain(
      'They carry the domain’s name and nothing else',
    );
    expect(texts(doc, '#check .records .chip')).toEqual(['DKIM', 'SPF', 'DMARC']);
    expect(doc.querySelector('#check .checker-result')?.getAttribute('role')).toBe('status');
    expect(doc.querySelector('#check noscript')?.textContent).toContain('needs scripts');
  });
```

Run: `npx vitest run site/`
Expected: FAIL in those three files.

In `site/policy.ts`, add at the top `const DNS_SERVICE = 'https://dns.google';` and write the `connect-src` line of `contentSecurityPolicy` as:

```ts
    counter === null ? `connect-src ${DNS_SERVICE}` : `connect-src ${DNS_SERVICE} ${counter}`,
```

in place of the conditional spread.

In `site/privacy.ts`, add after the paragraph "This site sets no cookies and stores nothing on your device.":

```ts
<p>When you press Check domain on this site, your browser asks Google's public DNS service (<code>dns.google</code>) for that domain’s mail records. The request carries the domain’s name and nothing else, and is made only when you press the button. A domain you type into "Make it yours" stays in the page: it is not stored, not put in the address, and not counted.</p>
```

and set `PRIVACY_UPDATED` to the date of the change.

In `site/home.ts`, in `check`, add after the lead paragraph:

```ts
<form class="checker" hidden novalidate>
<label for="check-domain">Your domain</label>
<input id="check-domain" type="text" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="253" placeholder="yourdomain.com">
<button class="btn primary" type="submit"${visitEvent(site, 'domain checked')}>Check domain</button>
<p class="muted checker-note">The lookups go from this browser to Google's public DNS service. They carry the domain’s name and nothing else, and are made only when you press the button.</p>
</form>
<noscript><p class="muted">The check on this page needs scripts. The same check is in ehlo's options.</p></noscript>
```

and add after the `</ul>` of `.records`:

```ts
<p class="checker-result" role="status"></p>
```

Run: `npx vitest run site/`
Expected: PASS.

- [ ] **Step 5: Wire it, and make the check scan (effect 6)**

In `site/client/home.ts`, add:

```ts
import { createTxtLookup } from '../../src/domain/dns-google';
import { connectChecker } from './checker';

connectChecker(document, domain, {
  lookup: createTxtLookup((input, init) => fetch(input, init)),
  now: () => Date.now(),
});
```

Append to `site/home.css`:

```css
.checker {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin-top: 26px;
}

.checker label {
  color: var(--quiet);
  font-size: 14px;
}

.checker input {
  width: 16em;
  padding: 10px 12px;
  border: 1px solid var(--field-line);
  border-radius: 9px;
  background: var(--card);
  color: var(--ink);
  font: 15px var(--mono);
}

.checker-note {
  flex-basis: 100%;
  max-width: 44em;
  font-size: 13px;
}

.checker-result {
  min-height: 1.6em;
  font-weight: 600;
}

.record-what {
  display: inline-flex;
  gap: 8px;
  align-items: center;
}

.records {
  position: relative;
}

/* Effect 6. A strip as tall as the list carries the dot at its top, so that moving the strip
   by its own height runs the dot down the three records. */
.alive .records.scanning::before {
  position: absolute;
  top: 0;
  left: -16px;
  width: 9px;
  height: 100%;
  background: radial-gradient(circle at 50% 4.5px, var(--dot) 4.5px, transparent 5px) no-repeat;
  content: '';
  animation: scan 900ms ease-in-out infinite alternate;
}

.alive .records .checked .chip {
  animation: stamp 320ms cubic-bezier(0.2, 1.4, 0.4, 1) both;
}

.alive .records .checked:nth-child(2) .chip {
  animation-delay: 140ms;
}

.alive .records .checked:nth-child(3) .chip {
  animation-delay: 280ms;
}

@keyframes scan {
  to {
    transform: translateY(calc(100% - 9px));
  }
}

@keyframes stamp {
  from {
    opacity: 0;
    transform: scale(1.8) rotate(-10deg);
  }
}
```

Run: `npm run site`, open the home page, type a domain you know has mail records into the check, and press the button. Expected: the dot runs down the list while it checks; three chips land one after another; each line names where the record was looked for; a missing record shows what to add; the result is announced under the list. The console shows no Content Security Policy message, and the network panel shows requests to `dns.google` only after the press.

- [ ] **Step 6: Format, check, commit**

```bash
npx prettier --write site src/status src/options/address-views.ts
npm run check
git add src/status/health.ts src/status/health.test.ts src/options/address-views.ts site/client/checker.ts site/client/checker.test.ts site/client/home.ts site/policy.ts site/policy.test.ts site/privacy.ts site/privacy.test.ts site/home.ts site/home.test.ts site/home.css
git commit -m "Run the extension's own domain check on the site" -m "Same rules, same lookups, same words as the options page. The policy now allows Google's DNS service, the one new thing this page talks to, and the privacy page says when and with what." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 7: The envelope, the postmarks and the arrival

**Files:**
- Create: `site/client/story.ts`
- Test: `site/client/story.test.ts`
- Modify: `site/home.ts`, `site/home.test.ts`, `site/client/home.ts`, `site/home.css`

**Interfaces:**
- Consumes: `whileSeen` (Task 1); `el` (`src/ui/dom.ts`); `createDemo`'s `onSent` (Task 4).
- Produces:
  - `site/client/story.ts`: `travel(scrollTop: number, scrollMax: number): number` (0 to 1); `travelerY(progress: number, viewHeight: number): number`; `passed(tops: number[], y: number): boolean[]`; `interface Story { depart(from: HTMLElement | null): void }`; `startStory(doc: Document, options: { alive: boolean }): Story`
  - Classes the styles rely on: `underway` on `<html>` once the envelope has set off; `stamped` on a section the envelope has passed; `arrived` on `#install`
  - Markup: `#install` holds `.inbox` with a `.letter`, which is the hero's message as it arrives

- [ ] **Step 1: Write the failing tests**

`site/client/story.test.ts`:

```ts
// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { passed, startStory, travel, travelerY } from './story';

describe('travel', () => {
  it('goes from nothing to everything as the page is scrolled to its end', () => {
    expect(travel(0, 2000)).toBe(0);
    expect(travel(500, 2000)).toBe(0.25);
    expect(travel(2000, 2000)).toBe(1);
  });

  it('stays within its bounds when a browser overshoots at either end', () => {
    expect(travel(-40, 2000)).toBe(0);
    expect(travel(2040, 2000)).toBe(1);
  });

  it('has nowhere to go on a page that does not scroll', () => {
    expect(travel(0, 0)).toBe(0);
  });
});

describe('travelerY', () => {
  it('keeps the envelope in the middle band of the window', () => {
    expect(travelerY(0, 1000)).toBe(200);
    expect(travelerY(1, 1000)).toBe(750);
  });
});

describe('passed', () => {
  it('counts a section as passed once its top is at or above the envelope', () => {
    expect(passed([-300, 120, 121, 900], 120)).toEqual([true, true, false, false]);
  });
});

describe('startStory', () => {
  beforeEach(() => {
    document.documentElement.className = '';
    document.body.innerHTML = `<main>
      <section id="top"></section>
      <section id="how"></section>
      <section id="install"></section>
    </main>`;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe(): void {}
        disconnect(): void {}
      },
    );
  });

  it('gives every section but the hero a postmark, hidden from screen readers', () => {
    startStory(document, { alive: true });
    const marks = [...document.querySelectorAll('.postmark')];
    expect(marks.map((mark) => mark.parentElement?.id)).toEqual(['how', 'install']);
    expect(marks.map((mark) => mark.textContent)).toEqual(['ehlohow it works', 'ehlodelivered']);
    for (const mark of marks) expect(mark.getAttribute('aria-hidden')).toBe('true');
  });

  it('stamps nothing and shows no envelope until the message is underway', () => {
    const story = startStory(document, { alive: true });
    expect(document.querySelectorAll('.stamped')).toHaveLength(0);
    expect(document.documentElement.classList.contains('underway')).toBe(false);
    story.depart(null);
    expect(document.documentElement.classList.contains('underway')).toBe(true);
    expect(document.querySelector('.rail')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows everything at rest for a visitor who asked for less motion', () => {
    startStory(document, { alive: false });
    expect(document.querySelectorAll('.stamped')).toHaveLength(2);
    expect(document.querySelector('#install')?.classList.contains('arrived')).toBe(true);
    expect(document.querySelector('.rail')).toBeNull();
  });
});
```

In `site/home.test.ts`, add:

```ts
  it('ends with the message as it arrives, from the visitor’s own address', () => {
    const doc = home();
    expect(doc.querySelector('#install .inbox-row')?.textContent).toContain('Friday');
    expect(doc.querySelector('#install .letter')?.textContent).toContain('See you then.');
    expect(doc.querySelector('#install .letter [data-with-domain]')?.getAttribute('data-with-domain')).toBe(
      'ada@%',
    );
  });
```

Run: `npx vitest run site/client/story.test.ts site/home.test.ts`
Expected: FAIL: `./story` does not exist, and `#install` has no `.inbox-row`.

- [ ] **Step 2: Write the story**

`site/client/story.ts`:

```ts
import { el } from '../../src/ui/dom';
import { whileSeen } from './motion';

const POSTMARKS: Record<string, string> = {
  changing: 'what is changing',
  how: 'how it works',
  check: 'your domain',
  features: 'what you get',
  leaves: 'what leaves',
  source: 'open source',
  install: 'delivered',
};

export function travel(scrollTop: number, scrollMax: number): number {
  if (scrollMax <= 0) return 0;
  return Math.min(1, Math.max(0, scrollTop / scrollMax));
}

// The envelope keeps to the middle band of the window, moving down it as the page is read.
export function travelerY(progress: number, viewHeight: number): number {
  return Math.round(viewHeight * (0.2 + 0.55 * progress));
}

export function passed(tops: number[], y: number): boolean[] {
  return tops.map((top) => top <= y);
}

export interface Story {
  // The message sets off, from the demo window when a send has just completed there.
  depart(from: HTMLElement | null): void;
}

// Effects 3, 5 and 8: one message travels down the page, stamps each section and arrives.
export function startStory(doc: Document, options: { alive: boolean }): Story {
  const root = doc.documentElement;
  const sections = [...doc.querySelectorAll<HTMLElement>('main section[id]')].filter(
    (section) => section.id in POSTMARKS,
  );
  for (const section of sections)
    section.append(
      el('span', { class: 'postmark', attrs: { 'aria-hidden': 'true' } }, [
        el('b', { text: 'ehlo' }),
        el('i', { text: POSTMARKS[section.id] ?? '' }),
      ]),
    );

  const arrival = doc.querySelector('#install');
  if (!options.alive) {
    for (const section of sections) section.classList.add('stamped');
    arrival?.classList.add('arrived');
    return { depart: () => undefined };
  }

  const view = doc.defaultView ?? window;
  const traveler = el('span', { class: 'traveler' });
  doc.body.append(el('div', { class: 'rail', attrs: { 'aria-hidden': 'true' } }, [traveler]));
  let underway = false;
  let queued = false;

  function update(): void {
    queued = false;
    const y = travelerY(travel(view.scrollY, root.scrollHeight - view.innerHeight), view.innerHeight);
    traveler.style.transform = `translateY(${y}px)`;
    const stamped = passed(
      sections.map((section) => section.getBoundingClientRect().top),
      y,
    );
    // A postmark stays once it has landed, whichever way the page is scrolled afterwards.
    sections.forEach((section, index) => {
      if (stamped[index]) section.classList.add('stamped');
    });
    if (arrival?.classList.contains('stamped')) arrival.classList.add('arrived');
  }

  function onScroll(): void {
    if (!underway || queued) return;
    queued = true;
    view.requestAnimationFrame(update);
  }
  view.addEventListener('scroll', onScroll, { passive: true });
  view.addEventListener('resize', onScroll);

  function depart(from: HTMLElement | null): void {
    if (underway) return;
    underway = true;
    root.classList.add('underway');
    update();
    const landing = traveler.getBoundingClientRect();
    // No line beside the text on a narrow screen, so there is nowhere to fly to.
    if (from === null || landing.width === 0) return;
    from.classList.add('folding');
    view.setTimeout(() => from.classList.remove('folding'), 900);
    const start = from.getBoundingClientRect();
    traveler.animate(
      [
        {
          transform: `translate(${start.left + start.width / 2 - landing.left}px, ${start.top + start.height / 2}px) scale(5)`,
          opacity: 0,
        },
        { opacity: 1, offset: 0.25 },
        { transform: traveler.style.transform, opacity: 1 },
      ],
      { duration: 800, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' },
    );
  }

  // A visitor who scrolls on before any send has completed still gets the story.
  const hero = doc.querySelector('#top');
  if (hero !== null)
    whileSeen(hero, (visible) => {
      if (!visible) depart(null);
    });

  return { depart };
}
```

- [ ] **Step 3: Put the arrival into the home page**

In `site/home.ts`, in `arrival`, add after the lead paragraph and before the `actions` paragraph:

```ts
<div class="inbox">
<p class="inbox-row"><span class="dot own"></span><b>Ada Lovelace</b><span>Friday</span><span class="muted">See you then.</span></p>
<div class="letter"><p class="muted">From Ada Lovelace &lt;${yours('ada@%')}&gt;</p><p>See you then.</p><p class="compose-signature"><b>Ada Lovelace</b><br>${yours('%')}</p></div>
</div>
```

Run: `npx vitest run site/`
Expected: PASS.

- [ ] **Step 4: Wire it**

In `site/client/home.ts`, create the story before the demo and hand it the sends:

```ts
import { startStory } from './story';

const story = startStory(document, { alive });
```

and change the demo's `onSent` to `() => story.depart(picture)`.

- [ ] **Step 5: Style the line, the envelope, the postmarks and the arrival**

Append to `site/home.css`:

```css
.band {
  position: relative;
}

/* Effect 3: the line and the envelope on it. There is room for them only beside wide text. */
.rail {
  position: fixed;
  top: 0;
  bottom: 0;
  left: calc(50vw - var(--page) / 2 - 36px);
  z-index: 1;
  width: 1px;
  background: linear-gradient(transparent, var(--field-line) 18%, var(--field-line) 82%, transparent);
  opacity: 0;
  pointer-events: none;
  transition: opacity 400ms;
}

.underway .rail {
  opacity: 1;
}

@media (max-width: 1180px) {
  .rail {
    display: none;
  }
}

.traveler {
  position: absolute;
  top: 0;
  left: -13px;
  width: 27px;
  height: 19px;
  border: 1.5px solid var(--ink);
  border-radius: 3px;
  background:
    linear-gradient(
        to bottom right,
        transparent calc(50% - 1px),
        var(--ink) calc(50% - 1px),
        var(--ink) calc(50% + 1px),
        transparent calc(50% + 1px)
      )
      left top / 50% 62% no-repeat,
    linear-gradient(
        to bottom left,
        transparent calc(50% - 1px),
        var(--ink) calc(50% - 1px),
        var(--ink) calc(50% + 1px),
        transparent calc(50% + 1px)
      )
      right top / 50% 62% no-repeat,
    var(--card);
}

.traveler::after {
  position: absolute;
  top: 56%;
  left: 50%;
  width: 7px;
  height: 7px;
  margin: -3.5px;
  border-radius: 50%;
  background: var(--dot);
  content: '';
}

.folding {
  animation: fold 900ms ease both;
}

@keyframes fold {
  35% {
    opacity: 0.7;
    transform: scale(0.9) rotate(-1.5deg);
  }
}

/* Effect 5. */
.postmark {
  position: absolute;
  top: clamp(18px, 5vw, 44px);
  right: var(--gap);
  display: grid;
  width: 92px;
  height: 92px;
  border: 2px solid var(--muted);
  border-radius: 50%;
  outline: 1px solid var(--muted);
  outline-offset: 3px;
  color: var(--muted);
  opacity: 0.5;
  pointer-events: none;
  text-align: center;
  transform: rotate(-11deg);
  place-content: center;
  place-items: center;
}

.postmark b {
  font: 600 15px/1 var(--mono);
  letter-spacing: -0.5px;
}

.postmark i {
  max-width: 68px;
  margin-top: 4px;
  font-size: 9px;
  font-style: normal;
  letter-spacing: 0.08em;
  line-height: 1.2;
  text-transform: uppercase;
}

.alive .postmark {
  opacity: 0;
}

.alive .stamped > .postmark {
  animation: postmark 380ms cubic-bezier(0.2, 1.5, 0.4, 1) both;
}

@keyframes postmark {
  from {
    opacity: 0;
    transform: rotate(-24deg) scale(1.7);
  }

  to {
    opacity: 0.5;
    transform: rotate(-11deg);
  }
}

@media (max-width: 720px) {
  .postmark {
    top: 10px;
    width: 58px;
    height: 58px;
  }

  .postmark i {
    display: none;
  }
}

/* Effect 8. */
.inbox {
  overflow: hidden;
  max-width: 460px;
  margin: 28px auto 0;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--card);
  text-align: left;
}

.inbox-row {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 12px 16px;
  border-bottom: 1px solid var(--line);
  font-size: 14px;
}

.letter {
  padding: 16px;
  font-size: 14px;
  transform-origin: top;
}

.letter p + p {
  margin-top: 12px;
}

.arrival .install::before {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 8px;
  border-radius: 50%;
  background: var(--dot);
  content: '';
}

.alive .letter {
  opacity: 0;
  transform: scaleY(0.4);
  transition:
    opacity 500ms,
    transform 500ms cubic-bezier(0.2, 1.2, 0.4, 1);
}

.alive .arrival .install::before {
  transform: scale(0);
  transition: transform 400ms 450ms cubic-bezier(0.2, 1.6, 0.4, 1);
}

.alive .arrived .letter,
.alive .arrived .install::before {
  opacity: 1;
  transform: none;
}
```

- [ ] **Step 6: Build and watch**

Run: `npm run site` and open the home page on a wide screen.
Expected: when the demo's first send completes, the window gives a small fold and an envelope lands on a thin line in the left margin. Scrolling moves the envelope down the line; as it passes each section a round postmark lands at the section's top right; at the last section the letter opens in the inbox and a dot pops into the install button. Scrolling down at once, before any send, also sets the envelope off. On a narrow window there is no line, and the postmarks and the arrival still happen. With reduced motion every postmark and the open letter are there from the start and nothing moves. A postmark never covers a heading: if one does at some width, move it in `site/home.css`.

- [ ] **Step 7: Format, check, commit**

```bash
npx prettier --write site
npm run check
git add site/client/story.ts site/client/story.test.ts site/client/home.ts site/home.ts site/home.test.ts site/home.css
git commit -m "Send one message down the page" -m "The message from the hero leaves as an envelope, postmarks each section it passes and is opened at the end. Where it is and what it has passed are plain arithmetic, tested without a page; the styles only move and fade." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 8: The dot comes alive, and the diagram draws itself

**Files:**
- Create: `site/client/dot.ts`
- Test: `site/client/dot.test.ts`
- Modify: `site/client/home.ts`, `site/home.css`

**Interfaces:**
- Consumes: `whenSeen`, `whileSeen` (Task 1); `el` (`src/ui/dom.ts`).
- Produces: `site/client/dot.ts`: `interface Box { left: number; top: number; width: number; height: number }`; `interface Point { x: number; y: number }`; `flight(logoDot: Box, strike: Box, target: Box): Point[]` (four points: the logo's dot, the start of the struck words, their end, the corner of the window); `flyDot(doc: Document): void`. Classes: `struck` on the `<s>` of the headline; `drawn` and `seen` on `.routes`.

- [ ] **Step 1: Write the failing test**

`site/client/dot.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { flight } from './dot';

describe('flight', () => {
  const logo = { left: 100, top: 20, width: 10, height: 10 };
  const strike = { left: 200, top: 300, width: 320, height: 60 };
  const target = { left: 700, top: 180, width: 480, height: 400 };

  it('starts at the middle of the dot in the logo', () => {
    expect(flight(logo, strike, target)[0]).toEqual({ x: 105, y: 25 });
  });

  it('runs along the struck words at the height of the line through them', () => {
    const [, start, end] = flight(logo, strike, target);
    expect(start).toEqual({ x: 200, y: 333 });
    expect(end).toEqual({ x: 520, y: 333 });
  });

  it('comes to rest just inside the top left corner of the window', () => {
    expect(flight(logo, strike, target)[3]).toEqual({ x: 718, y: 200 });
  });
});
```

Run: `npx vitest run site/client/dot.test.ts`
Expected: FAIL with `Failed to resolve import "./dot"`.

- [ ] **Step 2: Write the flight**

`site/client/dot.ts`:

```ts
import { el } from '../../src/ui/dom';

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

// Where the line through the struck words sits, as a share of their height. The styles draw
// the line at the same height.
const LINE = 0.55;
const START_MS = 300;
const FLIGHT_MS = 1700;
const REACHES_WORDS = 0.3;
const LEAVES_WORDS = 0.68;

export function flight(logoDot: Box, strike: Box, target: Box): Point[] {
  const line = strike.top + strike.height * LINE;
  return [
    { x: logoDot.left + logoDot.width / 2, y: logoDot.top + logoDot.height / 2 },
    { x: strike.left, y: line },
    { x: strike.left + strike.width, y: line },
    { x: target.left + 18, y: target.top + 20 },
  ];
}

// Effect 1: the dot leaves the logo, draws the line through "Send mail as" and comes to rest by
// the compose window.
export function flyDot(doc: Document): void {
  const view = doc.defaultView ?? window;
  const logo = doc.querySelector('.site-header .mark circle');
  const words = doc.querySelector<HTMLElement>('#top h1 [data-when]:not([hidden]) s');
  const target = doc.querySelector('.compose-window');
  const strike = (): void => {
    for (const each of doc.querySelectorAll('#top h1 s')) each.classList.add('struck');
  };
  const box = words?.getBoundingClientRect();
  // Arriving further down the page, at a #heading: the line is simply there.
  if (!logo || !target || !box || box.bottom < 0 || box.top > view.innerHeight) {
    strike();
    return;
  }

  const dot = el('span', { class: 'flying-dot', attrs: { 'aria-hidden': 'true' } });
  doc.body.append(dot);
  const at = (point: Point | undefined): string => `translate(${point?.x ?? 0}px, ${point?.y ?? 0}px)`;
  const points = flight(logo.getBoundingClientRect(), box, target.getBoundingClientRect());
  const flying = dot.animate(
    [
      { transform: at(points[0]), offset: 0 },
      { transform: at(points[1]), offset: REACHES_WORDS },
      { transform: at(points[2]), offset: LEAVES_WORDS },
      { transform: at(points[3]), offset: 1 },
    ],
    { duration: FLIGHT_MS, delay: START_MS, easing: 'ease-in-out', fill: 'both' },
  );
  view.setTimeout(strike, START_MS + FLIGHT_MS * REACHES_WORDS);
  flying.onfinish = () => dot.remove();
}
```

Run: `npx vitest run site/client/dot.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 3: Wire both effects**

In `site/client/home.ts`, add:

```ts
import { flyDot } from './dot';
import { whenSeen, whileSeen } from './motion';

const routes = document.querySelector('.routes');
if (alive) {
  flyDot(document);
  if (routes !== null) {
    whenSeen(routes, () => routes.classList.add('drawn'));
    whileSeen(routes, (visible) => routes.classList.toggle('seen', visible));
  }
}
```

- [ ] **Step 4: Style them**

Append to `site/home.css`:

```css
/* Effect 1. Without scripts, and with reduced motion, the words keep the browser's own line. */
.flying-dot {
  position: fixed;
  top: -5px;
  left: -5px;
  z-index: 5;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--dot);
  pointer-events: none;
}

.alive .hero h1 s {
  position: relative;
  text-decoration: none;
}

.alive .hero h1 s::after {
  position: absolute;
  top: 55%;
  right: -0.04em;
  left: -0.04em;
  height: 0.09em;
  border-radius: 1px;
  background: currentColor;
  content: '';
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform 640ms ease-in-out;
}

.alive .hero h1 s.struck::after {
  transform: scaleX(1);
}

/* Effect 7. On a phone the two routes are stacked and keep their plain lines. */
@media (min-width: 641px) {
  .alive .wire {
    position: relative;
    border-bottom-color: transparent;
  }

  .alive .wire::after {
    position: absolute;
    right: 0;
    bottom: -2px;
    left: 0;
    height: 2px;
    background: var(--ink);
    content: '';
    transform: scaleX(0);
    transform-origin: left center;
    transition: transform 900ms ease-out;
  }

  .alive .route.dashed .wire::after {
    background: repeating-linear-gradient(to right, var(--muted) 0 6px, transparent 6px 11px);
    transition-delay: 300ms;
  }

  .alive .drawn .wire::after {
    transform: scaleX(1);
  }

  /* A strip as wide as the line carries a dot at its left end; moving the strip by its own
     width runs the dot along the line. Only the route that is always used carries one. */
  .alive .route:not(.dashed) .wire::before {
    position: absolute;
    bottom: -5px;
    left: 0;
    width: 100%;
    height: 8px;
    background: radial-gradient(circle at 4px 4px, var(--dot) 3.5px, transparent 4px) no-repeat;
    content: '';
    opacity: 0;
  }

  .alive .drawn.seen .route:not(.dashed) .wire::before {
    opacity: 1;
    animation: run 2.6s 900ms linear infinite;
  }
}

@keyframes run {
  to {
    transform: translateX(calc(100% - 8px));
  }
}
```

Run: `npm run site` and load the home page.
Expected: a moment after the page appears, the orange dot leaves the logo, runs through "Send mail as" while a line is drawn through the words, and ends at the corner of the compose window. At "What leaves your browser" the two lines draw themselves when they come into view, and a dot keeps traveling along the solid one only while it is on screen. With reduced motion the words are struck through as before and the lines are plain.

- [ ] **Step 5: Format, check, commit**

```bash
npx prettier --write site
npm run check
git add site/client/dot.ts site/client/dot.test.ts site/client/home.ts site/home.css
git commit -m "Let the dot draw the line through Send mail as" -m "The orange dot is the one idea behind the page's motion: it leaves the logo, strikes the words out and settles by the window, and later carries the message along the diagram's line." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 9: Paper, ink, a desk at night, page turns and a small secret

**Files:**
- Create: `site/client/secret.ts`, `site/static/grain.svg`
- Test: `site/client/secret.test.ts`
- Modify: `site/client/main.ts`, `site/site.css`, `site/files.ts`, `site/files.test.ts`, `scripts/site.mjs`

**Interfaces:**
- Consumes: `whenSeen` (Task 1); the `alive` class (Task 1).
- Produces: `site/client/secret.ts`: `createSecret(word: string, found: () => void): (key: string, typing: boolean) => void`; `listenForSecret(doc: Document): void`. `/grain.svg` in `STATIC_PATHS`. The class `inked` on a heading that has come into view. These are for every page, so they live in `site.css` and `site.js`.

- [ ] **Step 1: Write the failing tests**

`site/client/secret.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { createSecret } from './secret';

let found: number;
let key: (key: string, typing: boolean) => void;

const type = (text: string, typing = false) => [...text].forEach((letter) => key(letter, typing));

beforeEach(() => {
  found = 0;
  key = createSecret('ehlo', () => (found += 1));
});

describe('createSecret', () => {
  it('answers when the word is typed', () => {
    type('ehlo');
    expect(found).toBe(1);
  });

  it('answers whatever came before, and in capitals too', () => {
    type('hello EHLO');
    expect(found).toBe(1);
  });

  it('answers again when it is typed again', () => {
    type('ehloehlo');
    expect(found).toBe(2);
  });

  it('does not listen to what is typed into a field', () => {
    type('ehlo', true);
    expect(found).toBe(0);
  });

  it('starts over when a key that is not a letter comes between', () => {
    type('eh');
    key('Shift', false);
    type('lo');
    expect(found).toBe(0);
  });
});
```

In `site/files.test.ts`, add the imports and a test inside `describe('siteFiles', …)`:

```ts
import homeStyles from './home.css?raw';
import siteStyles from './site.css?raw';
```

```ts
  it('lets the stylesheets load only files the build makes', () => {
    const loaded = [...`${siteStyles}\n${homeStyles}`.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)].map(
      (match) => match[1] ?? '',
    );
    expect(loaded).toContain('/grain.svg');
    for (const address of loaded) expect(STATIC_PATHS, address).toContain(address);
  });
```

Run: `npx vitest run site/client/secret.test.ts site/files.test.ts`
Expected: FAIL: `./secret` does not exist, and no stylesheet loads `/grain.svg`.

- [ ] **Step 2: Write the secret**

`site/client/secret.ts`:

```ts
const ANSWER = '250 pleased to meet you';
const SHOWN_MS = 3_200;

// Effect 9. Fed every key pressed outside a field, it calls back when the last keys spell the
// word.
export function createSecret(word: string, found: () => void): (key: string, typing: boolean) => void {
  let got = '';
  return (key, typing) => {
    if (typing || key.length !== 1) {
      got = '';
      return;
    }
    got = `${got}${key.toLowerCase()}`.slice(-word.length);
    if (got !== word) return;
    got = '';
    found();
  };
}

function isField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

// EHLO is how one mail server greets another. This is what the other one says back.
export function listenForSecret(doc: Document): void {
  let showing: HTMLElement | null = null;
  const key = createSecret('ehlo', () => {
    showing?.remove();
    const answer = doc.createElement('p');
    answer.className = 'secret';
    answer.setAttribute('role', 'status');
    answer.textContent = ANSWER;
    doc.body.append(answer);
    showing = answer;
    doc.defaultView?.setTimeout(() => answer.remove(), SHOWN_MS);
  });
  doc.addEventListener('keydown', (event) => key(event.key, isField(event.target)));
}
```

Run: `npx vitest run site/client/secret.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 3: Make the grain, and let the build carry it**

`site/static/grain.svg`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240">
  <filter id="grain">
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/>
    <feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.55 0"/>
  </filter>
  <rect width="240" height="240" filter="url(#grain)"/>
</svg>
```

In `scripts/site.mjs`, add after the `cp` of `share.png`:

```js
await cp('site/static/grain.svg', `${OUT}/grain.svg`);
```

In `site/files.ts`, add `'/grain.svg',` to `STATIC_PATHS` after `'/favicon.svg',`.

- [ ] **Step 4: Wire the secret and the ink**

In `site/client/main.ts`, add:

```ts
import { whenSeen } from './motion';
import { listenForSecret } from './secret';

listenForSecret(document);
// Effect 10: ink settles into each heading as it comes into view.
if (document.documentElement.classList.contains('alive'))
  for (const heading of document.querySelectorAll('main h2'))
    whenSeen(heading, () => heading.classList.add('inked'));
```

- [ ] **Step 5: Style the paper, the night, the ink, the page turns and the answer**

Append to `site/site.css`:

```css
/* Effect 10: paper. The grain lies over the page's color and under everything written on it. */
html {
  background: var(--paper);
}

body {
  background: transparent;
}

body::before {
  position: fixed;
  z-index: -1;
  background: url('/grain.svg');
  content: '';
  inset: 0;
  opacity: 0.07;
  pointer-events: none;
}

/* A desk at night: one lamp above the page. */
@media (prefers-color-scheme: dark) {
  html {
    background: radial-gradient(1100px 620px at 50% -8%, #2c2a26, var(--paper) 70%) var(--paper);
  }

  body::before {
    opacity: 0.1;
  }
}

.alive main h2 {
  opacity: 0.12;
  transform: translateY(6px);
  transition:
    opacity 700ms ease,
    transform 700ms ease;
}

.alive main h2.inked {
  opacity: 1;
  transform: none;
}

/* Effect 11: going from page to page slides like a sheet of paper, where the browser can. */
@media (prefers-reduced-motion: no-preference) {
  @view-transition {
    navigation: auto;
  }

  ::view-transition-old(root) {
    animation: 180ms ease-in both turn-out;
  }

  ::view-transition-new(root) {
    animation: 260ms ease-out both turn-in;
  }
}

@keyframes turn-out {
  to {
    opacity: 0;
    transform: translateX(-24px);
  }
}

@keyframes turn-in {
  from {
    opacity: 0;
    transform: translateX(24px);
  }
}

/* Effect 9. */
.secret {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 6;
  margin: 0;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--ink);
  color: var(--on-ink);
  font: 13px var(--mono);
}

.alive .secret {
  animation: secret-in 240ms ease-out both;
}

@keyframes secret-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}
```

Run: `npx vitest run site/ && npm run site`
Expected: PASS, and `9 files written` or more with `dist-site/grain.svg` present.

Look at the home page, the guide and the privacy page in both themes. Expected: a grain so faint it is felt more than seen (lower the two opacities if text looks dirty); in the dark theme a soft glow at the top of the page; headings that fade up as they come into view; going from one page to another slides in Chrome and simply loads elsewhere; typing `ehlo` anywhere outside a field shows `250 pleased to meet you` at the lower right for three seconds.

- [ ] **Step 6: Format, check, commit**

```bash
npx prettier --write site scripts/site.mjs
npm run check
git add site/client/secret.ts site/client/secret.test.ts site/static/grain.svg site/client/main.ts site/site.css site/files.ts site/files.test.ts scripts/site.mjs
git commit -m "Make every page read as paper, and answer a greeting" -m "Grain, ink that settles into headings, a lamp over the dark theme and a slide between pages are on every page. Typing ehlo gets the answer one mail server gives another." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 10: Instructions for an AI assistant

**Files:**
- Create: `site/llms.ts`, `site/client/copy.ts`
- Test: `site/llms.test.ts`, `site/client/copy.test.ts`
- Modify: `site/files.ts`, `site/files.test.ts`, `site/layout.ts`, `site/layout.test.ts`, `site/home.ts`, `site/home.test.ts`, `site/client/home.ts`, `site/home.css`

**Interfaces:**
- Consumes: `GUIDE_PAGES` (`site/guide.ts`); `SiteConfig`; `yours` in `site/home.ts` (Task 2).
- Produces:
  - `site/llms.ts`: `llmsText(site: SiteConfig): string` for `/llms.txt`, the instructions and the links; `llmsFullText(input: { setup: string; cloudflare: string; site: SiteConfig }): string` for `/llms-full.txt`, the same followed by both guide documents with their links made absolute
  - `site/client/copy.ts`: `connectCopy(root: ParentNode, write: (text: string) => Promise<void>): void`
  - Every page's head points at `/llms.txt`. The home page shows a prompt to give an assistant, with the visitor's domain in it and a copy button.

- [ ] **Step 1: Write the failing tests**

`site/llms.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import cloudflare from '../docs/dns-cloudflare.md?raw';
import setup from '../docs/setup.md?raw';
import { SITE } from './config';
import { llmsFullText, llmsText } from './llms';

const short = llmsText(SITE);
const full = llmsFullText({ setup, cloudflare, site: SITE });
const headings = (markdown: string) => markdown.split('\n').filter((line) => /^##+ /.test(line));

describe('llmsText', () => {
  it('opens the way such a file is expected to: a title and one paragraph of what this is', () => {
    expect(short.startsWith('# ehlo\n\n> ')).toBe(true);
  });

  it('tells the assistant to go one step at a time', () => {
    expect(short).toContain('one step at a time');
  });

  it('tells the assistant never to ask for the key, and what to do if it is pasted anyway', () => {
    expect(short).toContain('Never ask for the Resend API key');
    expect(short).toContain('delete that key in Resend and create a new one');
  });

  it('tells the assistant not to make up DNS values', () => {
    expect(short).toContain('Do not make up DNS values');
  });

  it('says early what ehlo does not do, so nobody is walked through a setup they cannot use', () => {
    expect(short).toContain('It does not work in the Gmail mobile apps or in other browsers');
    expect(short).toContain('ehlo only sends');
  });

  it('links only with full addresses, which an assistant can open', () => {
    expect(short).not.toMatch(/\]\((?!https:\/\/)/);
    expect(short).toContain('(https://ehlo.orchurate.com/llms-full.txt)');
  });
});

describe('llmsFullText', () => {
  it('begins with the same instructions', () => {
    expect(full.startsWith(short)).toBe(true);
  });

  it('holds every section of both guide documents', () => {
    for (const heading of [...headings(setup), ...headings(cloudflare)]) expect(full).toContain(heading);
  });

  it('links only with full addresses', () => {
    expect(full).not.toMatch(/\]\((?!https:\/\/|mailto:)/);
    expect(full).toContain('(https://ehlo.orchurate.com/guide/cloudflare/)');
  });
});
```

`site/client/copy.test.ts`:

```ts
// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { connectCopy } from './copy';

let copied: string[];

function connect(write: (text: string) => Promise<void>): void {
  document.body.innerHTML = `<div class="assistant">
    <pre><code>Help me set up ehlo. My domain is <span>example.org</span>.</code></pre>
    <button type="button" data-copy hidden>Copy</button>
    <span class="copy-note" role="status"></span>
  </div>`;
  connectCopy(document.body, write);
}

const press = async () => {
  document.querySelector<HTMLElement>('[data-copy]')?.click();
  await new Promise((done) => setTimeout(done, 0));
};

beforeEach(() => {
  copied = [];
  connect((text) => {
    copied.push(text);
    return Promise.resolve();
  });
});

describe('connectCopy', () => {
  it('shows the button, which is of no use without scripts', () => {
    expect(document.querySelector<HTMLElement>('[data-copy]')?.hidden).toBe(false);
  });

  it('copies the prompt as it reads now, and says so', async () => {
    await press();
    expect(copied).toEqual(['Help me set up ehlo. My domain is example.org.']);
    expect(document.querySelector('.copy-note')?.textContent).toBe('Copied.');
  });

  it('says to copy by hand when the browser will not', async () => {
    connect(() => Promise.reject(new Error('not allowed')));
    await press();
    expect(document.querySelector('.copy-note')?.textContent).toBe(
      'Could not copy. Select the text and copy it by hand.',
    );
  });
});
```

Run: `npx vitest run site/llms.test.ts site/client/copy.test.ts`
Expected: FAIL, both with `Failed to resolve import`.

- [ ] **Step 2: Write the instructions**

`site/llms.ts`:

```ts
import type { SiteConfig } from './config';
import { GUIDE_PAGES } from './guide';

// Written for an AI assistant that someone has asked to help with ehlo. It is the one place
// where the site speaks to a machine, so it says plainly what must never be asked for.
export function llmsText(site: SiteConfig): string {
  const at = site.origin;
  return `# ehlo

> ehlo is an open-source Chrome extension that keeps a person's own address in Gmail's From. Gmail removes "Send mail as" for addresses Google does not host in January 2027; ehlo sends those messages through the person's own Resend account instead. It runs no server.

This file is for an AI assistant helping someone install and set up ehlo. The whole guide, in one file, is at [llms-full.txt](${at}/llms-full.txt).

## How to help

- Go one step at a time. Give one step, wait until the person says it is done, then give the next.
- Begin by asking three things: the address they want to send from, where their domain's DNS is managed, and whether mail sent to that address already arrives in their Gmail. ehlo only sends. If mail does not arrive yet, that comes first, with a forwarding service such as their registrar's email forwarding, Cloudflare Email Routing or ImprovMX.
- Say early what ehlo is: an extension for Chrome on a computer. It does not work in the Gmail mobile apps or in other browsers.
- Never ask for the Resend API key, and tell the person not to paste it into this conversation. The key goes into ehlo's options and nowhere else. If they paste it anyway, tell them to delete that key in Resend and create a new one.
- The key needs "Sending access" for their one domain. Full access is more than ehlo needs.
- Do not make up DNS values. They differ from one Resend account to the next, and the person copies them from Resend's Domains page. You can explain what each record is for and where to type it.
- The one record Resend does not list is DMARC: a TXT record named _dmarc with the value v=DMARC1; p=none; and only if the domain has no DMARC record yet.
- Do not merge Resend's SPF value into an SPF record at the domain itself. Resend's lives under the name "send" on purpose, beside whatever receives the domain's mail.
- Have each step checked before moving on: "Verify" in Resend, then "Send test" and "Check domain" on the address's card in ehlo's options. The same check is on the site: ${at}/#check
- When something fails, look in the guide's table "If something goes wrong" before guessing.
- A message sent through ehlo is not in Gmail's Sent folder. ehlo sends a copy to the person's own Gmail address, and the guide explains the filter that files those copies.

## The steps

1. Verify the domain in Resend by adding the DNS records it lists.
2. Create a Resend key that can only send.
3. Install ehlo in Chrome.
4. Add the address in ehlo's options and send a test.
5. Reload Gmail and choose the address in From.

## Pages

- [Setup guide](${at}/guide/)
- [Resend's records in Cloudflare](${at}/guide/cloudflare/)
- [Privacy](${at}/privacy/)
- [Source code](${site.repoUrl})
- [Everything in one file](${at}/llms-full.txt)
`;
}

function absolute(markdown: string, origin: string): string {
  return markdown.replace(
    /\]\(([\w.-]+\.md)(#[^)]*)?\)/g,
    (whole, file: string, fragment: string | undefined) => {
      const path = GUIDE_PAGES[file];
      return path === undefined ? whole : `](${origin}${path}${fragment ?? ''})`;
    },
  );
}

export function llmsFullText(input: { setup: string; cloudflare: string; site: SiteConfig }): string {
  const documents = [input.setup, input.cloudflare].map((one) => absolute(one, input.site.origin));
  return [llmsText(input.site), ...documents].join('\n---\n\n');
}
```

Run: `npx vitest run site/llms.test.ts`
Expected: PASS, 9 tests. If "links only with full addresses" names a link in a guide document that is not to one of the two documents, the guide has gained a relative link the site has no page for; `renderMarkdown` would have stopped the build for the same reason.

- [ ] **Step 3: Write the copy button**

`site/client/copy.ts`:

```ts
// Copies what the block next to a button says at the moment of the press, so a prompt that
// names the visitor's domain is copied with it.
export function connectCopy(root: ParentNode, write: (text: string) => Promise<void>): void {
  for (const press of root.querySelectorAll<HTMLElement>('[data-copy]')) {
    const block = press.parentElement;
    const source = block?.querySelector('code');
    const note = block?.querySelector<HTMLElement>('.copy-note');
    if (!source || !note) continue;
    press.hidden = false;
    press.addEventListener('click', () => {
      write(source.textContent ?? '').then(
        () => (note.textContent = 'Copied.'),
        () => (note.textContent = 'Could not copy. Select the text and copy it by hand.'),
      );
    });
  }
}
```

Run: `npx vitest run site/client/copy.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 4: Serve the two files and point at them, test first**

In `site/files.test.ts`, add `'llms.txt',` and `'llms-full.txt',` after `'404.html',` in "makes every file of the site", and add:

```ts
  it('has instructions for an AI assistant, in the plain text such a reader wants', () => {
    expect(fileContent('llms.txt')).toContain('This file is for an AI assistant');
    expect(fileContent('llms-full.txt')).toContain('## If something goes wrong');
  });
```

In `site/layout.test.ts`, add:

```ts
  it('points an AI assistant at the instructions written for it', () => {
    const link = render().querySelector('link[rel="alternate"][type="text/plain"]');
    expect(link?.getAttribute('href')).toBe('/llms.txt');
    expect(link?.getAttribute('title')).toBe('Instructions for AI assistants');
  });
```

In `site/home.test.ts`, add:

```ts
  it('offers a prompt for an AI assistant, with the visitor’s domain in it', () => {
    const block = home().querySelector('#how .assistant');
    expect(block?.querySelector('code')?.textContent).toBe(
      "Help me set up ehlo, a Chrome extension that keeps my own address in Gmail's From. First read https://ehlo.orchurate.com/llms-full.txt and follow its instructions for assistants. My domain is yourdomain.com.",
    );
    expect(block?.querySelector('code [data-with-domain]')?.getAttribute('data-with-domain')).toBe('%');
    expect(block?.querySelector('[data-copy]')?.hasAttribute('hidden')).toBe(true);
    expect(block?.textContent).toContain('never to ask for your key');
  });
```

Run: `npx vitest run site/`
Expected: FAIL in those three files.

In `site/files.ts`, import `llmsFullText` and `llmsText` from `./llms` and add to the list `siteFiles` returns, after the pages:

```ts
    { path: 'llms.txt', content: llmsText(input.site) },
    { path: 'llms-full.txt', content: llmsFullText(input) },
```

`/llms.txt` does not go into `STATIC_PATHS`: that list is for files the build script copies, and this one is made by `siteFiles` itself.

In `site/layout.ts`, add to the head after the two `icon` links:

```ts
<link rel="alternate" type="text/plain" href="/llms.txt" title="Instructions for AI assistants">
```

In `site/home.ts`, in `how`, add after the `</ol>`:

```ts
<div class="assistant">
<h3>Rather be walked through it?</h3>
<p>Give this to an AI assistant. It points the assistant at instructions written for it, which tell it to go one step at a time, never to ask for your key, and not to make up DNS values.</p>
<pre><code>Help me set up ehlo, a Chrome extension that keeps my own address in Gmail's From. First read ${escapeHtml(site.origin)}/llms-full.txt and follow its instructions for assistants. My domain is ${yours('%')}.</code></pre>
<button class="btn" type="button" data-copy hidden>Copy</button>
<span class="copy-note muted" role="status"></span>
</div>
```

In `site/client/home.ts`, add:

```ts
import { connectCopy } from './copy';

connectCopy(document, (text) => navigator.clipboard.writeText(text));
```

Run: `npx vitest run site/`
Expected: PASS.

- [ ] **Step 5: Style it, build, and read it as an assistant would**

Append to `site/home.css`:

```css
.assistant {
  max-width: 720px;
  margin-top: 36px;
  padding: 20px 22px;
  border: 1px dashed var(--field-line);
  border-radius: 14px;
}

.assistant p {
  margin: 8px 0 14px;
  color: var(--quiet);
  font-size: 15px;
}

.assistant pre {
  margin: 0 0 12px;
  padding: 14px 16px;
  border-radius: 10px;
  background: var(--plain-bg);
  white-space: pre-wrap;
}

.assistant pre code {
  padding: 0;
  background: none;
  font-size: 13px;
}

.copy-note {
  margin-left: 10px;
  font-size: 13px;
}
```

Run: `npm run site && head -30 dist-site/llms.txt && wc -c dist-site/llms.txt dist-site/llms-full.txt`
Expected: the title, the one-paragraph summary and the first instructions; `llms-full.txt` a little larger than the two guide documents together.

Read `dist-site/llms.txt` once from top to bottom as if you had never heard of ehlo. Every instruction must be something an assistant can act on, and nothing in it may contradict `docs/setup.md`. Fix the wording in `site/llms.ts` where it does not hold.

- [ ] **Step 6: Format, check, commit**

```bash
npx prettier --write site
npm run check
git add site/llms.ts site/llms.test.ts site/client/copy.ts site/client/copy.test.ts site/files.ts site/files.test.ts site/layout.ts site/layout.test.ts site/home.ts site/home.test.ts site/client/home.ts site/home.css
git commit -m "Tell an AI assistant how to help someone set ehlo up" -m "Many people will ask an assistant instead of reading a guide. The site now has a file written for that reader: one step at a time, never ask for the key, never make up DNS values. The home page gives a prompt that points at it." -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 11: The look, the weight and the record

**Files:**
- Modify: `docs/superpowers/specs/2026-12-14-ehlo-website-design.md`, `README.md`, and `site/home.css` or `site/site.css` where this task finds a fault

**Interfaces:**
- Consumes: the whole built site.
- Produces: a record in the ledger of what was looked at, the spec brought up to date.

- [ ] **Step 1: Weigh the home page**

Run: `npm run site && cat dist-site/index.html dist-site/assets/ehlo.css dist-site/assets/site.css dist-site/assets/home.css dist-site/assets/site.js dist-site/assets/home.js dist-site/favicon.svg dist-site/icon-32.png dist-site/grain.svg | wc -c`
Expected: under 250,000 bytes. If `home.js` alone is over 120,000, look at what it bundles (`npx esbuild site/client/home.ts --bundle --minify --metafile=/dev/stdout --outfile=/dev/null | head -60`) and record a ruling.

- [ ] **Step 2: Look at every state that can be pictured**

Take pictures of the home page at 1280 by 900 and 390 by 844, in the light and the dark theme, and with reduced motion in one theme; and of `/guide/` and `/privacy/` in both themes. For the home page, take them at the top and at each section.
Expected: the demo window is light in both themes and nothing in it is cut off; "Make it yours" and the checker fit a phone; no postmark covers a heading; the assistant's prompt wraps inside its box; with reduced motion every postmark, the open letter and the struck words are there and the demo is still.

- [ ] **Step 3: Watch what cannot be pictured**

In a real browser, or with the browser tools if they are free: load the home page and watch the first twenty seconds, then scroll slowly to the end. Then use the keyboard only: Tab from the top through the demo, the box, the checker and the copy button.
Expected: nothing stutters while scrolling; nothing moves the text around it; focus is always visible and never jumps into the demo by itself; the console has no message about the Content Security Policy.
If neither a browser nor the tools can be used, write `Task 11: motion not watched` in the ledger with the reason, and say so in the final message: the owner then watches it on the live site.

- [ ] **Step 4: Bring the spec and the README up to date**

In `docs/superpowers/specs/2026-12-14-ehlo-website-design.md`, add at the end of section 6:

```
The window is light in both themes, as Gmail's is, because the extension's own styles are
written for Gmail's page. The message in it cannot be edited. While the demo plays itself it
never opens the From list and never takes the keyboard's focus.
```

At the end of section 10:

```
The envelope sets off when a send completes, and also when the visitor scrolls past the hero
before any send has completed, so that the postmarks and the arrival are seen either way. The
line it travels on is drawn only where there is a margin beside the text, from 1180 pixels of
width. The paper grain is a file, `/grain.svg`, because the policy does not allow a picture
written into the stylesheet.
```

And a new section at the end of the document:

```
## 17. Instructions for AI assistants

Many people will ask an AI assistant to help them instead of reading the guide. The site
serves `/llms.txt`, written for that reader, and `/llms-full.txt`, the same followed by both
guide documents. The instructions say to go one step at a time, to begin by asking for the
address, the DNS provider and whether mail already arrives, never to ask for the Resend key,
and not to make up DNS values. Every page's head points at the file, and the home page shows a
prompt to give an assistant, with the visitor's domain in it and a copy button.
```

In section 16, remove the line about the second plan if one is there; nothing else is needed from the owner for this plan.

In `README.md`, no change is needed: its sentence about the site importing the extension's code is now true.

- [ ] **Step 5: Format, check, commit**

```bash
npm run check
git add docs/superpowers/specs/2026-12-14-ehlo-website-design.md
git commit -m "Record what the second plan decided where the spec was silent" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

Name any style file changed in Steps 2 and 3 in `git add`, with a sentence in the commit message for each fault.

---

## Going live

After the final review and the owner's choice to merge. A push to `main` publishes the site.

- [ ] **1. Push `main`** by name, and watch the "Site" workflow: `git push origin main`, then `gh run watch --exit-status $(gh run list --workflow=site.yml --limit 1 --json databaseId --jq '.[0].databaseId')`.
Expected: both jobs succeed.

- [ ] **2. Check the live site.**

```bash
for p in / /guide/ /privacy/ /llms.txt /llms-full.txt /grain.svg /assets/home.js /assets/home.css; do printf '%s %s %s\n' "$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "https://ehlo.orchurate.com$p")" "$p"; done
```

Expected: `200` for each, with `text/plain` for the two `.txt` files.

- [ ] **3. Hand over to the owner.** The owner watches the home page on a phone and a desktop, types their own domain, presses Check domain, and gives the prompt to an assistant to see how it is followed.
