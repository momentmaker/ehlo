# ehlo Signatures Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give each ehlo address its own signature, which replaces Gmail's in the compose window while that address is selected and is put back when it is not.

**Architecture:** One DOM-based cleaner (`src/signature/`) is the only way a signature ever reaches a page: the options page cleans when saving, the content script cleans again when inserting. A small module in `src/gmail/` owns the signature block of one compose window: it tells Gmail's signatures and ehlo's from the user's own writing by comparing words and picture addresses, and it never replaces what it does not recognize. The send flow only says which signature the selected address has. The signature is edited in the address form, which already survives the page's redraws.

**Tech Stack:** TypeScript 6 (strict), esbuild, Vitest 5 with jsdom, InboxSDK 2.2.37, Chrome MV3. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-12-ehlo-unified-from-design.md`, sections 3.7, 3.10, 3.13, 4.1, 4.4, 4.5, 4.6, 4.7, 7 and 8. Task 6 amends 3.7, 3.10, 4.1, 4.4 and 4.6 to match what this plan builds; the three differences from the approved text are listed under "Differences from the spec" below and need the owner's yes before execution.

## Differences from the spec

1. **The editor is in the address form, not in a panel on the card.** The options page redraws every card when a test or a domain check finishes, which would wipe a half-typed signature. The form is the one part of the page that is left alone during redraws, it already has Save, Cancel and an error line, and its "Recipients will see" preview is where the spec wants the signature shown. The card still has a **Signature** button; it opens the form for that address with the editor focused.
2. **A fourth thing is recognized as "not the user's writing":** what the signature block holds right after ehlo changed Gmail's From, when that differs from what it held just before. Gmail swaps signatures by itself for accounts that have one per address. Without this rule ehlo would take Gmail's own swap for an edit by the user and leave it there.
3. **`setSignature(html)` is joined by `knowSignatures(known)`** on the compose handle, so the flow can tell the window which signatures are ehlo's and which Gmail's without knowing how they are compared.

## Global Constraints

- American English everywhere: UI text, comments, docs, commit messages.
- No new permissions in `manifest.json`, no new dependencies in `package.json`.
- A signature is never written into a page as stored. Every path into a page goes through `cleanSignature` or `signatureFragment`. Stored Gmail signatures are only ever compared, or cleaned again before use.
- Changing the signature must never stop a send or a change of From: every entry point of the signature block catches, logs with `console.warn`, and leaves the block as it is (spec 3.13).
- ehlo touches signatures only for Gmail accounts that have at least one ehlo address.
- Test first: write the test, run it, see it fail for the stated reason, then write the code.
- Comments say why, never what. No commented-out code.
- Stage files by name. Never `git add -A` or `git add .`. Never `--no-verify`.
- Every commit message ends with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- `npm run check` (typecheck, lint, format check, tests) passes before every commit. Run `npx prettier --write` on the files a task touched before checking.

## Review Focus

1. **A signature edited only in its formatting** (the user makes a word bold). Words and picture addresses are unchanged, so it counts as unedited and is replaced on the next switch. Expected, per spec 3.7. Pinned in Task 3 ("does not count a change of formatting as an edit").
2. **Gmail rebuilding the message body** between ehlo adding a block and taking it away, so the element ehlo made is gone and another holds its content. ehlo must find the block again by what it holds. Pinned in Task 3 ("still takes its signature away after Gmail rebuilt the body").
3. **Addresses saved before signatures existed**, which have no `signatureHtml` at all. They must read as "no signature" in the flow, the form and the card. Pinned in Tasks 4 and 5.
4. **Two compose windows open at once.** Each keeps its own record of what it opened with. Pinned in Task 3 ("keeps a separate record for each window").
5. **Hostile or oversized content pasted into the editor**, from a web page or a word processor. Nothing uncleaned may enter the options page, and a picture that is dropped must be mentioned. Pinned in Task 5 ("cleans what is pasted before it enters the page").

What no unit test can show, and the live checks in Task 6 must: whether changing the block leaves a draft behind in an untouched window; whether Gmail swaps signatures at the moment its From changes or a moment later; where Gmail keeps its own signature in a reply whose quoted text is folded away.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/signature/clean-signature.ts` (new) | Clean signature HTML, build it as nodes, and reduce it to a key of words and picture addresses |
| `src/gmail/signature-block.ts` (new) | The signature block of one compose window: find, recognize, replace, put back |
| `src/options/signature-editor.ts` (new) | The editing field: paste cleaning, Gmail's signature on offer |
| `src/types.ts`, `src/settings/schema.ts`, `src/settings/store.ts` | `Identity.signatureHtml`, its size limit, and Gmail's signatures per account and address |
| `src/background/protocol.ts`, `router.ts`, `src/gmail/background-client.ts` | The `ehlo/report-signature` request, and `gmailSignatures` in the compose config |
| `src/send/compose-handle.ts`, `src/gmail/compose-handle.ts` | `knowSignatures` and `setSignature` on the handle |
| `src/send/send-flow.ts`, `src/gmail/content.ts` | When a signature is set; reporting what Gmail uses |
| `src/options/address-form-model.ts`, `address-form.ts`, `address-views.ts`, `options.ts`, `options.css` | The signature in the form, its preview, and the card's button |
| `docs/setup.md`, `docs/manual-test.md`, `README.md`, the spec | What the user reads and checks |

---

### Task 1: The cleaner

**Files:**
- Create: `src/signature/clean-signature.ts`
- Test: `src/signature/clean-signature.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `cleanSignature(html: string): string`
  - `signatureFragment(html: string, doc: Document): DocumentFragment` — the cleaned signature as nodes owned by `doc`
  - `keyOfSignature(html: string): string` — equal for equal words and picture addresses, whatever the markup
  - `isBlankSignature(html: string): boolean`
  - `BLANK_SIGNATURE_KEY: string`

- [ ] **Step 1: Write the failing tests**

Create `src/signature/clean-signature.test.ts`:

```ts
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  BLANK_SIGNATURE_KEY,
  cleanSignature,
  isBlankSignature,
  keyOfSignature,
  signatureFragment,
} from './clean-signature';

const REALISTIC =
  '<table border="0" cellpadding="0" cellspacing="0"><tbody><tr>' +
  '<td valign="top"><img src="https://example.com/logo.png" alt="Logo" width="48" height="48"></td>' +
  '<td style="padding-left: 10px; font-family: Arial, sans-serif; font-size: 12px">' +
  '<b>Ada Lovelace</b><br>Engine Co.<br>' +
  '<a href="https://example.com/" target="_blank" rel="noopener noreferrer">example.com</a>' +
  '</td></tr></tbody></table>';

function withAttribute(tag: string, name: string, value: string, text = ''): string {
  const element = document.createElement(tag);
  element.setAttribute(name, value);
  element.textContent = text;
  return element.outerHTML;
}

describe('cleanSignature', () => {
  it('keeps plain formatting', () => {
    const html = '<div><b>Ada</b> <i>Lovelace</i><br><span>Engine Co.</span></div>';
    expect(cleanSignature(html)).toBe(html);
  });

  it('keeps a realistic signature as it is', () => {
    expect(cleanSignature(REALISTIC)).toBe(REALISTIC);
  });

  it('keeps links to the web and to mail, and makes them open safely', () => {
    expect(cleanSignature('<a href="https://example.com/a?b=1">site</a>')).toBe(
      '<a href="https://example.com/a?b=1" target="_blank" rel="noopener noreferrer">site</a>',
    );
    expect(cleanSignature('<a href="mailto:ada@example.com">mail</a>')).toContain(
      'href="mailto:ada@example.com"',
    );
    expect(cleanSignature('<a href="http://example.com/">old</a>')).toContain(
      'href="http://example.com/"',
    );
  });

  it.each([
    'javascript:alert(1)',
    ' jAvAsCrIpT:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:x',
    'file:///etc/passwd',
    'chrome-extension://abc/page.html',
    '/relative',
    '',
  ])('drops a link to %j but keeps its words', (href) => {
    expect(cleanSignature(withAttribute('a', 'href', href, 'words'))).toBe('words');
  });

  it('keeps a picture that loads from an https address, with its size and description', () => {
    expect(
      cleanSignature(
        '<img src="https://example.com/logo.png" alt="Logo" width="120" height="40" class="x" onerror="alert(1)" srcset="https://evil.example/x.png 2x">',
      ),
    ).toBe('<img src="https://example.com/logo.png" alt="Logo" width="120" height="40">');
  });

  it.each([
    'http://example.com/logo.png',
    'data:image/png;base64,AAAA',
    'blob:https://mail.google.com/1f0e',
    'cid:logo',
    'logo.png',
    '',
  ])('drops a picture whose address is %j', (src) => {
    expect(cleanSignature(withAttribute('img', 'src', src))).toBe('');
  });

  it.each([
    '<script>alert(1)</script>',
    '<style>@import "https://evil.example/x.css";</style>',
    '<iframe src="https://evil.example"></iframe>',
    '<object data="https://evil.example"></object>',
    '<embed src="https://evil.example">',
    '<form action="https://evil.example"><input name="q"><button>Go</button></form>',
    '<link rel="stylesheet" href="https://evil.example/x.css">',
    '<meta http-equiv="refresh" content="0;url=https://evil.example">',
    '<base href="https://evil.example/">',
    '<svg><script>alert(1)</script><a href="https://evil.example">x</a></svg>',
    '<math><mi>x</mi></math>',
    '<video src="https://evil.example/a.mp4"></video>',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>"></p></noscript>',
    '<template><b>hidden</b></template>',
    '<!-- a comment -->',
  ])('drops %s whole', (hostile) => {
    expect(cleanSignature(`before${hostile}after`)).toBe('beforeafter');
  });

  it('drops a wrapper it does not know but keeps what is inside', () => {
    expect(cleanSignature('<article><marquee>Hi <b>there</b></marquee></article>')).toBe(
      'Hi <b>there</b>',
    );
  });

  it('drops event handlers and every attribute it was not told to keep', () => {
    expect(
      cleanSignature(
        '<div onclick="alert(1)" id="x" class="y" contenteditable="true" data-smartmail="gmail_signature" dir="ltr">Hi</div>',
      ),
    ).toBe('<div dir="ltr">Hi</div>');
  });

  it('keeps a table with its layout', () => {
    const html =
      '<table width="100%" border="0" cellpadding="4" cellspacing="0"><tbody><tr>' +
      '<td width="60" valign="top">A</td><td colspan="2" bgcolor="#eeeeee">B</td>' +
      '</tr></tbody></table>';
    expect(cleanSignature(html)).toBe(html);
  });

  it('keeps the styles that only change how text looks', () => {
    const html =
      '<span style="color: #333; font-family: Arial, sans-serif; font-size: 12px; margin-top: 4px; border-left: 2px solid rgb(200, 0, 0)">x</span>';
    expect(cleanSignature(html)).toBe(html);
  });

  it.each([
    'background: url(https://evil.example/x.png)',
    'background-image: url("https://evil.example/x.png")',
    'background-color: u\\rl(https://evil.example/x.png)',
    'width: expression(alert(1))',
    'position: fixed',
    'top: 0',
    'z-index: 9999',
    'display: none',
    'behavior: url(x.htc)',
    'color: var(--x)',
    'width: calc(100% - 1px)',
    'color: red /* x */',
    'color: r\\65 d',
    'content: "x"',
    '-webkit-mask: url(x)',
    'color: red}body{display:none',
  ])('drops the style "%s" and keeps the safe one beside it', (declaration) => {
    const html = withAttribute('span', 'style', `font-size: 12px; ${declaration}`, 'x');
    expect(cleanSignature(html)).toBe('<span style="font-size: 12px">x</span>');
  });

  it('survives nesting deeper than any signature needs', () => {
    const deep = `${'<div>'.repeat(2000)}x${'</div>'.repeat(2000)}`;
    expect(cleanSignature(deep)).not.toContain('x');
  });

  it('reads input far larger than any signature as nothing', () => {
    expect(cleanSignature('a'.repeat(200_001))).toBe('');
  });

  it('gives the same result when cleaned again', () => {
    const once = cleanSignature(`<div onclick="x">${REALISTIC}<script>1</script></div>`);
    expect(cleanSignature(once)).toBe(once);
  });
});

describe('signatureFragment', () => {
  it('builds the cleaned signature as nodes of the page it is for', () => {
    const holder = document.createElement('div');
    holder.append(signatureFragment('<b onclick="x">Ada</b><script>1</script>', document));
    expect(holder.innerHTML).toBe('<b>Ada</b>');
    expect(holder.firstElementChild?.ownerDocument).toBe(document);
  });
});

describe('keyOfSignature', () => {
  it('is the same for the same words and pictures in different markup', () => {
    expect(keyOfSignature('<div>Ada Lovelace</div><div>Engine&nbsp;Co.</div>')).toBe(
      keyOfSignature('<p><b>Ada</b> Lovelace<br>\n  Engine Co.</p>'),
    );
  });

  it('differs when a word differs', () => {
    expect(keyOfSignature('<div>Ada Lovelace</div>')).not.toBe(
      keyOfSignature('<div>Ada Byron</div>'),
    );
  });

  it('differs when a picture differs', () => {
    expect(keyOfSignature('<img src="https://example.com/a.png">')).not.toBe(
      keyOfSignature('<img src="https://example.com/b.png">'),
    );
  });

  it('reads an empty block, in any of the ways Gmail leaves one, as blank', () => {
    for (const empty of ['', '<br>', '<div><br></div>', ' &nbsp; ']) {
      expect(keyOfSignature(empty)).toBe(BLANK_SIGNATURE_KEY);
      expect(isBlankSignature(empty)).toBe(true);
    }
    expect(isBlankSignature('<div>x</div>')).toBe(false);
    expect(isBlankSignature('<img src="https://example.com/a.png">')).toBe(false);
  });
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npx vitest run src/signature/clean-signature.test.ts`
Expected: FAIL, the file cannot be loaded because `./clean-signature` does not exist.

- [ ] **Step 3: Write the cleaner**

Create `src/signature/clean-signature.ts`:

```ts
// A signature is written into Gmail's page and into ehlo's own options page, so nothing in it is
// taken on trust: what is kept is rebuilt piece by piece from the lists below.

const MAX_INPUT = 200_000;
const MAX_DEPTH = 40;
const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const ELEMENT = 1;
const TEXT = 3;

export const BLANK_SIGNATURE_KEY = JSON.stringify(['', []]);

const KEPT = new Set(
  (
    'a b strong i em u s strike del br p div span font img table thead tbody tfoot tr td th ' +
    'ul ol li blockquote hr small sub sup center h1 h2 h3 h4 h5 h6'
  ).split(' '),
);

// Dropped together with everything inside. Any other element goes but its contents stay.
const DROPPED_WHOLE = new Set(
  (
    'script style iframe frame frameset object embed applet link meta base title head form ' +
    'input button textarea select option noscript template audio video source track canvas ' +
    'map area dialog'
  ).split(' '),
);

const SIZE = /^\d{1,4}%?$/;
const COLOR = /^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i;
const EVERYWHERE: Record<string, RegExp> = {
  dir: /^(ltr|rtl|auto)$/i,
  align: /^(left|right|center|justify)$/i,
};
const CELL: Record<string, RegExp> = {
  width: SIZE,
  height: SIZE,
  colspan: SIZE,
  rowspan: SIZE,
  valign: /^(top|middle|bottom|baseline)$/i,
  bgcolor: COLOR,
};
const BY_ELEMENT: Record<string, Record<string, RegExp>> = {
  img: { alt: /^[^\n]{0,200}$/, width: SIZE, height: SIZE },
  table: { width: SIZE, border: SIZE, cellpadding: SIZE, cellspacing: SIZE, bgcolor: COLOR },
  td: CELL,
  th: CELL,
  font: { color: COLOR, size: /^[+-]?[1-7]$/, face: /^[\w ,'"-]{1,100}$/ },
};

const SIDES = ['', '-top', '-right', '-bottom', '-left'];
const STYLE_PROPERTIES = new Set([
  'color',
  'background-color',
  'font',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'text-decoration',
  'text-align',
  'text-transform',
  'line-height',
  'letter-spacing',
  'vertical-align',
  'white-space',
  'width',
  'height',
  'max-width',
  'border-collapse',
  'border-spacing',
  'border-radius',
  ...SIDES.flatMap((side) => [`margin${side}`, `padding${side}`, `border${side}`]),
]);
const SAFE_FUNCTIONS = new Set(['rgb', 'rgba', 'hsl', 'hsla']);
// A backslash can spell a function name the check below would not see, and a comment can split
// one in two.
const NEVER_IN_A_VALUE = /[\\<>{}@]|\/\*/;

function cleanStyle(style: string): string {
  const kept: string[] = [];
  for (const declaration of style.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    const property = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration.slice(colon + 1).trim();
    if (!STYLE_PROPERTIES.has(property) || value === '' || value.length > 200) continue;
    if (NEVER_IN_A_VALUE.test(value)) continue;
    const called = [...value.matchAll(/([a-z-]+)\s*\(/gi)].map((match) =>
      (match[1] ?? '').toLowerCase(),
    );
    if (called.length !== value.split('(').length - 1) continue;
    if (called.some((name) => !SAFE_FUNCTIONS.has(name))) continue;
    kept.push(`${property}: ${value}`);
  }
  return kept.join('; ');
}

// Null unless the value is a whole address with one of the schemes.
function addressOf(value: string | null, schemes: string[]): string | null {
  if (value === null) return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  return schemes.includes(url.protocol) ? url.href : null;
}

// Null when the element cannot be kept: a link that leads nowhere safe, a picture that would
// not load from an https address.
function cleanElement(element: Element, doc: Document): HTMLElement | null {
  const tag = element.localName;
  const clean = doc.createElement(tag);
  if (tag === 'a') {
    const href = addressOf(element.getAttribute('href'), ['http:', 'https:', 'mailto:']);
    if (href === null) return null;
    clean.setAttribute('href', href);
    clean.setAttribute('target', '_blank');
    clean.setAttribute('rel', 'noopener noreferrer');
  }
  if (tag === 'img') {
    const src = addressOf(element.getAttribute('src'), ['https:']);
    if (src === null) return null;
    clean.setAttribute('src', src);
  }
  for (const [name, pattern] of Object.entries({ ...EVERYWHERE, ...BY_ELEMENT[tag] })) {
    const value = element.getAttribute(name)?.trim();
    if (value !== undefined && pattern.test(value)) clean.setAttribute(name, value);
  }
  const style = cleanStyle(element.getAttribute('style') ?? '');
  if (style !== '') clean.setAttribute('style', style);
  return clean;
}

function cleanInto(source: Node, target: Node, doc: Document, depth: number): void {
  for (const child of source.childNodes) {
    if (child.nodeType === TEXT) {
      target.appendChild(doc.createTextNode(child.nodeValue ?? ''));
      continue;
    }
    if (child.nodeType !== ELEMENT) continue;
    const element = child as Element;
    if (element.namespaceURI !== HTML_NAMESPACE || depth >= MAX_DEPTH) continue;
    const tag = element.localName;
    if (DROPPED_WHOLE.has(tag)) continue;
    const kept = KEPT.has(tag) ? cleanElement(element, doc) : null;
    if (tag === 'img') {
      if (kept !== null) target.appendChild(kept);
      continue;
    }
    cleanInto(element, kept ?? target, doc, depth + 1);
    if (kept !== null) target.appendChild(kept);
  }
}

// Built in a document of its own, where no picture loads and no script runs.
function cleaned(html: string): HTMLElement {
  const parsed = new DOMParser().parseFromString(
    html.length > MAX_INPUT ? '' : html,
    'text/html',
  );
  const holder = parsed.createElement('div');
  cleanInto(parsed.body, holder, parsed, 0);
  return holder;
}

export function cleanSignature(html: string): string {
  return cleaned(html).innerHTML;
}

export function signatureFragment(html: string, doc: Document): DocumentFragment {
  const fragment = doc.createDocumentFragment();
  for (const node of cleaned(html).childNodes) fragment.appendChild(doc.importNode(node, true));
  return fragment;
}

// Words and picture addresses, not markup: Gmail tidies the HTML it is given, and that must not
// read as the user having edited their signature.
export function keyOfSignature(html: string): string {
  const holder = cleaned(html);
  const words = (holder.textContent ?? '').replace(/\s+/g, '');
  const pictures = [...holder.querySelectorAll('img')].map((img) => img.getAttribute('src') ?? '');
  return JSON.stringify([words, pictures]);
}

export function isBlankSignature(html: string): boolean {
  return keyOfSignature(html) === BLANK_SIGNATURE_KEY;
}
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `npx vitest run src/signature/clean-signature.test.ts`
Expected: PASS, every test.

- [ ] **Step 5: Commit**

```bash
npx prettier --write src/signature/clean-signature.ts src/signature/clean-signature.test.ts
npm run check
git add src/signature/clean-signature.ts src/signature/clean-signature.test.ts
git commit -m "Clean signature HTML before it can reach a page

A signature is HTML the user pastes, and it is written into Gmail's page
and into the options page. Nothing in it is kept by default: elements,
attributes, link schemes and style declarations each come from a list.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 2: Where signatures are kept, and how they travel

**Files:**
- Modify: `src/types.ts`, `src/settings/schema.ts`, `src/settings/store.ts`, `src/background/protocol.ts`, `src/background/router.ts`, `src/gmail/background-client.ts`, `src/send/send-flow.ts` (one constant)
- Test: `src/settings/schema.test.ts`, `src/settings/store.test.ts`, `src/background/protocol.test.ts`, `src/background/router.test.ts`, `src/gmail/background-client.test.ts`, and the config literals in `src/send/send-flow.test.ts` and `src/gmail/sent-place.test.ts`

**Interfaces:**
- Consumes: nothing from Task 1. The service worker has no DOM, so it stores what the content script reports without cleaning it; every reader cleans or only compares.
- Produces:
  - `Identity.signatureHtml?: string | null`
  - `ComposeConfig.gmailSignatures: string[]`
  - `IdentityInput.signatureHtml: string | null`, `MAX_SIGNATURE_HTML = 20_000`
  - `store.getGmailSignatures(): Promise<Record<string, Record<string, string>>>` — by lowercased Gmail account, then lowercased address
  - `store.saveGmailSignature(gmailAccount: string, address: string, html: string): Promise<void>`
  - `MAX_GMAIL_SIGNATURES = 50`
  - request `{ type: 'ehlo/report-signature'; gmailAccount: string; address: string; html: unknown }`
  - `client.reportSignature(gmailAccount: string, address: string, html: string): Promise<void>`

- [ ] **Step 1: Write the failing tests**

In `src/settings/schema.test.ts`, add `signatureHtml: null` to the shared `input` object:

```ts
const input = {
  gmailAccount: 'me@gmail.com',
  address: 'me@example.com',
  displayName: 'Me Example',
  replyTo: null,
  signatureHtml: null,
};
```

Add `MAX_SIGNATURE_HTML` to that file's import from `./schema`, and add inside `describe('validateIdentity', …)`:

```ts
  it('accepts a signature, and refuses one too long to keep', () => {
    expect(validateIdentity({ ...input, signatureHtml: '<div>Me</div>' }, [])).toBeNull();
    expect(
      validateIdentity({ ...input, signatureHtml: 'x'.repeat(MAX_SIGNATURE_HTML + 1) }, []),
    ).toBe('That signature is too long for ehlo to keep. Shorten it and save again.');
  });
```

In `src/settings/store.test.ts`, add `MAX_GMAIL_SIGNATURES` to the import from `./store` and append:

```ts
describe("Gmail's signatures", () => {
  it('starts with none', async () => {
    expect(await createStore(memoryArea()).getGmailSignatures()).toEqual({});
  });

  it('keeps the latest signature per account and address, whatever the letter case', async () => {
    const store = createStore(memoryArea());
    await store.saveGmailSignature('Me@Gmail.com', 'Old@Elsewhere.org', '<div>A</div>');
    await store.saveGmailSignature('me@gmail.com', 'old@elsewhere.org', '<div>B</div>');
    await store.saveGmailSignature('me@gmail.com', 'me@gmail.com', '<div>C</div>');
    await store.saveGmailSignature('other@gmail.com', 'other@gmail.com', '<div>D</div>');
    expect(await store.getGmailSignatures()).toEqual({
      'me@gmail.com': { 'old@elsewhere.org': '<div>B</div>', 'me@gmail.com': '<div>C</div>' },
      'other@gmail.com': { 'other@gmail.com': '<div>D</div>' },
    });
  });

  it('keeps only the most recent addresses of an account', async () => {
    const store = createStore(memoryArea());
    for (let n = 0; n <= MAX_GMAIL_SIGNATURES; n += 1) {
      await store.saveGmailSignature('me@gmail.com', `a${n}@x.example`, '<div>s</div>');
    }
    const kept = Object.keys((await store.getGmailSignatures())['me@gmail.com'] ?? {});
    expect(kept).toHaveLength(MAX_GMAIL_SIGNATURES);
    expect(kept).not.toContain('a0@x.example');
  });

  it('reads damaged data as none', async () => {
    const store = createStore(
      memoryArea({
        gmailSignatures: {
          'me@gmail.com': { 'a@x.example': 7, 'b@x.example': '<b>B</b>' },
          'other@gmail.com': 'nope',
        },
      }),
    );
    expect(await store.getGmailSignatures()).toEqual({
      'me@gmail.com': { 'b@x.example': '<b>B</b>' },
    });
  });
});
```

In `src/background/protocol.test.ts`, add inside the `describe`:

```ts
  it('accepts a report of a signature Gmail uses', () => {
    expect(
      isBackgroundRequest({
        type: 'ehlo/report-signature',
        gmailAccount: 'me@gmail.com',
        address: 'me@gmail.com',
        html: '<div>Me</div>',
      }),
    ).toBe(true);
  });
```

In `src/background/router.test.ts`, change the expected config of the first test to include the new list:

```ts
    expect(config).toEqual({
      identities: [WORK],
      settings: { undoSeconds: 5, blindCopy: true },
      dismissedNudges: [],
      gmailSignatures: [],
    });
```

and add inside `describe('router', …)`:

```ts
  it("includes the signatures Gmail was seen to use for that account, and no other's", async () => {
    const { store, route } = setup();
    await store.saveGmailSignature(GMAIL, GMAIL, '<div>Mine</div>');
    await store.saveGmailSignature('other@gmail.com', 'other@gmail.com', '<div>Theirs</div>');
    const config = (await route({
      type: 'ehlo/get-compose-config',
      gmailAccount: 'ME@gmail.com',
    })) as ComposeConfig;
    expect(config.gmailSignatures).toEqual(['<div>Mine</div>']);
  });

  it('stores a signature Gmail was seen to use', async () => {
    const { store, route } = setup();
    await route({
      type: 'ehlo/report-signature',
      gmailAccount: GMAIL,
      address: 'old@elsewhere.org',
      html: '<div>Old</div>',
    });
    expect(await store.getGmailSignatures()).toEqual({
      [GMAIL]: { 'old@elsewhere.org': '<div>Old</div>' },
    });
  });

  it.each([
    ['an account that is no address', { gmailAccount: 'me' }],
    ['an address that is no address', { address: 'old' }],
    ['a signature that is not text', { html: { toString: () => '<div>x</div>' } }],
    ['an empty signature', { html: '' }],
    ['a signature too long to keep', { html: 'x'.repeat(20_001) }],
  ])('ignores a signature report with %s', async (_what, wrong) => {
    const { store, route } = setup();
    await route({
      type: 'ehlo/report-signature',
      gmailAccount: GMAIL,
      address: 'old@elsewhere.org',
      html: '<div>Old</div>',
      ...wrong,
    });
    expect(await store.getGmailSignatures()).toEqual({});
  });
```

In `src/gmail/background-client.test.ts`, add next to the test "reports aliases and dismissed nudges":

```ts
  it('reports a signature Gmail uses', async () => {
    const { client, sendToBackground } = setup(async () => ({ status: 'ok', value: undefined }));
    await client.reportSignature('me@gmail.com', 'old@elsewhere.org', '<div>Old</div>');
    expect(sendToBackground).toHaveBeenLastCalledWith({
      type: 'ehlo/report-signature',
      gmailAccount: 'me@gmail.com',
      address: 'old@elsewhere.org',
      html: '<div>Old</div>',
    });
  });
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npx vitest run src/settings src/background src/gmail/background-client.test.ts`
Expected: FAIL. `getGmailSignatures` and `reportSignature` are not functions, the `ehlo/report-signature` request is rejected, the config has no `gmailSignatures`, and the too-long signature is accepted.

- [ ] **Step 3: Write the code**

In `src/types.ts`, add to `Identity` after `color`:

```ts
  // Cleaned HTML. Absent on an address saved before signatures existed.
  signatureHtml?: string | null;
```

and to `ComposeConfig` after `dismissedNudges`:

```ts
  // Signatures Gmail has been seen to use for this account. They come from Gmail's page and are
  // only ever compared, never written into a page.
  gmailSignatures: string[];
```

In `src/settings/schema.ts`, add below `MAX_UNDO_SECONDS`:

```ts
export const MAX_SIGNATURE_HTML = 20_000;
```

add `signatureHtml: string | null;` as the last member of `IdentityInput`, and in `validateIdentity`, before the duplicate check:

```ts
  if (input.signatureHtml !== null && input.signatureHtml.length > MAX_SIGNATURE_HTML) {
    return 'That signature is too long for ehlo to keep. Shorten it and save again.';
  }
```

In `src/settings/store.ts`, add below `MAX_DISMISSED_NUDGES`:

```ts
export const MAX_GMAIL_SIGNATURES = 50;

type SignaturesByAccount = Record<string, Record<string, string>>;
```

add inside `createStore`, below `readDomainChecks`:

```ts
  async function readGmailSignatures(): Promise<SignaturesByAccount> {
    const stored = await readRecord<unknown>('gmailSignatures');
    const known: SignaturesByAccount = {};
    for (const [account, byAddress] of Object.entries(stored)) {
      if (typeof byAddress !== 'object' || byAddress === null || Array.isArray(byAddress)) continue;
      known[account] = Object.fromEntries(
        Object.entries(byAddress as Record<string, unknown>).filter(
          (entry): entry is [string, string] => typeof entry[1] === 'string',
        ),
      );
    }
    return known;
  }
```

and add to the returned object, after `dismissNudge`:

```ts
    getGmailSignatures(): Promise<SignaturesByAccount> {
      return readGmailSignatures();
    },

    async saveGmailSignature(gmailAccount: string, address: string, html: string): Promise<void> {
      const all = await readGmailSignatures();
      const account = gmailAccount.toLowerCase();
      const others = Object.entries(all[account] ?? {}).filter(
        ([known]) => known !== address.toLowerCase(),
      );
      const kept: [string, string][] = [...others, [address.toLowerCase(), html]];
      await area.set({
        gmailSignatures: {
          ...all,
          [account]: Object.fromEntries(kept.slice(-MAX_GMAIL_SIGNATURES)),
        },
      });
    },
```

In `src/background/protocol.ts`, add to the `BackgroundRequest` union, after the `report-aliases` member:

```ts
  | { type: 'ehlo/report-signature'; gmailAccount: string; address: string; html: unknown }
```

and `'ehlo/report-signature',` to `REQUEST_TYPES` after `'ehlo/report-aliases',`.

In `src/background/router.ts`, import `MAX_SIGNATURE_HTML` from `../settings/schema`, load the signatures with the rest of the config, and answer the new request:

```ts
        const [identities, connections, settings, dismissedNudges, gmailSignatures] =
          await Promise.all([
            deps.store.getIdentities(),
            deps.store.getConnections(),
            deps.store.getSettings(),
            deps.store.getDismissedNudges(),
            deps.store.getGmailSignatures(),
          ]);
```

```ts
          settings,
          dismissedNudges,
          gmailSignatures: Object.values(gmailSignatures[request.gmailAccount.toLowerCase()] ?? {}),
        };
```

```ts
      case 'ehlo/report-signature': {
        const { gmailAccount, address, html } = request;
        if (!isValidAddress(gmailAccount) || !isValidAddress(address)) return undefined;
        if (typeof html !== 'string' || html === '' || html.length > MAX_SIGNATURE_HTML) {
          return undefined;
        }
        return deps.store.saveGmailSignature(gmailAccount, address, html);
      }
```

In `src/gmail/background-client.ts`, add to `BackgroundClient`, after `reportAliases`:

```ts
  reportSignature(gmailAccount: string, address: string, html: string): Promise<void>;
```

and to the returned object:

```ts
    reportSignature: (gmailAccount, address, html) =>
      ask({ type: 'ehlo/report-signature', gmailAccount, address, html }),
```

Add `gmailSignatures: [],` to every `ComposeConfig` literal the typecheck now reports: `NO_IDENTITIES` in `src/send/send-flow.ts`, `DEFAULT_CONFIG` in `src/send/send-flow.test.ts`, and the config objects in `src/gmail/sent-place.test.ts` and `src/gmail/background-client.test.ts`.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm run typecheck && npx vitest run src/settings src/background src/gmail src/send`
Expected: no type errors, and PASS.

- [ ] **Step 5: Commit**

```bash
npx prettier --write src/types.ts src/settings src/background src/gmail/background-client.ts src/gmail/background-client.test.ts src/gmail/sent-place.test.ts src/send/send-flow.ts src/send/send-flow.test.ts
npm run check
git add src/types.ts src/settings/schema.ts src/settings/schema.test.ts src/settings/store.ts src/settings/store.test.ts src/background/protocol.ts src/background/protocol.test.ts src/background/router.ts src/background/router.test.ts src/gmail/background-client.ts src/gmail/background-client.test.ts src/gmail/sent-place.test.ts src/send/send-flow.ts src/send/send-flow.test.ts
git commit -m "Keep a signature per address, and the ones Gmail was seen to use

The compose window needs both: ehlo's own signatures to put in, and
Gmail's to tell them apart from something the user typed. Gmail's come
from its page, so they are stored as reported and never written into a
page as they are.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---
### Task 3: The signature block of a compose window

**Files:**
- Create: `src/gmail/signature-block.ts`
- Modify: `src/send/compose-handle.ts` (one exported type)
- Test: `src/gmail/signature-block.test.ts`

**Interfaces:**
- Consumes: `cleanSignature`, `isBlankSignature`, `keyOfSignature`, `signatureFragment`, `BLANK_SIGNATURE_KEY` (Task 1); `MAX_SIGNATURE_HTML` (Task 2).
- Produces:
  - `KnownSignatures { ehlo: string[]; gmail: string[] }`, exported from `src/send/compose-handle.ts`
  - `createSignatureBlock(deps: SignatureBlockDeps): SignatureBlock`
  - `SignatureBlockDeps { body(): HTMLElement; gmailFrom(): string; onGmailSignature(address: string, html: string): void }`
  - `SignatureBlock { know(known): void; set(html: string | null): void; whileGmailActs(act: () => void): void; gmailActed(): void }`

The rules, from spec 3.7 as amended in Task 6:

- The block is `[data-smartmail="gmail_signature"]` in the body and not inside `.gmail_quote`.
- A block may be replaced when it is blank, or holds one of ehlo's signatures, or one Gmail is known to use, or what Gmail put in this window (at opening, when nobody had written yet, or right after its From changed), or what was there before ehlo first changed it. Anything else is the user's and stays.
- "Put back" acts only on a block that holds one of ehlo's signatures. It restores what was there before ehlo first changed the block in this window; when ehlo has no record, it empties the block, unless that signature is also one of Gmail's.
- A window with no block gets one after the user's text and before quoted text, and putting back removes it.
- No method throws.

- [ ] **Step 1: Add the shared type**

In `src/send/compose-handle.ts`, add above `ComposeHandle`:

```ts
// The signatures that are not the user's own writing.
export interface KnownSignatures {
  // The signatures of this account's ehlo addresses.
  ehlo: string[];
  // Signatures Gmail has been seen to put in a message for this account.
  gmail: string[];
}
```

- [ ] **Step 2: Write the failing tests**

Create `src/gmail/signature-block.test.ts`:

```ts
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KnownSignatures } from '../send/compose-handle';
import { createSignatureBlock } from './signature-block';

const GMAIL = 'me@gmail.com';
const FROM_GMAIL = '<div dir="ltr">Ada, from Gmail</div>';
const WORK = '<div><b>Ada</b> at Work</div>';
const OTHER = '<div>Ada elsewhere</div>';
const BLOCK = '[data-smartmail="gmail_signature"]';
const EMPTY_LINE = '<div><br></div>';

function block(html: string): string {
  return `<div dir="ltr" class="gmail_signature" data-smartmail="gmail_signature">${html}</div>`;
}

const QUOTE = `<div class="gmail_quote"><blockquote>Earlier${block('<div>Their signature</div>')}</blockquote></div>`;

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function build(bodyHtml: string, known: Partial<KnownSignatures> = {}) {
  const body = document.createElement('div');
  body.innerHTML = bodyHtml;
  document.body.append(body);
  let gmailFrom = GMAIL;
  const onGmailSignature = vi.fn<(address: string, html: string) => void>();
  const signature = createSignatureBlock({
    body: () => body,
    gmailFrom: () => gmailFrom,
    onGmailSignature,
  });
  signature.know({ ehlo: [WORK, OTHER], gmail: [], ...known });
  const own = (): HTMLElement | null =>
    [...body.querySelectorAll<HTMLElement>(BLOCK)].find(
      (found) => found.closest('.gmail_quote') === null,
    ) ?? null;
  return {
    body,
    signature,
    onGmailSignature,
    own,
    // What Gmail does by itself when its From changes in an account with a signature per address.
    gmailSwitchesTo: (address: string, html: string) => {
      gmailFrom = address;
      const mine = own();
      if (mine) mine.innerHTML = html;
    },
  };
}

describe('putting a signature in', () => {
  it('replaces the one a new window opened with', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(WORK);
  });

  it('switches from one ehlo signature to another', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    signature.set(OTHER);
    expect(own()?.innerHTML).toBe(OTHER);
  });

  it('fills an empty block', () => {
    const { signature, own } = build(`<div>Dear Bob</div>${block('<br>')}`);
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(WORK);
  });

  it('replaces a signature Gmail was seen to use, even in a window that already holds text', () => {
    const { signature, own } = build(`<div>Dear Bob</div>${block(FROM_GMAIL)}`, {
      gmail: [FROM_GMAIL],
    });
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(WORK);
  });

  it('leaves a signature it does not recognize in a window that already holds text', () => {
    const typed = '<div>Something of my own</div>';
    const { signature, own } = build(`<div>Dear Bob</div>${block(typed)}`);
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(typed);
  });

  it('leaves a signature the user has edited', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    const edited = '<div>Ada at Work, written by hand</div>';
    (own() as HTMLElement).innerHTML = edited;
    signature.set(OTHER);
    expect(own()?.innerHTML).toBe(edited);
    signature.set(null);
    expect(own()?.innerHTML).toBe(edited);
  });

  it('does not count a change of formatting as an edit', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    (own() as HTMLElement).innerHTML = '<p>Ada at <i>Work</i></p>';
    signature.set(OTHER);
    expect(own()?.innerHTML).toBe(OTHER);
  });

  it('writes nothing when the block already says the same', () => {
    const same = '<p>Ada at Work</p>';
    const { signature, own } = build(EMPTY_LINE + block(same));
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(same);
  });

  it('cleans what it puts in', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL), {
      ehlo: ['<div onclick="x">Ada<script>1</script></div>'],
    });
    signature.set('<div onclick="x">Ada<script>1</script></div>');
    expect(own()?.innerHTML).toBe('<div>Ada</div>');
  });

  it('adds a block after the user’s text and before quoted text when there is none', () => {
    const { signature, body, own } = build(`<div>Hi</div>${QUOTE}`);
    signature.set(WORK);
    expect([...body.children].map((child) => child.className)).toEqual([
      '',
      '',
      'gmail_signature',
      'gmail_quote',
    ]);
    expect(own()?.innerHTML).toBe(WORK);
    expect(body.querySelector('.gmail_quote')?.textContent).toContain('Their signature');
  });

  it('adds a block at the end when there is no quoted text', () => {
    const { signature, body } = build('<div>Hi</div>');
    signature.set(WORK);
    expect(body.lastElementChild?.matches(BLOCK)).toBe(true);
  });

  it('never touches a signature inside quoted text', () => {
    const { signature, body, own } = build(QUOTE);
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(WORK);
    expect(body.querySelector(`.gmail_quote ${BLOCK}`)?.innerHTML).toBe(
      '<div>Their signature</div>',
    );
  });

  it('treats a blank signature as none', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set('<div><br></div>');
    expect(own()?.innerHTML).toBe(FROM_GMAIL);
  });
});

describe('putting back what was there', () => {
  it('restores the signature the window opened with', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    signature.set(OTHER);
    signature.set(null);
    expect(own()?.innerHTML).toBe(FROM_GMAIL);
  });

  it('can go back and forth', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    signature.set(null);
    signature.set(OTHER);
    expect(own()?.innerHTML).toBe(OTHER);
    signature.set(null);
    expect(own()?.innerHTML).toBe(FROM_GMAIL);
  });

  it('empties a block that was empty', () => {
    const { signature, own } = build(`<div>Dear Bob</div>${block('')}`);
    signature.set(WORK);
    signature.set(null);
    expect(own()?.innerHTML).toBe('');
  });

  it('removes the block it added, and its empty line', () => {
    const { signature, body } = build(`<div>Hi</div>${QUOTE}`);
    const before = body.innerHTML;
    signature.set(WORK);
    signature.set(null);
    expect(body.innerHTML).toBe(before);
  });

  it('still takes its signature away after Gmail rebuilt the body', () => {
    const { signature, body, own } = build('<div>Hi</div>');
    signature.set(WORK);
    body.innerHTML = String(body.innerHTML);
    signature.set(null);
    expect(own()).toBeNull();
  });

  it('empties its own signature in a window whose start it never saw', () => {
    const { signature, own } = build(`<div>Dear Bob</div>${block(WORK)}`);
    signature.set(null);
    expect(own()?.innerHTML).toBe('');
  });

  it('keeps a signature that is Gmail’s as much as ehlo’s', () => {
    const { signature, own } = build(`<div>Dear Bob</div>${block(WORK)}`, { gmail: [WORK] });
    signature.set(null);
    expect(own()?.innerHTML).toBe(WORK);
  });

  it('leaves Gmail’s own signature alone', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(null);
    expect(own()?.innerHTML).toBe(FROM_GMAIL);
  });

  it('does nothing in a window without a signature', () => {
    const { signature, body } = build('<div>Hi</div>');
    signature.set(null);
    expect(body.innerHTML).toBe('<div>Hi</div>');
  });
});

describe('learning what Gmail uses', () => {
  it('reports the signature a new window opened with, for the address Gmail sends from', () => {
    const { signature, onGmailSignature } = build(EMPTY_LINE + block(FROM_GMAIL) + QUOTE);
    expect(onGmailSignature).toHaveBeenCalledTimes(1);
    expect(onGmailSignature).toHaveBeenCalledWith(GMAIL, FROM_GMAIL);
    signature.know({ ehlo: [WORK], gmail: [] });
    expect(onGmailSignature).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['already holds text', `<div>Dear Bob</div>${block(FROM_GMAIL)}`],
    ['already holds a picture', `<img src="https://example.com/a.png">${block(FROM_GMAIL)}`],
    ['holds one of ehlo’s signatures', EMPTY_LINE + block(WORK)],
    ['has an empty signature', EMPTY_LINE + block('<br>')],
    ['has no signature', EMPTY_LINE],
    ['has a signature too long to keep', EMPTY_LINE + block(`<div>${'x'.repeat(20_001)}</div>`)],
  ])('reports nothing for a window that %s', (_what, bodyHtml) => {
    expect(build(bodyHtml).onGmailSignature).not.toHaveBeenCalled();
  });

  it('takes what Gmail puts in when its From changes as Gmail’s, and reports it', () => {
    const { signature, own, onGmailSignature, gmailSwitchesTo } = build(
      EMPTY_LINE + block(FROM_GMAIL),
    );
    signature.set(WORK);
    signature.whileGmailActs(() => gmailSwitchesTo('old@elsewhere.org', '<div>Old alias</div>'));
    expect(onGmailSignature).toHaveBeenLastCalledWith('old@elsewhere.org', '<div>Old alias</div>');
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(WORK);
  });

  it('takes it as Gmail’s when Gmail changes the signature a moment after its From', () => {
    const { signature, own, onGmailSignature, gmailSwitchesTo } = build(
      EMPTY_LINE + block(FROM_GMAIL),
    );
    signature.whileGmailActs(() => undefined);
    signature.set(WORK);
    gmailSwitchesTo('old@elsewhere.org', '<div>Old alias</div>');
    signature.gmailActed();
    expect(onGmailSignature).toHaveBeenLastCalledWith('old@elsewhere.org', '<div>Old alias</div>');
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(WORK);
  });

  it('does not take the user’s edit for Gmail’s when Gmail changed nothing', () => {
    const { signature, own, onGmailSignature } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    const edited = '<div>Ada at Work, written by hand</div>';
    (own() as HTMLElement).innerHTML = edited;
    signature.whileGmailActs(() => undefined);
    signature.gmailActed();
    signature.set(OTHER);
    expect(own()?.innerHTML).toBe(edited);
    expect(onGmailSignature).toHaveBeenCalledTimes(1);
  });

  it('does not take its own signature for Gmail’s', () => {
    const { signature, onGmailSignature } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.whileGmailActs(() => undefined);
    signature.set(WORK);
    signature.gmailActed();
    expect(onGmailSignature).toHaveBeenCalledTimes(1);
  });

  it('pays no attention to a change of From it did not start', () => {
    const { signature, own, onGmailSignature } = build(EMPTY_LINE + block(FROM_GMAIL));
    (own() as HTMLElement).innerHTML = '<div>Typed by hand</div>';
    signature.gmailActed();
    expect(onGmailSignature).toHaveBeenCalledTimes(1);
  });
});

describe('staying out of the way', () => {
  it('keeps a separate record for each window', () => {
    const first = build(EMPTY_LINE + block(FROM_GMAIL));
    const second = build(EMPTY_LINE + block('<div>Second window</div>'));
    first.signature.set(WORK);
    second.signature.set(OTHER);
    first.signature.set(null);
    second.signature.set(null);
    expect(first.own()?.innerHTML).toBe(FROM_GMAIL);
    expect(second.own()?.innerHTML).toBe('<div>Second window</div>');
  });

  it('never throws, and still lets Gmail act, when the body cannot be read', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const signature = createSignatureBlock({
      body: () => {
        throw new Error('the window is gone');
      },
      gmailFrom: () => GMAIL,
      onGmailSignature: () => undefined,
    });
    const act = vi.fn();
    expect(() => {
      signature.know({ ehlo: [WORK], gmail: [] });
      signature.set(WORK);
      signature.set(null);
      signature.whileGmailActs(act);
      signature.gmailActed();
    }).not.toThrow();
    expect(act).toHaveBeenCalledTimes(1);
    expect(warned).toHaveBeenCalled();
  });

  it('lets a failure of Gmail’s own change through to the caller', () => {
    const { signature } = build(EMPTY_LINE + block(FROM_GMAIL));
    expect(() =>
      signature.whileGmailActs(() => {
        throw new Error('Gmail refused');
      }),
    ).toThrow('Gmail refused');
  });
});
```

- [ ] **Step 3: Run the tests and see them fail**

Run: `npx vitest run src/gmail/signature-block.test.ts`
Expected: FAIL, the file cannot be loaded because `./signature-block` does not exist.

- [ ] **Step 4: Write the module**

Create `src/gmail/signature-block.ts`:

```ts
import type { KnownSignatures } from '../send/compose-handle';
import { MAX_SIGNATURE_HTML } from '../settings/schema';
import {
  BLANK_SIGNATURE_KEY,
  cleanSignature,
  isBlankSignature,
  keyOfSignature,
  signatureFragment,
} from '../signature/clean-signature';

const BLOCK = '[data-smartmail="gmail_signature"]';
const QUOTE = '.gmail_quote';
const NOT_THE_USERS_TEXT = `${BLOCK}, ${QUOTE}, .gmail_signature_prefix`;
const ELEMENT = 1;
const TEXT = 3;

export interface SignatureBlockDeps {
  body(): HTMLElement;
  // The address Gmail is set to send from right now.
  gmailFrom(): string;
  // Gmail put this signature, cleaned, in a message for this address.
  onGmailSignature(address: string, html: string): void;
}

// No method throws: a signature that cannot be changed is left as it is.
export interface SignatureBlock {
  // Which signatures may be replaced. The first call also notes what the window opened with.
  know(known: KnownSignatures): void;
  // Null puts back what was there before ehlo first changed the block.
  set(html: string | null): void;
  // Runs a change of Gmail's From, and notes the signature Gmail puts in because of it.
  whileGmailActs(act: () => void): void;
  // Gmail has finished changing its From. It may have changed the signature only now.
  gmailActed(): void;
}

type Before = { kind: 'absent' } | { kind: 'content'; nodes: Node[]; key: string };

function ownBlock(body: HTMLElement): HTMLElement | null {
  for (const candidate of body.querySelectorAll<HTMLElement>(BLOCK)) {
    if (candidate.closest(QUOTE) === null) return candidate;
  }
  return null;
}

function keyOf(block: HTMLElement | null): string {
  return block === null ? BLANK_SIGNATURE_KEY : keyOfSignature(block.innerHTML);
}

function isUsersWriting(node: Node): boolean {
  if (node.nodeType === TEXT) return (node.nodeValue ?? '').trim() !== '';
  if (node.nodeType !== ELEMENT) return false;
  const element = node as Element;
  if (element.matches(NOT_THE_USERS_TEXT)) return false;
  if (element.localName === 'img') return true;
  return [...element.childNodes].some(isUsersWriting);
}

function attempt<T>(what: string, work: () => T): T | null {
  try {
    return work();
  } catch (error) {
    console.warn(`ehlo: could not ${what}`, error);
    return null;
  }
}

export function createSignatureBlock(deps: SignatureBlockDeps): SignatureBlock {
  let ehlos = new Set<string>();
  let gmails = new Set<string>();
  const gmailPutHere = new Set<string>();
  let lastPut: string | null = null;
  let before: Before | null = null;
  let added: { block: HTMLElement; spacer: HTMLElement } | null = null;
  let opened = false;
  let keyBeforeGmailActed: string | null = null;

  const isEhlos = (key: string): boolean => key === lastPut || ehlos.has(key);
  const isGmails = (key: string): boolean => gmailPutHere.has(key) || gmails.has(key);
  const wasThereBefore = (key: string): boolean =>
    before?.kind === 'content' && before.key === key;
  const mayReplace = (key: string): boolean =>
    key === BLANK_SIGNATURE_KEY || isEhlos(key) || isGmails(key) || wasThereBefore(key);

  function keysOf(signatures: string[]): Set<string> {
    const keys = new Set(signatures.map(keyOfSignature));
    keys.delete(BLANK_SIGNATURE_KEY);
    return keys;
  }

  function noteGmailPut(block: HTMLElement): void {
    const key = keyOf(block);
    if (key === BLANK_SIGNATURE_KEY || isEhlos(key)) return;
    gmailPutHere.add(key);
    const html = cleanSignature(block.innerHTML);
    if (html.length <= MAX_SIGNATURE_HTML) deps.onGmailSignature(deps.gmailFrom(), html);
  }

  // Only a window nobody has written in shows what Gmail itself put there.
  function noteOpening(): void {
    const body = deps.body();
    const block = ownBlock(body);
    if (block === null || [...body.childNodes].some(isUsersWriting)) return;
    noteGmailPut(block);
  }

  function noteIfGmailChanged(was: string): void {
    const block = ownBlock(deps.body());
    if (block === null) return;
    const now = keyOf(block);
    if (now !== was && now !== lastPut) noteGmailPut(block);
  }

  // Marked as Gmail marks its own, so that Gmail and a later visit of ehlo both find it again.
  function addBlock(body: HTMLElement): HTMLElement {
    const doc = body.ownerDocument;
    const spacer = doc.createElement('div');
    spacer.appendChild(doc.createElement('br'));
    const block = doc.createElement('div');
    block.className = 'gmail_signature';
    block.setAttribute('data-smartmail', 'gmail_signature');
    block.setAttribute('dir', 'ltr');
    let quote: Element | null = body.querySelector(QUOTE);
    while (quote !== null && quote.parentElement !== body) quote = quote.parentElement;
    body.insertBefore(spacer, quote);
    body.insertBefore(block, quote);
    added = { block, spacer };
    if (before === null) before = { kind: 'absent' };
    return block;
  }

  function put(html: string): void {
    const body = deps.body();
    const wanted = keyOfSignature(html);
    let block = ownBlock(body);
    if (block === null) {
      block = addBlock(body);
    } else {
      const current = keyOf(block);
      if (current === wanted || !mayReplace(current)) return;
      const onlyEhlos = isEhlos(current) && !isGmails(current);
      if (before === null && !onlyEhlos) {
        before = {
          kind: 'content',
          nodes: [...block.childNodes].map((node) => node.cloneNode(true)),
          key: current,
        };
      }
    }
    block.replaceChildren(signatureFragment(html, body.ownerDocument));
    lastPut = wanted;
  }

  function putBack(): void {
    const block = ownBlock(deps.body());
    if (block === null) return;
    const current = keyOf(block);
    if (current === BLANK_SIGNATURE_KEY || !isEhlos(current)) return;
    if (before === null) {
      if (!isGmails(current)) block.replaceChildren();
      return;
    }
    if (before.kind === 'absent') {
      if (added?.spacer.isConnected && (added.spacer.textContent ?? '') === '') {
        added.spacer.remove();
      }
      block.remove();
      added = null;
      before = null;
      return;
    }
    if (before.key !== current) {
      block.replaceChildren(...before.nodes.map((node) => node.cloneNode(true)));
    }
  }

  return {
    know(known) {
      attempt('read the signatures', () => {
        ehlos = keysOf(known.ehlo);
        gmails = keysOf(known.gmail);
        if (opened) return;
        opened = true;
        noteOpening();
      });
    },

    set(html) {
      attempt('change the signature', () => {
        if (html === null || isBlankSignature(html)) putBack();
        else put(html);
      });
    },

    whileGmailActs(act) {
      const was = attempt('read the signature', () => keyOf(ownBlock(deps.body())));
      act();
      keyBeforeGmailActed = was;
      if (was !== null) attempt('read the signature', () => noteIfGmailChanged(was));
    },

    gmailActed() {
      const was = keyBeforeGmailActed;
      keyBeforeGmailActed = null;
      if (was !== null) attempt('read the signature', () => noteIfGmailChanged(was));
    },
  };
}
```

- [ ] **Step 5: Run the tests and see them pass**

Run: `npx vitest run src/gmail/signature-block.test.ts`
Expected: PASS, every test.

- [ ] **Step 6: Commit**

```bash
npx prettier --write src/gmail/signature-block.ts src/gmail/signature-block.test.ts src/send/compose-handle.ts
npm run check
git add src/gmail/signature-block.ts src/gmail/signature-block.test.ts src/send/compose-handle.ts
git commit -m "Swap the signature of a compose window without taking the user's words

The block is replaced only when what it holds is known not to be the
user's own writing: one of ehlo's signatures, one Gmail uses, or what
Gmail itself just put there. Words and picture addresses are compared,
so Gmail tidying the markup does not read as an edit.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 4: The compose window uses it

**Files:**
- Modify: `src/send/compose-handle.ts`, `src/gmail/compose-handle.ts`, `src/send/send-flow.ts`, `src/gmail/content.ts`
- Test: `src/gmail/compose-handle.test.ts`, `src/send/send-flow.test.ts`

**Interfaces:**
- Consumes: `createSignatureBlock`, `KnownSignatures` (Task 3); `client.reportSignature`, `ComposeConfig.gmailSignatures`, `Identity.signatureHtml` (Task 2).
- Produces:
  - `ComposeHandle.knowSignatures(known: KnownSignatures): void`
  - `ComposeHandle.setSignature(html: string | null): void`
  - `ComposeHandleDeps.reportGmailSignature(address: string, html: string): void`

- [ ] **Step 1: Write the failing handle tests**

In `src/gmail/compose-handle.test.ts`:

Add to `Parts`:

```ts
  // What Gmail does to the message when its From is changed.
  onSetFrom?: (body: HTMLElement) => void;
```

In `build`, make Gmail's change of From run it, by replacing the last line of the `setFromEmail` mock:

```ts
    gmailFromNow = email;
    parts.onSetFrom?.(body);
```

Create the new dependency and pass it, next to `setBusy`:

```ts
  const reportGmailSignature = vi.fn<(address: string, html: string) => void>();
```

```ts
    setBusy,
    reportGmailSignature,
  });
```

and return `reportGmailSignature` from `build` with the others.

Add at the end of the file:

```ts
describe('the signature', () => {
  const FROM_GMAIL = '<div dir="ltr">Ada, from Gmail</div>';
  const WORK_SIGNATURE = '<div>Ada at Work</div>';
  const SIGNED = `<div><br></div><div class="gmail_signature" data-smartmail="gmail_signature">${FROM_GMAIL}</div>`;
  const KNOWN = { ehlo: [WORK_SIGNATURE], gmail: [] };
  const block = (body: HTMLElement) =>
    body.querySelector('[data-smartmail="gmail_signature"]') as HTMLElement;

  it('is put into the message, and what was there is put back', () => {
    const { handle, body } = build({ body: SIGNED });
    handle.knowSignatures(KNOWN);
    handle.setSignature(WORK_SIGNATURE);
    expect(block(body).innerHTML).toBe(WORK_SIGNATURE);
    handle.setSignature(null);
    expect(block(body).innerHTML).toBe(FROM_GMAIL);
  });

  it('goes out with the message', async () => {
    const { handle } = build({ body: SIGNED });
    handle.knowSignatures(KNOWN);
    handle.setSignature(WORK_SIGNATURE);
    expect((await handle.readDraft()).bodyHtml).toContain('Ada at Work');
  });

  it('is reported when Gmail put it in a window nobody has written in', () => {
    const { handle, reportGmailSignature } = build({ body: SIGNED });
    handle.knowSignatures(KNOWN);
    expect(reportGmailSignature).toHaveBeenCalledWith(GMAIL, FROM_GMAIL);
  });

  it('is seen as Gmail’s when Gmail swaps it as its From changes', () => {
    const { handle, body, reportGmailSignature } = build({
      body: SIGNED,
      onSetFrom: (message) => {
        block(message).innerHTML = '<div>Old alias</div>';
      },
    });
    handle.knowSignatures(KNOWN);
    expect(handle.setGmailFrom('old@elsewhere.org')).toBe(true);
    expect(reportGmailSignature).toHaveBeenLastCalledWith(
      'Old@Elsewhere.org',
      '<div>Old alias</div>',
    );
    handle.setSignature(WORK_SIGNATURE);
    expect(block(body).innerHTML).toBe(WORK_SIGNATURE);
  });

  it('is seen as Gmail’s when Gmail swaps it a moment after its From changed', () => {
    const { handle, body, reportGmailSignature, gmailChanges } = build({ body: SIGNED });
    handle.knowSignatures(KNOWN);
    handle.setGmailFrom('old@elsewhere.org');
    handle.setSignature(WORK_SIGNATURE);
    block(body).innerHTML = '<div>Old alias</div>';
    gmailChanges('Old@Elsewhere.org');
    expect(reportGmailSignature).toHaveBeenLastCalledWith(
      'Old@Elsewhere.org',
      '<div>Old alias</div>',
    );
  });

  it('still changes Gmail’s From when the message body cannot be read', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { handle, view, setFromEmail } = build({ body: SIGNED });
    view.getBodyElement = () => {
      throw new Error('no body');
    };
    expect(handle.setGmailFrom('old@elsewhere.org')).toBe(true);
    expect(setFromEmail).toHaveBeenCalledWith('Old@Elsewhere.org');
    expect(() => handle.setSignature(WORK_SIGNATURE)).not.toThrow();
    expect(warned).toHaveBeenCalled();
    warned.mockRestore();
  });
});
```

- [ ] **Step 2: Write the failing flow tests**

In `src/send/send-flow.test.ts`:

Add `KnownSignatures` to the type import from `./compose-handle`.

Add to the `state` object of `fakeCompose`:

```ts
    known: null as KnownSignatures | null,
    // Undefined until the flow asks for one. Null is "put back what was there".
    signature: undefined as string | null | undefined,
    order: [] as string[],
```

Make the fake's `setGmailFrom` record its turn, as its first line:

```ts
      state.order.push('from');
```

and add to `handle`:

```ts
    knowSignatures: (known) => {
      state.known = known;
      state.order.push('know');
    },
    setSignature: (html) => {
      state.signature = html;
      state.order.push('signature');
    },
```

Add at the end of the file:

```ts
describe('signatures', () => {
  const SIGNED = { ...WORK, signatureHtml: '<div>Work</div>' };
  const PLAIN = { ...WORK, id: 'id-plain', address: 'plain@example.com' };
  const config = { identities: [SIGNED, PLAIN], gmailSignatures: ['<div>Gmail</div>'] };

  it('tells the window which signatures are ehlo’s and which Gmail’s before it sets one', async () => {
    const { compose } = await setup({ config });
    expect(compose.state.known).toEqual({ ehlo: ['<div>Work</div>'], gmail: ['<div>Gmail</div>'] });
    expect(compose.state.order.indexOf('know')).toBe(0);
  });

  it('puts in the signature of the ehlo address that is chosen', async () => {
    const { compose } = await setup({ config });
    chooseFrom(compose, SIGNED.address);
    expect(compose.state.signature).toBe('<div>Work</div>');
  });

  it('sets Gmail’s From first, so that what Gmail puts in is seen before ehlo’s goes over it', async () => {
    const { compose } = await setup({ config });
    compose.state.order.length = 0;
    chooseFrom(compose, SIGNED.address);
    expect(compose.state.order).toEqual(['from', 'signature']);
  });

  it('puts back the message’s own signature when a Gmail address is chosen', async () => {
    const { compose } = await setup({ config });
    chooseFrom(compose, SIGNED.address);
    chooseFrom(compose, GMAIL);
    expect(compose.state.signature).toBeNull();
  });

  it('puts it back for an ehlo address that has no signature', async () => {
    const { compose } = await setup({ config });
    chooseFrom(compose, SIGNED.address);
    chooseFrom(compose, PLAIN.address);
    expect(compose.state.signature).toBeNull();
  });

  it('reads an address saved before signatures existed as having none', async () => {
    const { compose } = await setup();
    chooseFrom(compose, WORK.address);
    expect(compose.state.known).toEqual({ ehlo: [], gmail: [] });
    expect(compose.state.signature).toBeNull();
  });

  it('opens a window on the default address with its signature', async () => {
    const { compose } = await setup({
      config: { ...config, identities: [{ ...SIGNED, isDefault: true }] },
    });
    expect(compose.state.signature).toBe('<div>Work</div>');
  });

  it('puts its signature in again when Gmail changes its From under an ehlo address', async () => {
    const { compose } = await setup({ config });
    chooseFrom(compose, SIGNED.address);
    compose.state.signature = undefined;
    compose.state.gmailFromHandler?.('old@elsewhere.org');
    expect(compose.state.signature).toBe('<div>Work</div>');
  });

  it('leaves the signature as it is when Gmail refuses the change of From', async () => {
    const { compose } = await setup({ config });
    chooseFrom(compose, SIGNED.address);
    compose.state.gmailAcceptsFromChange = false;
    chooseFrom(compose, GMAIL);
    expect(compose.state.signature).toBe('<div>Work</div>');
  });

  it('puts the message’s own signature back when it stands down', async () => {
    const { compose } = await setup({
      config: { ...config, identities: [{ ...SIGNED, isDefault: true }] },
      prepare: (fake) => {
        fake.handle.showFromControl = () => {
          throw new Error('no row to put it in');
        };
      },
    });
    expect(compose.state.signature).toBeNull();
  });

  it('touches no signature for an account without ehlo addresses', async () => {
    const { compose } = await setup({ config: { identities: [] } });
    expect(compose.state.known).toBeNull();
    expect(compose.state.signature).toBeUndefined();
  });
});
```

- [ ] **Step 3: Run the tests and see them fail**

Run: `npm run typecheck; npx vitest run src/gmail/compose-handle.test.ts src/send/send-flow.test.ts`
Expected: type errors, because `knowSignatures`, `setSignature` and `reportGmailSignature` are not part of their interfaces yet, and the new tests FAIL with "is not a function".

- [ ] **Step 4: Extend the handle interface**

In `src/send/compose-handle.ts`, add to `ComposeHandle` after `showSendingAs`:

```ts
  // Tells the window which signatures it may replace. Call it before setSignature.
  knowSignatures(known: KnownSignatures): void;
  // Puts a signature in the message; null puts back what was there before ehlo changed it.
  // A signature the user has edited is left alone. Never throws.
  setSignature(html: string | null): void;
```

- [ ] **Step 5: Implement it on Gmail's side**

In `src/gmail/compose-handle.ts`:

Import the block: `import { createSignatureBlock } from './signature-block';`

Add to `ComposeHandleDeps`:

```ts
  // Gmail put this signature in a message for this address.
  reportGmailSignature(address: string, html: string): void;
```

Create the block right after `const chip = createSendingChip(root);`, and let it hear of Gmail's From changes before the flow does:

```ts
  const signature = createSignatureBlock({
    body: () => view.getBodyElement(),
    gmailFrom,
    onGmailSignature: deps.reportGmailSignature,
  });
  view.onFromContactChanged(() => signature.gmailActed());
```

In `setGmailFrom`, run Gmail's change through it:

```ts
    try {
      signature.whileGmailActs(() => view.setFromEmail(offered.address));
      return true;
    } catch {
      return false;
    }
```

Add to the returned object, after `showSendingAs`:

```ts
    knowSignatures: (known) => signature.know(known),
    setSignature: (html) => signature.set(html),
```

- [ ] **Step 6: Use it in the flow**

In `src/send/send-flow.ts`:

Add `KnownSignatures` to the type import from `./compose-handle`, and add below `gmailOffers`:

```ts
  function knownSignatures(): KnownSignatures {
    return {
      ehlo: config.identities.flatMap((identity) =>
        identity.signatureHtml ? [identity.signatureHtml] : [],
      ),
      gmail: config.gmailSignatures,
    };
  }
```

Replace `applySelection` with:

```ts
  // Gmail's From is set before the signature: Gmail may put in a signature of its own when its
  // From changes, and the window has to see that happen to know it was not the user.
  function applySelection(): void {
    if (config.identities.length === 0 && !controlShown) return;
    const identity = selectedIdentity();
    if (!identity) {
      compose.showSendingAs(null);
      if (!sameAddress(compose.gmailFrom(), selected)) compose.setGmailFrom(selected);
      compose.setSignature(null);
      return;
    }
    compose.setGmailFrom(gmailOffers(identity.address) ? identity.address : gmailAccount);
    compose.showSendingAs({
      address: identity.address,
      name: identity.displayName,
      via: identity.providerLabel,
      color: identity.color,
    });
    compose.setSignature(identity.signatureHtml ?? null);
  }
```

In `standDown`, add after `compose.showSendingAs(null);`:

```ts
    compose.setSignature(null);
```

Replace the first line of `followGmail` with:

```ts
    if (closed || state === 'loading') return;
    const identity = selectedIdentity();
    if (identity) {
      // Gmail may have swapped in a signature of its own a moment after its From changed.
      compose.setSignature(identity.signatureHtml ?? null);
      return;
    }
```

In `start`, add right after `if (config.identities.length === 0) return;`:

```ts
    compose.knowSignatures(knownSignatures());
```

- [ ] **Step 7: Wire the report in the content script**

In `src/gmail/content.ts`, add next to `aliasesReported`:

```ts
  const signaturesReported = new Map<string, string>();
```

add below `noteAliases`:

```ts
  function noteGmailSignature(gmailAccount: string, address: string, html: string): void {
    const key = address.toLowerCase();
    if (signaturesReported.get(key) === html) return;
    signaturesReported.set(key, html);
    client
      .reportSignature(gmailAccount, address, html)
      .catch(warn('report the signature Gmail uses'));
  }
```

and pass it to `createComposeHandle`, after `setBusy`:

```ts
          reportGmailSignature: (address, html) => noteGmailSignature(gmailAccount, address, html),
```

- [ ] **Step 8: Run the tests and see them pass**

Run: `npm run typecheck && npx vitest run src/gmail src/send`
Expected: no type errors, and PASS.

- [ ] **Step 9: Commit**

```bash
npx prettier --write src/send/compose-handle.ts src/send/send-flow.ts src/send/send-flow.test.ts src/gmail/compose-handle.ts src/gmail/compose-handle.test.ts src/gmail/content.ts
npm run check
git add src/send/compose-handle.ts src/send/send-flow.ts src/send/send-flow.test.ts src/gmail/compose-handle.ts src/gmail/compose-handle.test.ts src/gmail/content.ts
git commit -m "Set the signature of the address a message is sent from

Choosing an ehlo address puts in its signature; choosing a Gmail one, or
an address without a signature, puts back what the message had. Gmail's
From is changed first, so that a signature Gmail swaps in by itself is
seen as Gmail's and not mistaken for something the user typed.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---
### Task 5: Writing a signature in the options

**Files:**
- Create: `src/options/signature-editor.ts`
- Modify: `src/options/address-form-model.ts`, `src/options/address-form.ts`, `src/options/address-views.ts`, `src/options/options.ts`, `src/options/options.css`
- Test: `src/options/signature-editor.test.ts`, `src/options/address-form-model.test.ts`, `src/options/address-form.test.ts`, `src/options/address-views.test.ts`, `src/options/actions.test.ts`

**Interfaces:**
- Consumes: `cleanSignature`, `isBlankSignature`, `keyOfSignature`, `signatureFragment` (Task 1); `IdentityInput.signatureHtml`, `store.getGmailSignatures()` (Task 2).
- Produces:
  - `signatureEditor(initial: string): SignatureEditor` with `element: HTMLElement`, `html(): string` (cleaned, `''` for none) and `offer(gmailHtml: string | null): void`
  - `AddressFormValues.signatureHtml: string` (`''` for none)
  - `FormModel.gmailSignatures: Record<string, Record<string, string>>`
  - `CardActions.onSignature(): void`

- [ ] **Step 1: Write the failing editor tests**

Create `src/options/signature-editor.test.ts`:

```ts
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { signatureEditor } from './signature-editor';

const OFFER = 'Use the signature Gmail has for this address';

afterEach(() => {
  document.getSelection()?.removeAllRanges();
  document.body.replaceChildren();
});

function mount(initial = '') {
  const made = signatureEditor(initial);
  document.body.append(made.element);
  const editor = made.element.querySelector('.signature-editor') as HTMLElement;
  const changed = vi.fn();
  made.element.addEventListener('input', changed);
  return {
    html: made.html,
    offer: made.offer,
    element: made.element,
    editor,
    changed,
    note: () => made.element.querySelector('[role="status"]')?.textContent ?? '',
    offerButton: () =>
      [...made.element.querySelectorAll('button')].find(
        (candidate) => candidate.textContent === OFFER,
      ) as HTMLButtonElement,
  };
}

function send(editor: HTMLElement, type: string, data: Record<string, string> = {}): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, {
    clipboardData: { getData: (format: string) => data[format] ?? '' },
  });
  editor.dispatchEvent(event);
  return event;
}

function caretAt(node: Node, offset: number): void {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  document.getSelection()?.removeAllRanges();
  document.getSelection()?.addRange(range);
}

describe('signatureEditor', () => {
  it('starts from the stored signature, cleaned', () => {
    const { editor, html } = mount('<b onclick="x">Ada</b>');
    expect(editor.innerHTML).toBe('<b>Ada</b>');
    expect(html()).toBe('<b>Ada</b>');
  });

  it('is a labeled text box for people who hear the page', () => {
    const { editor, element } = mount();
    expect(editor.getAttribute('contenteditable')).toBe('true');
    expect(editor.getAttribute('role')).toBe('textbox');
    expect(editor.getAttribute('aria-multiline')).toBe('true');
    const label = element.querySelector(`#${editor.getAttribute('aria-labelledby')}`);
    expect(label?.textContent).toBe('Signature (optional)');
  });

  it('reads an editor with nothing to show as no signature', () => {
    const { editor, html } = mount();
    editor.innerHTML = '<div><br></div>';
    expect(html()).toBe('');
  });

  it('hands over what is in it, cleaned', () => {
    const { editor, html } = mount();
    editor.innerHTML = '<div style="position: fixed; color: red">Ada</div>';
    expect(html()).toBe('<div style="color: red">Ada</div>');
  });

  it('cleans what is pasted before it enters the page', () => {
    const { editor, changed, note } = mount();
    const event = send(editor, 'paste', {
      'text/html':
        '<b>Ada</b><img src="data:image/png;base64,AAAA" onerror="x"><script>1</script><a href="javascript:x">link</a>',
    });
    expect(event.defaultPrevented).toBe(true);
    expect(editor.innerHTML).toBe('<b>Ada</b>link');
    expect(note()).toContain('A picture was left out');
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('keeps a pasted picture that loads from an https address, and says nothing', () => {
    const { editor, note } = mount();
    send(editor, 'paste', { 'text/html': '<img src="https://example.com/logo.png" alt="Logo">' });
    expect(editor.innerHTML).toBe('<img src="https://example.com/logo.png" alt="Logo">');
    expect(note()).toBe('');
  });

  it('puts what is pasted where the caret is', () => {
    const { editor } = mount('<div>ab</div>');
    caretAt(editor.querySelector('div')?.firstChild as Node, 1);
    send(editor, 'paste', { 'text/html': '<i>X</i>' });
    expect(editor.innerHTML).toBe('<div>a<i>X</i>b</div>');
  });

  it('adds what is pasted at the end when the caret is somewhere else on the page', () => {
    const { editor } = mount('<div>ab</div>');
    const outside = document.createElement('p');
    outside.textContent = 'elsewhere';
    document.body.append(outside);
    caretAt(outside.firstChild as Node, 2);
    send(editor, 'paste', { 'text/html': '<i>X</i>' });
    expect(editor.innerHTML).toBe('<div>ab</div><i>X</i>');
    expect(outside.textContent).toBe('elsewhere');
  });

  it('pastes plain text as text, keeping its lines', () => {
    const { editor, note } = mount();
    send(editor, 'paste', { 'text/plain': 'Ada <b>\nEngine Co.' });
    expect(editor.innerHTML).toBe('Ada &lt;b&gt;<br>Engine Co.');
    expect(note()).toBe('');
  });

  it('takes nothing that is dropped onto it', () => {
    const { editor } = mount();
    expect(send(editor, 'drop').defaultPrevented).toBe(true);
    expect(editor.innerHTML).toBe('');
  });

  it('offers the signature Gmail has when it differs, and takes it over cleaned', () => {
    const { editor, offer, offerButton, changed } = mount('<div>Mine</div>');
    expect(offerButton().hidden).toBe(true);
    offer('<div onclick="x">From Gmail</div>');
    expect(offerButton().hidden).toBe(false);
    offerButton().click();
    expect(editor.innerHTML).toBe('<div>From Gmail</div>');
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('makes no offer of a signature it already holds, or of none', () => {
    const { offer, offerButton } = mount('<p>From <b>Gmail</b></p>');
    offer('<div>From Gmail</div>');
    expect(offerButton().hidden).toBe(true);
    offer(null);
    expect(offerButton().hidden).toBe(true);
  });
});
```

- [ ] **Step 2: Write the failing model, form and card tests**

In `src/options/address-form-model.test.ts`: add `signatureHtml: '',` to the object the `values` helper returns and to the expected object of "fills the form from a stored address". Add `signatureHtml: null,` to every identity a test expects `applyAddressForm` to have made with `toEqual` (the first is in the test that passes `replyTo: ' r@two.example '`). Then add inside the top-level `describe`s that hold the matching tests:

```ts
  it('fills the form with the stored signature, and with none for an older address', () => {
    expect(formValuesFor({ ...FIRST, signatureHtml: '<div>Me</div>' }).signatureHtml).toBe(
      '<div>Me</div>',
    );
    expect(formValuesFor({ ...FIRST, signatureHtml: null }).signatureHtml).toBe('');
    expect(formValuesFor(FIRST).signatureHtml).toBe('');
  });

  it('starts a new address without a signature', () => {
    expect(blankForm(STORED).signatureHtml).toBe('');
  });

  it('refuses a signature too long to keep', () => {
    expect(
      validateAddressForm(values({ signatureHtml: 'x'.repeat(20_001) }), STORED, null),
    ).toBe('That signature is too long for ehlo to keep. Shorten it and save again.');
  });

  it('stores the signature with a new address', () => {
    const next = applyAddressForm(values({ signatureHtml: '<div>Me</div>' }), STORED, null, IDS);
    expect(next.identities[1]?.signatureHtml).toBe('<div>Me</div>');
  });

  it('changes and removes the signature of an existing address', () => {
    const signed: Stored = {
      ...STORED,
      identities: [{ ...FIRST, signatureHtml: '<div>Old</div>' }],
    };
    const edit = (signatureHtml: string) =>
      applyAddressForm(
        values({ address: FIRST.address, displayName: FIRST.displayName, signatureHtml }),
        signed,
        FIRST.id,
        IDS,
      ).identities[0]?.signatureHtml;
    expect(edit('<div>New</div>')).toBe('<div>New</div>');
    expect(edit('')).toBeNull();
  });
```

In `src/options/actions.test.ts`: add `signatureHtml: '',` to the object the `values` helper returns, and add inside `describe('saveAddress', …)`:

```ts
  it('stores a signature, and takes it away again', async () => {
    const { store, actions } = setup();
    const edit = { address: FIRST.address, displayName: FIRST.displayName };
    await actions.saveAddress(values({ ...edit, signatureHtml: '<div>Me</div>' }), FIRST.id);
    expect((await store.getIdentities())[0]?.signatureHtml).toBe('<div>Me</div>');
    await actions.saveAddress(values({ ...edit, signatureHtml: '' }), FIRST.id);
    expect((await store.getIdentities())[0]?.signatureHtml).toBeNull();
  });
```

In `src/options/address-form.test.ts`: add `signatureHtml: '',` to `VALUES`, `gmailSignatures: {},` to what the `model` helper returns, and `signatureHtml: '',` to the object "hands over everything that was entered" expects. Add these helpers below `submit`:

```ts
function editor(form: HTMLElement): HTMLElement {
  return form.querySelector('.signature-editor') as HTMLElement;
}

function writeSignature(form: HTMLElement, html: string): void {
  editor(form).innerHTML = html;
  editor(form).dispatchEvent(new Event('input', { bubbles: true }));
}
```

and these tests inside `describe('addressForm', …)`:

```ts
  it('starts with the stored signature and hands over what it becomes, cleaned', async () => {
    const onSubmit = vi.fn<(values: AddressFormValues) => Promise<string | null>>(
      async () => null,
    );
    const form = addressForm(model({ values: { ...VALUES, signatureHtml: '<div>Old</div>' } }), {
      onSubmit,
      onCancel: () => undefined,
    });
    expect(editor(form).innerHTML).toBe('<div>Old</div>');
    writeSignature(form, '<div onclick="x">New</div>');
    submit(form);
    await settle();
    expect(onSubmit.mock.calls[0]?.[0].signatureHtml).toBe('<div>New</div>');
  });

  it('hands over no signature when the editor holds nothing to show', async () => {
    const onSubmit = vi.fn<(values: AddressFormValues) => Promise<string | null>>(
      async () => null,
    );
    const form = addressForm(model({ values: { ...VALUES, signatureHtml: '<div>Old</div>' } }), {
      onSubmit,
      onCancel: () => undefined,
    });
    writeSignature(form, '<div><br></div>');
    submit(form);
    await settle();
    expect(onSubmit.mock.calls[0]?.[0].signatureHtml).toBe('');
  });

  it('shows the signature under the name, as recipients will see it', () => {
    const form = addressForm(model(), { onSubmit: async () => null, onCancel: () => undefined });
    const shown = form.querySelector('.preview-signature') as HTMLElement;
    expect(shown.hidden).toBe(true);
    writeSignature(form, '<div>Ada<script>1</script></div>');
    expect(shown.hidden).toBe(false);
    expect(shown.innerHTML).toBe('<div>Ada</div>');
    writeSignature(form, '');
    expect(shown.hidden).toBe(true);
  });

  it('offers the signature Gmail has for the account and address that are typed', () => {
    const form = addressForm(
      model({
        gmailSignatures: { 'me@gmail.com': { 'me@two.example': '<div>From Gmail</div>' } },
      }),
      { onSubmit: async () => null, onCancel: () => undefined },
    );
    const offer = [...form.querySelectorAll('button')].find(
      (candidate) => candidate.textContent === 'Use the signature Gmail has for this address',
    ) as HTMLButtonElement;
    expect(offer.hidden).toBe(true);
    type(form, 'Send as', 'Me@Two.example');
    expect(offer.hidden).toBe(false);
    offer.click();
    expect(editor(form).innerHTML).toBe('<div>From Gmail</div>');
    expect(offer.hidden).toBe(true);
    expect((form.querySelector('.preview-signature') as HTMLElement).innerHTML).toBe(
      '<div>From Gmail</div>',
    );
  });
```

In `src/options/address-views.test.ts`: add `onSignature: () => undefined,` to `NO_ACTIONS`. In "runs each action from its button", add `onSignature: vi.fn()` to the actions, `click(card, 'Add signature');` after the click on "Send test", and `expect(actions.onSignature).toHaveBeenCalledTimes(1);`. In "names each button with its address…", the expected list becomes:

```ts
      'Send test for me@one.example',
      'Add signature for me@one.example',
      'Check domain for me@one.example',
      'Edit me@one.example',
      'Remove me@one.example',
```

and in "marks the card and its buttons…":

```ts
      'test',
      'signature',
      'domain',
      'edit',
      'remove',
```

Add inside `describe('addressCard', …)`:

```ts
  it('says on its button whether the address has a signature yet', () => {
    const label = (signatureHtml: string | null | undefined) =>
      addressCard(
        {
          identity: { ...IDENTITY, signatureHtml },
          health: READY,
          note: null,
          testing: false,
          domain: DOMAIN_IDLE,
          nextStep: null,
        },
        NO_ACTIONS,
      ).querySelector('[data-action="signature"]')?.textContent;
    expect(label('<div>Me</div>')).toBe('Signature');
    expect(label(null)).toBe('Add signature');
    expect(label(undefined)).toBe('Add signature');
  });
```

- [ ] **Step 3: Run the tests and see them fail**

Run: `npm run typecheck; npx vitest run src/options`
Expected: type errors for the new members, `./signature-editor` cannot be loaded, and the new form, model and card tests FAIL.

- [ ] **Step 4: Write the editor**

Create `src/options/signature-editor.ts`:

```ts
import {
  cleanSignature,
  isBlankSignature,
  keyOfSignature,
  signatureFragment,
} from '../signature/clean-signature';
import { button, el } from '../ui/dom';

const PICTURE_LEFT_OUT =
  'A picture was left out. ehlo keeps only pictures that load from an https address, such as one on your website.';

export interface SignatureEditor {
  element: HTMLElement;
  // The cleaned signature, or '' when there is nothing to show.
  html(): string;
  // Offers the signature Gmail has for the address being edited. Null takes the offer away.
  offer(gmailHtml: string | null): void;
}

let editorsMade = 0;

function textFragment(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  text.split(/\r?\n/).forEach((line, index) => {
    if (index > 0) fragment.append(document.createElement('br'));
    fragment.append(line);
  });
  return fragment;
}

function insertAtCaret(editor: HTMLElement, fragment: DocumentFragment): void {
  const selection = document.getSelection();
  const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  if (range === null || !editor.contains(range.commonAncestorContainer)) {
    editor.append(fragment);
    return;
  }
  range.deleteContents();
  range.insertNode(fragment);
  range.collapse(false);
}

// Fires `input` on itself after every change it makes, as typing does.
export function signatureEditor(initial: string): SignatureEditor {
  editorsMade += 1;
  const labelId = `ehlo-signature-${editorsMade}`;
  const editor = el('div', {
    class: 'signature-editor',
    attrs: {
      contenteditable: 'true',
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-labelledby': labelId,
    },
  });
  editor.append(signatureFragment(initial, document));
  const note = el('p', { class: 'note small', attrs: { role: 'status' } });
  let offered: string | null = null;

  const changed = (): void => {
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const adopt = button('Use the signature Gmail has for this address', () => {
    if (offered === null) return;
    editor.replaceChildren(signatureFragment(offered, document));
    note.textContent = '';
    changed();
  });
  adopt.hidden = true;

  // The browser would put pasted HTML into the page as it is. Only the cleaned form goes in.
  editor.addEventListener('paste', (event) => {
    event.preventDefault();
    const rich = event.clipboardData?.getData('text/html') ?? '';
    const pictures = (rich.match(/<img\b/gi) ?? []).length;
    const fragment =
      rich === ''
        ? textFragment(event.clipboardData?.getData('text/plain') ?? '')
        : signatureFragment(rich, document);
    note.textContent = pictures > fragment.querySelectorAll('img').length ? PICTURE_LEFT_OUT : '';
    insertAtCaret(editor, fragment);
    changed();
  });
  editor.addEventListener('drop', (event) => event.preventDefault());

  return {
    element: el('div', { class: 'field signature-field' }, [
      el('span', { class: 'label', text: 'Signature (optional)', attrs: { id: labelId } }),
      editor,
      el('span', {
        class: 'muted small',
        text: 'Type it, or paste it from Gmail’s settings. It takes the place of Gmail’s signature when you send from this address.',
      }),
      note,
      adopt,
    ]),

    html() {
      const cleaned = cleanSignature(editor.innerHTML);
      return isBlankSignature(cleaned) ? '' : cleaned;
    },

    offer(gmailHtml) {
      offered = gmailHtml;
      adopt.hidden =
        gmailHtml === null || keyOfSignature(gmailHtml) === keyOfSignature(editor.innerHTML);
    },
  };
}
```

- [ ] **Step 5: Carry the signature through the form model**

In `src/options/address-form-model.ts`:

Add to `AddressFormValues`, after `newKey`:

```ts
  // Cleaned HTML, or '' for no signature.
  signatureHtml: string;
```

Add to what `identityInput` returns:

```ts
    signatureHtml: values.signatureHtml === '' ? null : values.signatureHtml,
```

Add `signatureHtml: '',` to what `blankForm` returns, before `...prefill`, and to what `formValuesFor` returns:

```ts
    signatureHtml: identity.signatureHtml ?? '',
```

`applyAddressForm` needs no change: the signature is part of the identity input it already spreads into a new or an edited address.

- [ ] **Step 6: Put the editor and its preview in the form**

In `src/options/address-form.ts`:

Add the imports:

```ts
import { signatureFragment } from '../signature/clean-signature';
import { signatureEditor } from './signature-editor';
```

Add to `FormModel`:

```ts
  // Signatures Gmail was seen to use, by Gmail account and then by address, both in lowercase.
  gmailSignatures: Record<string, Record<string, string>>;
```

Create the editor and the place its preview goes, next to `const preview = …`:

```ts
  const signature = signatureEditor(values.signatureHtml);
  const previewSignature = el('div', { class: 'preview-signature' });
```

Add to what `read` returns:

```ts
      signatureHtml: signature.html(),
```

Add at the end of `sync`:

```ts
    const gmailHas =
      model.gmailSignatures[gmailAccount.value.trim().toLowerCase()]?.[from.toLowerCase()];
    signature.offer(gmailHas ?? null);
    const shown = signature.html();
    previewSignature.replaceChildren(signatureFragment(shown, document));
    previewSignature.hidden = shown === '';
```

In the form's children, put `signature.element,` after the `datalist` element, and `previewSignature,` after `preview,`.

- [ ] **Step 7: Add the card's button**

In `src/options/address-views.ts`:

Add `onSignature(): void;` to `CardActions`, after `onTest`.

In `addressCard`, create the button below `check`:

```ts
  const signatureLabel = identity.signatureHtml ? 'Signature' : 'Add signature';
  const signature = button(signatureLabel, actions.onSignature);
  signature.setAttribute('aria-label', `${signatureLabel} for ${identity.address}`);
  signature.dataset.action = 'signature';
```

and put it in the row of actions, between `test` and `check`:

```ts
    el('div', { class: 'row actions' }, [
      test,
      signature,
      check,
      el('span', { class: 'grow' }),
      edit,
      remove,
    ]),
```

- [ ] **Step 8: Wire the page**

In `src/options/options.ts`:

Replace `openForm` with:

```ts
function openForm(
  editingId: string | null,
  prefill: Partial<AddressFormValues>,
  focus: 'first field' | 'signature' = 'first field',
): void {
  formState = { open: true, editingId, prefill };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  run('open the form', async () => {
    await renderForm();
    const form = region('address-form');
    const target = form.querySelector<HTMLElement>(
      focus === 'signature' ? '.signature-editor' : 'input',
    );
    const shown = focus === 'signature' && target ? target : form;
    shown.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
    target?.focus({ preventScroll: true });
  });
}
```

Add to the card's actions in `renderAddresses`, after `onTest`:

```ts
          onSignature: () => openForm(identity.id, {}, 'signature'),
```

In `renderForm`, read Gmail's signatures with the rest and hand them to the form:

```ts
  const [identities, connections, aliases, gmailSignatures] = await Promise.all([
    store.getIdentities(),
    store.getConnections(),
    store.getGmailAliases(),
    store.getGmailSignatures(),
  ]);
```

```ts
      connections,
      gmailSignatures,
      canCancel: !firstRun,
```

- [ ] **Step 9: Style it**

Append to `src/options/options.css`, before the `@media` block at the end of the file:

```css
.signature-field {
  margin: 12px 0;
}

.signature-field .note:empty {
  display: none;
}

.signature-field .btn {
  align-self: flex-start;
  margin-top: 4px;
}

/* A signature brings its own colors, chosen for a white page, so it is shown on one in both
   themes: that is also how most recipients will see it. */
.signature-editor,
.preview-signature {
  background: #ffffff;
  color: #222222;
  font-size: 13px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.signature-editor {
  min-height: 84px;
  max-height: 320px;
  overflow: auto;
  padding: 9px 10px;
  border: 1px solid var(--field-line);
  border-radius: 7px;
}

.signature-editor:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 2px;
}

.preview-signature {
  margin: 0 0 10px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 7px;
}

.signature-editor img,
.preview-signature img {
  max-width: 100%;
  height: auto;
}
```

- [ ] **Step 10: Run the tests and see them pass**

Run: `npm run typecheck && npx vitest run src/options`
Expected: no type errors, and PASS. A test elsewhere in `address-form.test.ts` that counted the form's buttons may now count one more, the hidden offer; if so, make it look its button up by its text.

- [ ] **Step 11: Look at it**

Run `npm run build`, then render `dist/options.html` in headless Chrome with a stubbed `chrome.storage` holding one address with a signature and one Gmail signature for it, in light and dark themes, with the form open on that address. Check: the editor and the preview are on white in both themes, the card says "Signature", and the offer button shows only when Gmail's signature differs.

- [ ] **Step 12: Commit**

```bash
npx prettier --write src/options
npm run check
git add src/options/signature-editor.ts src/options/signature-editor.test.ts src/options/address-form-model.ts src/options/address-form-model.test.ts src/options/address-form.ts src/options/address-form.test.ts src/options/address-views.ts src/options/address-views.test.ts src/options/actions.test.ts src/options/options.ts src/options/options.css
git commit -m "Let each address have its signature, written in its form

The signature is edited where the rest of an address is, because that
form is the one part of the page a finished test or domain check does
not redraw. Whatever is pasted is cleaned before it enters the page, and
the preview shows it as recipients will see it.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 6: The guide, the checklist and the spec

**Files:**
- Modify: `docs/setup.md`, `docs/manual-test.md`, `README.md`, `docs/superpowers/specs/2026-12-12-ehlo-unified-from-design.md`

**Interfaces:**
- Consumes: the behavior of Tasks 1 to 5.
- Produces: nothing code depends on.

- [ ] **Step 1: The guide**

In `docs/setup.md`, add this section before `## Keeping a copy of what you send`:

```md
## Signatures

Each address in ehlo can have its own signature. Press **Add signature** on the address's card
(it reads **Signature** once there is one), type or paste it into the form, and save.
Formatting, links, tables and pictures are kept. A picture has to load from an `https` address:
one on your website works, and so does the address Gmail gives a picture you added to a
signature there. A picture pasted straight from your computer is left out, and the form says
so.

If ehlo has seen the signature Gmail uses for that address, the form offers **Use the
signature Gmail has for this address**. ehlo sees it when a compose window is opened with that
address in From, so open one first if the button is not there.

In a compose window:

- Choosing an ehlo address that has a signature puts it in place of the message's signature.
- Choosing a Gmail address, or an ehlo address without a signature, puts back the signature
  the message had.
- A signature you changed by hand in that message is yours, and ehlo leaves it alone. Changing
  only its formatting does not count: ehlo compares the words and the pictures.
- A message without any signature gets ehlo's below your text and above the quoted text.
```

In the section `## What leaves your browser`, add one sentence in the paragraph about what is stored:

```md
The signatures ehlo keeps, yours and the ones it has seen Gmail use, are stored in the browser
and leave it only as part of the messages you send.
```

In `README.md`, add to the list of what ehlo does: `- A signature for each address, put in when you choose the address.`

- [ ] **Step 2: The checklist**

Append to `docs/manual-test.md`:

```md
## Signatures

79. **Write one.** On an address's card press **Add signature**. Type a name, make a word bold,
    add a link, and save.
    Expected: the form opens with the signature box focused. While typing, the same signature
    appears under "Recipients will see". After saving, the card's button reads **Signature**.
80. **Paste one.** Copy your signature from Gmail's settings (with its picture, if it has one)
    and paste it into the box. Then paste a picture copied from your computer.
    Expected: the Gmail signature arrives with its formatting and picture. The picture from
    your computer is left out and a line says why.
81. **Gmail's signature on offer.** Open a compose window with a Gmail address in From that has
    a signature in Gmail, close it, and edit the ehlo address of the same name in the options.
    Expected: a button "Use the signature Gmail has for this address". Pressing it fills the
    box, and the button goes away.
82. **Switching.** In a new compose window with Gmail's signature in it, choose the ehlo address
    in From, then your Gmail address again.
    Expected: ehlo's signature replaces Gmail's, then Gmail's is back, once, with nothing left
    over above or below it.
83. **An untouched window leaves nothing behind.** Make the ehlo address the default. Open a new
    compose window, type nothing, and close it.
    Expected: the window opens with ehlo's signature. After closing, no new draft is in Drafts.
84. **Your own edit is kept.** With ehlo's signature in the message, change a word of it by
    hand, then choose another address in From.
    Expected: your edited signature stays as you left it.
85. **What arrives.** Send a message as the ehlo address to another mailbox.
    Expected: the message shows ehlo's signature once, formatted, with its picture and a
    working link. The copy under **Sent with ehlo** shows the same.
86. **Gmail sends as before.** Choose the ehlo address, then your Gmail address, and send.
    Expected: the message arrives with Gmail's signature, once, exactly as Gmail sends it
    without ehlo.
87. **A reply.** Reply to a message and choose the ehlo address. Do it once with the quoted
    text folded away (the "…" button) and once with it opened. If you can, repeat with Gmail's
    setting "Insert signature before quoted text" switched the other way.
    Expected: ehlo's signature sits below your reply and above the quoted text. The sent
    message has one signature of yours, and none of Gmail's below the quoted text.
88. **An address without a signature.** Choose an ehlo address that has none.
    Expected: the message keeps the signature it had.
89. **An account without a Gmail signature.** In a Gmail account whose signature is "No
    signature", choose the ehlo address, then the Gmail address.
    Expected: ehlo's signature appears below the text, then is gone again without leaving empty
    lines that grow each time.
90. **A draft reopened.** Write a message as the ehlo address, close the window, and open the
    draft again.
    Expected: the signature is there once, and From shows the ehlo address. Choosing the Gmail
    address removes ehlo's signature.
91. **An address Gmail also sends, with a Gmail signature of its own.** If Gmail has a different
    signature for an alias that is also an ehlo address, choose that address in From.
    Expected: ehlo's signature for it, not Gmail's.
92. **Dark theme.** Open the options with the system in dark mode and edit a signature.
    Expected: the signature box and its preview are on white, and readable.
```

- [ ] **Step 3: The spec**

In `docs/superpowers/specs/2026-12-12-ehlo-unified-from-design.md`:

Replace the heading `### 3.7 Signatures (second build)` and everything up to the heading `### 3.8` with:

```md
### 3.7 Signatures

Each ehlo address may have a signature. An address without one leaves whatever signature
Gmail put in the message.

- Selecting an ehlo address that has a signature replaces the content of the message's
  signature block with it. If the message has no signature block, one is added at the end of
  the user's text, before any quoted text.
- Selecting a Gmail entry, or an ehlo address without a signature, puts back the signature the
  message had before ehlo first changed it. A block ehlo added is removed. Gmail may then
  change the signature again by its own rules.
- ehlo never overwrites a signature block the user has edited. It replaces a block only when
  it recognizes what is in it:
  - the signature Gmail put in a window nobody had written in yet;
  - a signature ehlo has seen Gmail use for this account;
  - what the block holds right after ehlo changed Gmail's From, when that differs from what it
    held just before, because Gmail swaps signatures by itself in accounts that have one per
    address;
  - one of the account's ehlo signatures;
  - nothing at all.

  Text and picture addresses are compared, not markup, so Gmail tidying the HTML does not
  count as an edit, and neither does the user changing only the formatting. Anything else is
  the user's own and is left alone.
- When ehlo has no record of the signature a window started with, as with a draft reopened
  later, selecting a Gmail entry removes ehlo's signature and leaves the block empty.
- Only the signature block in the user's own text is touched, never one inside quoted text.
- Gmail's From is changed before the signature, and the signature is set again when Gmail
  reports that its From changed, so that a signature Gmail swaps in is seen and replaced.

A signature is HTML. It is cleaned when it is pasted, when it is saved and again when it is
inserted, because it is written into ehlo's own page and into Gmail's: only plain formatting,
links to `http`, `https` and `mailto`, images from `https`, and tables survive. No scripts, no
event attributes, no styles that load anything or move content out of its place. A signature
may be at most 20,000 characters of HTML.

To make moving easy, ehlo notes the signature Gmail puts in a compose window, together with
the address Gmail had selected there: in a fresh window, and when Gmail swaps it after a
change of From. The address form offers "Use the signature Gmail has for this address" when it
has one. ehlo does this only for Gmail accounts that have an ehlo address.

```

In 3.10, replace the two lines about the card's actions with:

```md
  - its actions: Send test, Signature, Check domain, Edit, Remove. Check domain opens a panel
    inside the card. Signature opens the address form with the signature field focused, and
    reads "Add signature" until the address has one.
```

and in the paragraph that begins "Adding or editing an address asks for", replace "the color, the connection, and whether it is the default" with "the color, the connection, an optional signature, and whether it is the default", and add at the end of that paragraph:

```md
The signature is edited in the form and not on the card, because the cards are redrawn
whenever a test or a domain check finishes and the form is not. It is shown, and its preview
with it, on white in both themes: a signature brings colors chosen for a white page.
```

In 4.1, replace `  signatureHtml: string | null; // second build` with `  signatureHtml?: string | null; // absent on addresses saved before signatures`, and in the list of stored keys describe `gmailSignatures` as "(per Gmail account, then per address)".

In 4.4, replace the line `setSignature(html: string | null): void;          // second build; null restores` with:

```ts
knowSignatures(known: { ehlo: string[]; gmail: string[] }): void;
setSignature(html: string | null): void;          // null puts back what was there
```

In 4.6, after the sentence about what the compose config gains, add: "It also carries the signatures Gmail was seen to use for the account, which the content script only compares against."

In section 8, replace the paragraph that begins "Still to be seen during the last plan" with:

```md
Still to be seen in the signature checks of the manual checklist: that replacing the signature
block neither leaves a draft behind in an untouched window nor disturbs what Gmail sends;
whether Gmail swaps signatures at the moment its From changes or a moment later; and where
Gmail keeps its own signature in a reply whose quoted text is folded away.
```

- [ ] **Step 4: Check, build, commit**

```bash
npx prettier --write docs/setup.md docs/manual-test.md README.md docs/superpowers/specs/2026-12-12-ehlo-unified-from-design.md
npm run check
npm run build
npm run package
git diff main -- manifest.json package.json
git add docs/setup.md docs/manual-test.md README.md docs/superpowers/specs/2026-12-12-ehlo-unified-from-design.md
git commit -m "Describe signatures in the guide, the checklist and the spec

The spec now says what was built: the editor in the address form, and
Gmail's own swap of a signature counted as Gmail's and not the user's.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

Expected from the `git diff`: nothing. No permission and no dependency was added.

- [ ] **Step 5: Hand over**

Tell the owner to reload ehlo from `dist/` at `chrome://extensions`, reload Gmail, and run items 79 to 92 of `docs/manual-test.md`. Items 83, 87 and 91 are the ones whose outcome is not known in advance; record what they show in section 8 of the spec.
