# ehlo Gmail (Plan 2 of 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect the core built in Plan 1 to Gmail's compose window, so that choosing a custom address in a From row and pressing Send delivers the message through Resend, and ship it as a loadable extension with a setup guide.

**Architecture:** `src/gmail/` is the only code that touches Gmail's page or InboxSDK. It implements the `ComposeHandle` interface from `src/send/compose-handle.ts` over a narrow `ComposeViewLike` interface, so everything except the entry file is unit-tested with jsdom and fakes. The content script creates one send flow per compose window. The service worker gains one request, `ehlo/read-ik`, and hosts InboxSDK's page-world injection.

**Tech Stack:** TypeScript, esbuild, Vitest with jsdom for DOM tests, `@inboxsdk/core` 2.2.37 (exact), Chrome Manifest V3.

**Spec:** `docs/superpowers/specs/2026-12-11-ehlo-design.md`

## Global Constraints

- The project name is `ehlo`, always lowercase, in code, copy and docs.
- No server run by the project. The only network destination for message content is `https://api.resend.com`.
- No Google sign-in and no Gmail API scopes.
- The Resend key is read only in trusted extension contexts. Nothing in `src/gmail/` touches `chrome.storage`. No reply to the content script contains the key.
- Nothing outside `src/gmail/` imports `@inboxsdk/core` or queries Gmail's DOM. The one exception is `src/background/index.ts`, which imports `@inboxsdk/core/background.js`.
- `src/message/` stays free of DOM and browser-only APIs.
- Fail closed: no code path sends from the Gmail address on the user's behalf. Sending from Gmail instead is always a button the user presses.
- Every promise a `ComposeHandle` returns settles. Anything that waits on Gmail or the network has a time limit.
- Reading the same unchanged draft twice returns deeply equal data. The retry rule in spec section 6 compares drafts, so nothing random or time-based may enter a `Draft`.
- Text from Gmail, from Resend or from the user reaches the page only through `textContent` or `setAttribute`. No `innerHTML` assignment of anything that is not a constant.
- Manifest after this plan: permissions `storage`, `scripting`, `declarativeNetRequest`; host permissions `https://mail.google.com/*`, `https://mail-attachment.googleusercontent.com/*`, `https://api.resend.com/*`. Nothing else.
- `@inboxsdk/core` is pinned to exactly `2.2.37`. The privacy statement in spec section 8 describes that version.
- No comments that restate what code does. A comment is allowed only for a contract the code cannot express.
- Never use `--no-verify`. Never disable a test to make it pass.
- Stage files by name. Never `git add -A` or `git add .`: an untracked `.env` holding a live key sits in the repository root.
- End every commit message with the attribution line the session requires.
- Before each commit run `npm run format` and then `npm run check`; both must succeed.

## Facts still open

Spike 0.0.8 answers these against live Gmail. Each names the task it can change. The code below is written so that every one of them fails closed if the answer is the unlucky one; a result that differs is handled by a ruling in the task named, with a test for the observed markup.

| # | Question | Written assuming | Task |
| --- | --- | --- | --- |
| 1 | After the quote is expanded in a reply, is it in the body only, or in the body and `uet`? | Either. `uet` is skipped whenever the body already holds a `gmail_quote` element | 2 |
| 2 | What does a picture inside quoted or forwarded text look like, and can the content script download it? | An `img` whose source is on `mail.google.com`, downloadable with the session | 3 |
| 3 | What does an attachment chip look like while it uploads? | An `input[name="attach"]` whose chip has no download link yet, or a `role="progressbar"` element | 2 |
| 4 | Does InboxSDK's `scheduleSendMenuOpening` fire, and does `cancel()` stop the schedule dialog? | Yes | 5 |
| 5 | Do `addComposeNotice` and an overlay inside the compose element render properly? | Yes, with a fallback that prepends the notice to the compose element | 4, 5 |
| 6 | Does the block rule still match with `initiatorDomains: ["mail.google.com"]`? | Yes | 8 |
| 7 | Is Gmail's Show original page laid out so that the header block ends at the first blank line after `Message-ID`? | Yes | 1 |
| 8 | Does every `input[name="composeid"]` on the page belong to a compose window InboxSDK reports? | Yes | 7 |
| 9 | Is `rm` filled when InboxSDK announces a reply, or a moment later? | Either. `originalRecipients` waits up to two seconds for it | 5 |
| 10 | Does the service worker download attachments with only `mail-attachment.googleusercontent.com` as the extra host permission? | Yes | 8 |

## Review Focus

Failure modes the spec implies that are most likely to bite a real user. Each has a pinning test in the task named.

1. An address typed into To but not yet turned into a chip when the user presses Ctrl+Enter. Gmail would have added it while sending; ehlo has stopped Gmail's send, so the message would go out without that recipient. The read must refuse. Task 2, `compose-fields.test.ts`; Task 5, `compose-handle.test.ts`.
2. "Send from Gmail address instead" lets one Gmail send through. If Gmail's Send button is not clicked after all, that permission must lapse, or the user's next Send with a custom address would leave from Gmail. Task 5, `compose-handle.test.ts`.
3. A picture that cannot be downloaded, or a Gmail URL that answers with something that is not an image. The message must not go out with a broken picture or with a Gmail URL in it. Task 3, `inline-images.test.ts`.
4. A line in the body of the original message that looks like a header (`To: someone`, `References: <x>`), for example a pasted forward. It must not change which From address is chosen or how the reply threads. Task 1, `original-message.test.ts`.
5. Error text from Resend containing markup. It must appear as text. Task 4, `compose-ui.test.ts`.

## File Structure

```
src/gmail/
  with-timeout.ts          withTimeout: reject with DraftReadError when time runs out
  page-fetch.ts            createPageFetcher: session fetches from the content script
  original-message.ts      parseOriginalMessage, originalMessageUrl, createOriginalMessageLoader
  compose-fields.ts        reads of the compose form: draft ID, replied message, quote,
                           attachments, unfinished recipient text
  inline-images.ts         createImageReader: turns blob and Gmail-hosted pictures into
                           inline attachments
  from-control.ts          createFromControl: the select in the From row
  compose-ui.ts            createOverlay, fillNotice
  compose-handle.ts        ComposeViewLike, createComposeHandle
  inboxsdk-adapter.ts      adaptComposeView: InboxSDK ComposeView to ComposeViewLike
  inboxsdk-app-id.ts       INBOXSDK_APP_ID
  background-client.ts     createBackgroundClient: typed requests to the service worker
  compose-watch.ts         unclaimedComposeForms, startComposeWatch
  page-banner.ts           createPageBanner
  leave-guard.ts           createLeaveGuard
  content.ts               content script entry
  content.css              styles for everything ehlo adds to the page
src/background/
  read-ik.ts               readIk: Gmail's account key, read in the page's main world
  protocol.ts, router.ts, index.ts   (modified)
rules/block-inboxsdk.json  the static rule that blocks InboxSDK's reporting
scripts/package.mjs        builds and zips dist/
docs/manual-test.md, docs/setup.md, docs/release.md
```

Tests sit beside the file they test as `<name>.test.ts`. A test that needs a DOM starts with `// @vitest-environment jsdom`.

Every code block in this plan was extracted into a scratch copy of the repository on 2026-12-12 and run there: `npm run check` passed with 310 tests, and `npm run build` and `npm run package` produced the nine files named in Task 8. What has not been run is anything against live Gmail.

---

### Task 1: Dependencies and the original-message reader

**Files:**
- Modify: `package.json`, `package-lock.json`
- Create: `src/gmail/with-timeout.ts`, `src/gmail/page-fetch.ts`, `src/gmail/original-message.ts`
- Test: `src/gmail/with-timeout.test.ts`, `src/gmail/page-fetch.test.ts`, `src/gmail/original-message.test.ts`

**Interfaces:**
- Consumes: `DraftReadError` from `src/send/compose-handle.ts`; `ReplyContext` from `src/types.ts`.
- Produces:
  - `withTimeout<T>(work: Promise<T>, milliseconds: number, part: string): Promise<T>`
  - `interface FetchedBytes { bytes: Uint8Array; contentType: string }`
  - `interface PageFetcher { text(url: string): Promise<string>; bytes(url: string): Promise<FetchedBytes> }`
  - `createPageFetcher(fetchFn: typeof fetch): PageFetcher`
  - `interface OriginalMessage { recipients: string[]; reply: ReplyContext | null }`
  - `parseOriginalMessage(page: string): OriginalMessage`
  - `originalMessageUrl(base: string, ik: string, messageId: string): string`
  - `createOriginalMessageLoader(deps: { base: string; readIk(): Promise<string | null>; fetchText(url: string): Promise<string> }): (messageId: string) => Promise<OriginalMessage>`

- [ ] **Step 1: Confirm the branch and install the two dependencies**

```bash
cd ~/ehlo
git branch --show-current
```

Expected: `gmail`.

```bash
npm install --save-exact @inboxsdk/core@2.2.37
npm install --save-dev jsdom
```

Expected: both succeed. `package.json` gains `"dependencies": { "@inboxsdk/core": "2.2.37" }` with no caret, and `jsdom` under `devDependencies`.

- [ ] **Step 2: Write the failing tests**

`src/gmail/with-timeout.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DraftReadError } from '../send/compose-handle';
import { withTimeout } from './with-timeout';

describe('withTimeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('passes a result through', async () => {
    await expect(withTimeout(Promise.resolve('ok'), 1000, 'the body')).resolves.toBe('ok');
  });

  it('passes a failure through', async () => {
    await expect(withTimeout(Promise.reject(new Error('boom')), 1000, 'the body')).rejects.toThrow(
      'boom',
    );
  });

  it('rejects, naming what was being read, when time runs out', async () => {
    const never = new Promise<string>(() => undefined);
    const failure = withTimeout(never, 1000, 'the body').catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(1000);
    const error = await failure;
    expect(error).toBeInstanceOf(DraftReadError);
    expect((error as DraftReadError).part).toBe('the body');
  });

  it('does not reject before time runs out', async () => {
    const never = new Promise<string>(() => undefined);
    const settled = vi.fn();
    withTimeout(never, 1000, 'the body').then(settled, settled);
    await vi.advanceTimersByTimeAsync(999);
    expect(settled).not.toHaveBeenCalled();
  });
});
```

`src/gmail/page-fetch.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { createPageFetcher } from './page-fetch';

const URL_IN_GMAIL = 'https://mail.google.com/mail/u/0/?view=om';

function answering(response: Partial<Response>) {
  return vi.fn<typeof fetch>(async () => response as Response);
}

function okResponse(overrides: Partial<Response> = {}): Partial<Response> {
  return {
    ok: true,
    status: 200,
    url: URL_IN_GMAIL,
    headers: new Headers({ 'content-type': 'Image/PNG; charset=binary' }),
    text: async () => 'page text',
    arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer as ArrayBuffer,
    ...overrides,
  };
}

describe('page fetcher', () => {
  it('fetches with the session and a time limit', async () => {
    const fetchFn = answering(okResponse());
    await createPageFetcher(fetchFn).text(URL_IN_GMAIL);
    expect(fetchFn).toHaveBeenCalledWith(URL_IN_GMAIL, {
      credentials: 'include',
      signal: expect.any(AbortSignal),
    });
  });

  it('returns text', async () => {
    expect(await createPageFetcher(answering(okResponse())).text(URL_IN_GMAIL)).toBe('page text');
  });

  it('returns bytes with a bare, lower-case content type', async () => {
    const fetched = await createPageFetcher(answering(okResponse())).bytes(URL_IN_GMAIL);
    expect([...fetched.bytes]).toEqual([1, 2, 3]);
    expect(fetched.contentType).toBe('image/png');
  });

  it('reports an empty content type when Gmail declares none', async () => {
    const fetchFn = answering(okResponse({ headers: new Headers() }));
    expect((await createPageFetcher(fetchFn).bytes(URL_IN_GMAIL)).contentType).toBe('');
  });

  it('fails when Gmail redirects to the sign-in page', async () => {
    const fetchFn = answering(okResponse({ url: 'https://accounts.google.com/ServiceLogin' }));
    await expect(createPageFetcher(fetchFn).text(URL_IN_GMAIL)).rejects.toThrow('sign in');
  });

  it('fails on an error status', async () => {
    const fetchFn = answering(okResponse({ ok: false, status: 404 }));
    await expect(createPageFetcher(fetchFn).bytes(URL_IN_GMAIL)).rejects.toThrow('404');
  });
});
```

`src/gmail/original-message.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { DraftReadError } from '../send/compose-handle';
import {
  createOriginalMessageLoader,
  originalMessageUrl,
  parseOriginalMessage,
} from './original-message';

const PAGE = `<html><body>
<table><tr><th>Message ID</th><td>&lt;orig@mail.example&gt;</td></tr>
<tr><th>To:</th><td>Me Work &lt;me@example.com&gt;</td></tr></table>
<pre class="raw_message_text" id="raw_message_text">Delivered-To: me@gmail.com
Received: by 2002:a05 with SMTP id x1;
        Fri, 11 Dec 2026 10:00:00 -0800 (PST)
Message-ID: &lt;orig@mail.example&gt;
In-Reply-To: &lt;parent@mail.example&gt;
References: &lt;root@mail.example&gt;
 &lt;parent@mail.example&gt;
From: Ann &lt;ann@example.org&gt;
Reply-To: Ann Elsewhere &lt;ann@elsewhere.example&gt;
To: Me Work &lt;ME@example.com&gt;, "Lee, Bo" &lt;bo@example.net&gt;
Cc: Team &lt;team@example.org&gt;
Subject: Hello &amp; welcome

To: decoy@example.com
References: &lt;decoy@body.example&gt;
</pre></body></html>`;

describe('parseOriginalMessage', () => {
  it('reads the recipients from To and Cc, lower-cased and without repeats', () => {
    expect(parseOriginalMessage(PAGE).recipients).toEqual([
      'me@example.com',
      'bo@example.net',
      'team@example.org',
    ]);
  });

  it('reads the threading headers, joining folded lines', () => {
    expect(parseOriginalMessage(PAGE).reply).toEqual({
      messageId: '<orig@mail.example>',
      inReplyTo: '<parent@mail.example>',
      references: '<root@mail.example> <parent@mail.example>',
    });
  });

  it('ignores lines in the message body that look like headers', () => {
    const parsed = parseOriginalMessage(PAGE);
    expect(parsed.recipients).not.toContain('decoy@example.com');
    expect(parsed.reply?.references).not.toContain('decoy');
  });

  it('does not treat Reply-To or Delivered-To as To', () => {
    const recipients = parseOriginalMessage(PAGE).recipients;
    expect(recipients).not.toContain('ann@elsewhere.example');
    expect(recipients).not.toContain('me@gmail.com');
  });

  it('reads a message that starts a conversation', () => {
    const page = 'Message-Id: &lt;first@mail.example&gt;\r\nTo: me@example.com\r\n\r\nBody';
    expect(parseOriginalMessage(page)).toEqual({
      recipients: ['me@example.com'],
      reply: { messageId: '<first@mail.example>', inReplyTo: null, references: null },
    });
  });

  it('has no threading when the page holds no Message-ID', () => {
    expect(parseOriginalMessage('<html><body>Something else</body></html>')).toEqual({
      recipients: [],
      reply: null,
    });
  });

  it('never returns a message ID containing white space or markup', () => {
    const page = 'Message-ID: &lt;a@b.example&gt;</pre><script>x</script>\n\nBody';
    expect(parseOriginalMessage(page).reply?.messageId).toBe('<a@b.example>');
  });
});

describe('originalMessageUrl', () => {
  it('builds the Show original address for a message', () => {
    expect(
      originalMessageUrl('https://mail.google.com/mail/u/0/', 'abc123', 'msg-f:1883663319791684249'),
    ).toBe(
      'https://mail.google.com/mail/u/0/?ik=abc123&permmsgid=msg-f%3A1883663319791684249&view=om',
    );
  });
});

describe('original message loader', () => {
  function setup(overrides: { ik?: string | null; fetchText?: (url: string) => Promise<string> }) {
    const fetchText = vi.fn(overrides.fetchText ?? (async () => PAGE));
    const readIk = vi.fn(async () => (overrides.ik === undefined ? 'abc123' : overrides.ik));
    const load = createOriginalMessageLoader({
      base: 'https://mail.google.com/mail/u/0/',
      readIk,
      fetchText,
    });
    return { load, fetchText, readIk };
  }

  it('fetches the Show original page and parses it', async () => {
    const { load, fetchText } = setup({});
    const message = await load('msg-f:1');
    expect(fetchText).toHaveBeenCalledWith(
      'https://mail.google.com/mail/u/0/?ik=abc123&permmsgid=msg-f%3A1&view=om',
    );
    expect(message.reply?.messageId).toBe('<orig@mail.example>');
  });

  it('fetches a message once however often it is asked for', async () => {
    const { load, fetchText } = setup({});
    await Promise.all([load('msg-f:1'), load('msg-f:1')]);
    await load('msg-f:1');
    expect(fetchText).toHaveBeenCalledTimes(1);
  });

  it('tries again after a failed fetch', async () => {
    let calls = 0;
    const { load } = setup({
      fetchText: async () => {
        calls += 1;
        if (calls === 1) throw new Error('offline');
        return PAGE;
      },
    });
    await expect(load('msg-f:1')).rejects.toThrow('offline');
    expect((await load('msg-f:1')).recipients).toContain('me@example.com');
  });

  it('fails with a read error when the account key cannot be found', async () => {
    const { load, fetchText } = setup({ ik: null });
    await expect(load('msg-f:1')).rejects.toBeInstanceOf(DraftReadError);
    expect(fetchText).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx vitest run src/gmail`
Expected: FAIL. All three files report that `./with-timeout`, `./page-fetch` and `./original-message` cannot be resolved.

- [ ] **Step 4: Implement**

`src/gmail/with-timeout.ts`:

```ts
import { DraftReadError } from '../send/compose-handle';

export function withTimeout<T>(work: Promise<T>, milliseconds: number, part: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new DraftReadError(part)), milliseconds);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
```

`src/gmail/page-fetch.ts`:

```ts
const SIGN_IN_PREFIX = 'https://accounts.google.com/';
const PAGE_FETCH_TIMEOUT_MS = 30_000;

export interface FetchedBytes {
  bytes: Uint8Array;
  contentType: string;
}

export interface PageFetcher {
  text(url: string): Promise<string>;
  bytes(url: string): Promise<FetchedBytes>;
}

export function createPageFetcher(fetchFn: typeof fetch): PageFetcher {
  async function get(url: string): Promise<Response> {
    const response = await fetchFn(url, {
      credentials: 'include',
      signal: AbortSignal.timeout(PAGE_FETCH_TIMEOUT_MS),
    });
    if (response.url.startsWith(SIGN_IN_PREFIX)) {
      throw new Error('Gmail asked to sign in again');
    }
    if (!response.ok) throw new Error(`Gmail answered ${response.status}`);
    return response;
  }

  return {
    async text(url) {
      return (await get(url)).text();
    },
    async bytes(url) {
      const response = await get(url);
      const declared = response.headers.get('content-type') ?? '';
      return {
        bytes: new Uint8Array(await response.arrayBuffer()),
        contentType: declared.split(';')[0]?.trim().toLowerCase() ?? '',
      };
    },
  };
}
```

`src/gmail/original-message.ts`:

```ts
import { DraftReadError } from '../send/compose-handle';
import type { ReplyContext } from '../types';

export interface OriginalMessage {
  recipients: string[];
  reply: ReplyContext | null;
}

export interface OriginalMessageDeps {
  base: string;
  readIk(): Promise<string | null>;
  fetchText(url: string): Promise<string>;
}

const ENTITIES: Record<string, string> = {
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&amp;': '&',
};
const ADDRESS = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const MESSAGE_ID = /<[^<>\s@]+@[^<>\s@]+>/g;

function decodeEntities(text: string): string {
  return text.replace(/&(?:lt|gt|quot|#39|amp);/g, (entity) => ENTITIES[entity] ?? entity);
}

function throughEndOfHeaders(text: string): string {
  const start = text.search(/(?:^|>)Message-ID:/im);
  if (start === -1) return text;
  const length = text.slice(start).search(/\r?\n\r?\n/);
  return length === -1 ? text : text.slice(0, start + length);
}

function headerValues(headers: string, name: string): string[] {
  const pattern = new RegExp(`(?:^|>)${name}:[ \\t]*(.+)$`, 'gim');
  return [...headers.matchAll(pattern)].map((match) => match[1] ?? '');
}

function firstMessageIds(headers: string, name: string): string[] {
  for (const value of headerValues(headers, name)) {
    const ids = value.match(MESSAGE_ID);
    if (ids) return ids;
  }
  return [];
}

export function parseOriginalMessage(page: string): OriginalMessage {
  const headers = throughEndOfHeaders(decodeEntities(page)).replace(/\r?\n[ \t]+/g, ' ');
  const addresses = [...headerValues(headers, 'To'), ...headerValues(headers, 'Cc')].flatMap(
    (value) => value.match(ADDRESS) ?? [],
  );
  const recipients = [...new Set(addresses.map((address) => address.toLowerCase()))];

  const messageId = firstMessageIds(headers, 'Message-ID')[0];
  if (messageId === undefined) return { recipients, reply: null };

  const references = firstMessageIds(headers, 'References');
  return {
    recipients,
    reply: {
      messageId,
      inReplyTo: firstMessageIds(headers, 'In-Reply-To')[0] ?? null,
      references: references.length > 0 ? references.join(' ') : null,
    },
  };
}

export function originalMessageUrl(base: string, ik: string, messageId: string): string {
  const query = new URLSearchParams({ ik, permmsgid: messageId, view: 'om' });
  return `${base}?${query.toString()}`;
}

export function createOriginalMessageLoader(
  deps: OriginalMessageDeps,
): (messageId: string) => Promise<OriginalMessage> {
  const loads = new Map<string, Promise<OriginalMessage>>();

  async function load(messageId: string): Promise<OriginalMessage> {
    const ik = await deps.readIk();
    if (ik === null) {
      throw new DraftReadError("the original message, because Gmail's account key was not found");
    }
    return parseOriginalMessage(await deps.fetchText(originalMessageUrl(deps.base, ik, messageId)));
  }

  return (messageId) => {
    const known = loads.get(messageId);
    if (known) return known;
    const loading = load(messageId);
    loads.set(messageId, loading);
    loading.catch(() => loads.delete(messageId));
    return loading;
  };
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/gmail`
Expected: PASS, 22 tests in 3 files.

- [ ] **Step 6: Check the page layout against spike 0.0.8 (open fact 7)**

In the spike report for a reply, `replyTarget.sources[0]` now carries `preTags`, `messageIdOffset`, `firstPreOffset`, `toLines` and `ccLines`. Confirm that `messageIdOffset` is greater than `firstPreOffset` and that `toLines` lists the real recipients. If the page is laid out differently, add a test to `original-message.test.ts` with a fixture shaped like the observed page, make it pass, and record the ruling.

- [ ] **Step 7: Format, check and commit**

```bash
npm run format
npm run check
git add package.json package-lock.json src/gmail/with-timeout.ts src/gmail/with-timeout.test.ts src/gmail/page-fetch.ts src/gmail/page-fetch.test.ts src/gmail/original-message.ts src/gmail/original-message.test.ts
git commit -m "Read the original message's recipients and threading headers

A reply needs two things from the message it answers: who it was sent
to, to choose the From address, and its Message-ID and References, to
thread. Both come from one fetch of Gmail's Show original page, cached
per message, so the reader works when the conversation is not on
screen. Only the header block is read, so a pasted forward in the body
cannot change the From address or the threading."
```

---

### Task 2: Reads of the compose form

**Files:**
- Create: `src/gmail/compose-fields.ts`
- Test: `src/gmail/compose-fields.test.ts`

**Interfaces:**
- Consumes: `AttachmentRef`, `Contact` from `src/types.ts`.
- Produces:
  - `draftIdOf(root: ParentNode): string | null`
  - `repliedMessageIdOf(root: ParentNode): string | null`
  - `quotedHtmlOf(root: ParentNode, body: Element): string`
  - `interface AttachmentScan { attachments: AttachmentRef[]; pendingUploads: number }`
  - `scanAttachments(root: ParentNode): AttachmentScan`
  - `unfinishedRecipientText(root: ParentNode): string | null`
  - `interface GmailContact { emailAddress: string; name?: string | null }`
  - `toContacts(contacts: GmailContact[]): Contact[]`

The chip markup in the tests is copied from what the spike recorded in live Gmail on 2026-12-12, with file names and IDs shortened.

- [ ] **Step 1: Write the failing test**

`src/gmail/compose-fields.test.ts`:

```ts
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  draftIdOf,
  quotedHtmlOf,
  repliedMessageIdOf,
  scanAttachments,
  toContacts,
  unfinishedRecipientText,
} from './compose-fields';

const UPLOADED_CHIP = `<div class="dL" tabindex="-1"><input name="attach" type="hidden" value="#msg-a:r629_#msg-a:r629_null_-1" checked=""><a class="dO" href="https://mail.google.com/mail/u/0/?ui=2&amp;ik=abc123&amp;attid=0.1&amp;permmsgid=msg-a:r629&amp;view=att&amp;disp=safe&amp;realattid=f_1&amp;zw" target="_blank"><div class="vI">Report (final).pdf</div> <div class="vJ">(6,823K)</div></a> <div role="button" aria-label="Remove attachment" class="vq" tabindex="-1"></div></div>`;

const FORWARDED_CHIP = `<div class="dL" tabindex="-1"><input name="attach" type="hidden" value="#msg-a:r706_#msg-a:r706_0.2_-1" checked=""><a class="dO" href="https://mail.google.com/mail/u/0/?ui=2&amp;ik=abc123&amp;attid=0.2&amp;permmsgid=msg-f:1883&amp;th=1a24&amp;view=att&amp;disp=safe&amp;realattid=f_2&amp;zw" target="_blank"><div class="vI">Minutes.pdf</div> <div class="vJ">(185K)</div></a> <div role="button" aria-label="Remove attachment" class="vq" tabindex="-1"></div></div>`;

const UPLOADING_CHIP = `<div class="dL" tabindex="-1"><input name="attach" type="hidden" value="pending"><div class="vI">Big.zip</div></div>`;

function compose(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
}

function field(name: string, value: string): string {
  const input = document.createElement('input');
  input.type = 'hidden';
  input.name = name;
  input.setAttribute('value', value);
  return input.outerHTML;
}

describe('draftIdOf', () => {
  it('reads the draft field without its leading hash', () => {
    expect(draftIdOf(compose(field('draft', '#msg-a:r-1544103672996127426')))).toBe(
      'msg-a:r-1544103672996127426',
    );
  });

  it('is null when the field is empty or missing', () => {
    expect(draftIdOf(compose(field('draft', '')))).toBeNull();
    expect(draftIdOf(compose(''))).toBeNull();
  });
});

describe('repliedMessageIdOf', () => {
  it('reads the message a reply or forward targets', () => {
    expect(repliedMessageIdOf(compose(field('rm', '#msg-f:1883663319791684249')))).toBe(
      'msg-f:1883663319791684249',
    );
  });

  it('is null for a new message', () => {
    expect(repliedMessageIdOf(compose(field('rm', '')))).toBeNull();
  });
});

describe('quotedHtmlOf', () => {
  const QUOTE = '<div class="gmail_quote"><blockquote>Earlier</blockquote></div>';

  it('returns the collapsed quote', () => {
    const root = compose(`${field('uet', QUOTE)}<div class="body"><div>Hi</div></div>`);
    expect(quotedHtmlOf(root, root.querySelector('.body') as Element)).toBe(QUOTE);
  });

  it('is empty when there is no quote', () => {
    const root = compose(`${field('uet', '')}<div class="body"><div>Hi</div></div>`);
    expect(quotedHtmlOf(root, root.querySelector('.body') as Element)).toBe('');
  });

  it('is empty when the body already holds the quote, so it is not sent twice', () => {
    const root = compose(`${field('uet', QUOTE)}<div class="body"><div>Hi</div>${QUOTE}</div>`);
    expect(quotedHtmlOf(root, root.querySelector('.body') as Element)).toBe('');
  });
});

describe('scanAttachments', () => {
  it('lists each finished attachment with its file name and download link', () => {
    expect(scanAttachments(compose(UPLOADED_CHIP + FORWARDED_CHIP))).toEqual({
      attachments: [
        {
          filename: 'Report (final).pdf',
          url: 'https://mail.google.com/mail/u/0/?ui=2&ik=abc123&attid=0.1&permmsgid=msg-a:r629&view=att&disp=safe&realattid=f_1&zw',
        },
        {
          filename: 'Minutes.pdf',
          url: 'https://mail.google.com/mail/u/0/?ui=2&ik=abc123&attid=0.2&permmsgid=msg-f:1883&th=1a24&view=att&disp=safe&realattid=f_2&zw',
        },
      ],
      pendingUploads: 0,
    });
  });

  it('counts a chip with no download link as still uploading', () => {
    const scan = scanAttachments(compose(UPLOADED_CHIP + UPLOADING_CHIP));
    expect(scan.attachments).toHaveLength(1);
    expect(scan.pendingUploads).toBe(1);
  });

  it('counts a progress bar as still uploading', () => {
    const scan = scanAttachments(compose('<div><div role="progressbar"></div></div>'));
    expect(scan.pendingUploads).toBe(1);
  });

  it('names an attachment whose chip shows no file name', () => {
    const chip =
      '<div><input name="attach" type="hidden" value="x"><a href="https://mail.google.com/mail/u/0/?view=att&amp;attid=0.1"></a></div>';
    expect(scanAttachments(compose(chip)).attachments[0]?.filename).toBe('attachment-1');
  });

  it('ignores a link in the message body that points at an attachment', () => {
    const body = '<div class="body"><a href="https://mail.google.com/mail/u/0/?view=att">x</a></div>';
    expect(scanAttachments(compose(body))).toEqual({ attachments: [], pendingUploads: 0 });
  });
});

describe('unfinishedRecipientText', () => {
  it('is null when every recipient field is empty', () => {
    const root = compose('<input role="combobox" value=""><input role="combobox" value="  ">');
    expect(unfinishedRecipientText(root)).toBeNull();
  });

  it('returns text that has not become an address chip yet', () => {
    const root = compose('<input role="combobox" value=""><input role="combobox" value=" bob@exam ">');
    expect(unfinishedRecipientText(root)).toBe('bob@exam');
  });

  it('shortens very long text', () => {
    const root = compose('<input role="combobox">');
    (root.querySelector('input') as HTMLInputElement).value = 'x'.repeat(200);
    expect(unfinishedRecipientText(root)).toHaveLength(60);
  });
});

describe('toContacts', () => {
  it('maps InboxSDK contacts, with an empty name when none is known', () => {
    expect(
      toContacts([
        { emailAddress: 'bob@example.org', name: 'Bob' },
        { emailAddress: 'cy@example.org' },
        { emailAddress: 'di@example.org', name: null },
      ]),
    ).toEqual([
      { name: 'Bob', address: 'bob@example.org' },
      { name: '', address: 'cy@example.org' },
      { name: '', address: 'di@example.org' },
    ]);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/gmail/compose-fields.test.ts`
Expected: FAIL, `./compose-fields` cannot be resolved.

- [ ] **Step 3: Implement `src/gmail/compose-fields.ts`**

```ts
import type { AttachmentRef, Contact } from '../types';

const MAX_SHOWN_TEXT = 60;

export interface AttachmentScan {
  attachments: AttachmentRef[];
  pendingUploads: number;
}

export interface GmailContact {
  emailAddress: string;
  name?: string | null;
}

function fieldValue(root: ParentNode, name: string): string {
  return root.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value ?? '';
}

function withoutHash(value: string): string | null {
  const stripped = value.replace(/^#/, '');
  return stripped === '' ? null : stripped;
}

export function draftIdOf(root: ParentNode): string | null {
  return withoutHash(fieldValue(root, 'draft'));
}

export function repliedMessageIdOf(root: ParentNode): string | null {
  return withoutHash(fieldValue(root, 'rm'));
}

export function quotedHtmlOf(root: ParentNode, body: Element): string {
  return body.querySelector('.gmail_quote') ? '' : fieldValue(root, 'uet');
}

export function scanAttachments(root: ParentNode): AttachmentScan {
  const attachments: AttachmentRef[] = [];
  let pendingUploads = root.querySelectorAll('[role="progressbar"]').length;

  root.querySelectorAll<HTMLInputElement>('input[name="attach"]').forEach((input, index) => {
    const link = input.parentElement?.querySelector<HTMLAnchorElement>('a[href*="view=att"]');
    if (!link) {
      pendingUploads += 1;
      return;
    }
    const shownName = link.firstElementChild?.textContent?.trim();
    attachments.push({ filename: shownName || `attachment-${index + 1}`, url: link.href });
  });

  return { attachments, pendingUploads };
}

export function unfinishedRecipientText(root: ParentNode): string | null {
  for (const input of root.querySelectorAll<HTMLInputElement>('input[role="combobox"]')) {
    const text = input.value.trim();
    if (text !== '') return text.slice(0, MAX_SHOWN_TEXT);
  }
  return null;
}

export function toContacts(contacts: GmailContact[]): Contact[] {
  return contacts.map((contact) => ({ name: contact.name ?? '', address: contact.emailAddress }));
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/gmail/compose-fields.test.ts`
Expected: PASS, 16 tests.

- [ ] **Step 5: Check the two assumptions against spike 0.0.8 (open facts 1 and 3)**

- Fact 1: in the report taken after expanding the quote, compare `collapsedQuote.length` with `quoteState.bodyHasGmailQuote`. Either answer is handled. If `collapsedQuote.length` is 0 after expanding, note in the ledger that the `gmail_quote` check is a safeguard that never fires in practice.
- Fact 3: in the upload report, the `eventLog` holds `added` entries and `attachment snapshot` entries taken 0.3, 1.5 and 4 seconds after the file was chosen. Confirm that during the upload either `attachInputs` exceeds `downloadLinks` or `progressBars` is above 0. If neither holds, the uploading chip has a shape this code does not see: add a test with the chip markup from the first `added` entry, extend `scanAttachments` to count it, and record the ruling. Do not go on to Task 5 with an upload that reads as finished.

- [ ] **Step 6: Format, check and commit**

```bash
npm run format
npm run check
git add src/gmail/compose-fields.ts src/gmail/compose-fields.test.ts
git commit -m "Read the draft's hidden fields and attachment chips

Gmail keeps the draft ID, the replied message, the collapsed quote and
the attachment list in the compose form, not in the body. A chip
without a download link counts as still uploading, so a message is
never sent with a file missing. Text typed into a recipient field that
has not become an address yet is reported, because Gmail would have
added it while sending and ehlo stops Gmail's send."
```

---

### Task 3: Inline images

**Files:**
- Create: `src/gmail/inline-images.ts`
- Test: `src/gmail/inline-images.test.ts`

**Interfaces:**
- Consumes: `bytesToBase64` from `src/message/base64.ts`; `DraftReadError`; `InlineImage` from `src/types.ts`; `FetchedBytes` from Task 1.
- Produces:
  - `interface ImageReader { inline(html: string): Promise<string>; images(): InlineImage[] }`
  - `createImageReader(baseUrl: string, fetchBytes: (url: string) => Promise<FetchedBytes>): ImageReader`

One reader serves one draft read. `inline` is called for the body and then for the quote, so numbering and the one-download-per-picture rule span both. `inline` returns HTML whose pictures already point at `cid:` addresses. `InlineImage.blobUrl` carries the address the picture was downloaded from; `buildMessage` in `src/message/build-message.ts` still replaces it with `cid:` where it finds it, which is now a no-op, and still refuses a message that contains `src="blob:`.

- [ ] **Step 1: Write the failing test**

`src/gmail/inline-images.test.ts`:

```ts
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { DraftReadError } from '../send/compose-handle';
import { createImageReader } from './inline-images';
import type { FetchedBytes } from './page-fetch';

const BASE = 'https://mail.google.com/mail/u/0/';
const PNG: FetchedBytes = { bytes: new TextEncoder().encode('ehlo'), contentType: 'image/png' };
const BLOB = 'blob:https://mail.google.com/1f0e';

function setup(answer: (url: string) => Promise<FetchedBytes> = async () => PNG) {
  const fetchBytes = vi.fn(answer);
  return { fetchBytes, reader: createImageReader(BASE, fetchBytes) };
}

describe('image reader', () => {
  it('turns a pasted picture into an inline attachment', async () => {
    const { reader } = setup();
    const html = await reader.inline(
      `<div>Hi<img src="${BLOB}" data-surl="cid:ii_abc" alt="photo.png"></div>`,
    );
    expect(html).toBe('<div>Hi<img src="cid:ii_abc" alt="photo.png"></div>');
    expect(reader.images()).toEqual([
      {
        contentId: 'ii_abc',
        blobUrl: BLOB,
        filename: 'photo.png',
        contentType: 'image/png',
        base64: 'ZWhsbw==',
      },
    ]);
  });

  it('downloads a picture hosted by Gmail and gives it a content ID', async () => {
    const { reader, fetchBytes } = setup();
    const html = await reader.inline('<img src="?ui=2&amp;view=fimg&amp;attid=0.1">');
    expect(fetchBytes).toHaveBeenCalledWith(
      'https://mail.google.com/mail/u/0/?ui=2&view=fimg&attid=0.1',
    );
    expect(html).toBe('<img src="cid:ehlo-inline-1">');
    expect(reader.images()[0]).toMatchObject({
      contentId: 'ehlo-inline-1',
      filename: 'image-1.png',
    });
  });

  it('leaves pictures hosted elsewhere alone', async () => {
    const { reader, fetchBytes } = setup();
    const html = '<p>a &amp; b<img src="https://example.org/logo.png"></p>';
    expect(await reader.inline(html)).toBe(html);
    expect(fetchBytes).not.toHaveBeenCalled();
    expect(reader.images()).toEqual([]);
  });

  it('returns HTML without pictures untouched', async () => {
    const { reader } = setup();
    const html = '<DIV>odd   spacing</DIV>';
    expect(await reader.inline(html)).toBe(html);
  });

  it('downloads a repeated picture once and attaches it once', async () => {
    const { reader, fetchBytes } = setup();
    const html = await reader.inline(`<img src="${BLOB}"><img src="${BLOB}">`);
    expect(html).toBe('<img src="cid:ehlo-inline-1"><img src="cid:ehlo-inline-1">');
    expect(fetchBytes).toHaveBeenCalledTimes(1);
    expect(reader.images()).toHaveLength(1);
  });

  it('keeps numbering across the body and the quote', async () => {
    const { reader } = setup();
    await reader.inline(`<img src="${BLOB}">`);
    expect(await reader.inline('<img src="blob:https://mail.google.com/2222">')).toBe(
      '<img src="cid:ehlo-inline-2">',
    );
    expect(reader.images().map((image) => image.contentId)).toEqual([
      'ehlo-inline-1',
      'ehlo-inline-2',
    ]);
  });

  it('does not trust a content ID that could break out of an address', async () => {
    const { reader } = setup();
    await reader.inline(`<img src="${BLOB}" data-surl="cid:a b&quot;>">`);
    expect(reader.images()[0]?.contentId).toBe('ehlo-inline-1');
  });

  it('names a picture whose description is not a file name', async () => {
    const { reader } = setup();
    await reader.inline(`<img src="${BLOB}" alt="A photo of the harbour">`);
    expect(reader.images()[0]?.filename).toBe('image-1.png');
  });

  it('fails the read when a picture cannot be downloaded', async () => {
    const { reader } = setup(async () => {
      throw new Error('offline');
    });
    const failure = await reader.inline(`<img src="${BLOB}">`).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DraftReadError);
    expect((failure as DraftReadError).part).toBe('an inline image');
  });

  it('fails the read when Gmail answers with something that is not an image', async () => {
    const { reader } = setup(async () => ({ bytes: new Uint8Array(), contentType: 'text/html' }));
    await expect(reader.inline('<img src="?view=fimg">')).rejects.toBeInstanceOf(DraftReadError);
  });

  it('gives the same result every time for the same HTML', async () => {
    const html = `<img src="${BLOB}" alt="photo.png"><img src="?view=fimg&amp;attid=0.2">`;
    const first = setup().reader;
    const second = setup().reader;
    expect(await first.inline(html)).toBe(await second.inline(html));
    expect(first.images()).toEqual(second.images());
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/gmail/inline-images.test.ts`
Expected: FAIL, `./inline-images` cannot be resolved.

- [ ] **Step 3: Implement `src/gmail/inline-images.ts`**

```ts
import { bytesToBase64 } from '../message/base64';
import { DraftReadError } from '../send/compose-handle';
import type { InlineImage } from '../types';
import type { FetchedBytes } from './page-fetch';

const GMAIL_ORIGIN = 'https://mail.google.com';
const SAFE_CONTENT_ID = /^[\w.@-]+$/;
const FILE_NAME = /^[^\\/\r\n"]{1,100}\.[a-z0-9]{2,5}$/i;

export interface ImageReader {
  inline(html: string): Promise<string>;
  images(): InlineImage[];
}

function resolve(source: string | null, baseUrl: string): URL | null {
  if (source === null || source === '') return null;
  try {
    return new URL(source, baseUrl);
  } catch {
    return null;
  }
}

function needsInlining(url: URL): boolean {
  return url.protocol === 'blob:' || url.origin === GMAIL_ORIGIN;
}

function contentIdFor(declared: string | null, number: number): string {
  const candidate = declared?.startsWith('cid:') ? declared.slice(4) : '';
  return SAFE_CONTENT_ID.test(candidate) ? candidate : `ehlo-inline-${number}`;
}

function filenameFor(description: string | null, number: number, contentType: string): string {
  const candidate = description?.trim() ?? '';
  if (FILE_NAME.test(candidate)) return candidate;
  const subtype = contentType.split('/')[1]?.split('+')[0] ?? 'bin';
  return `image-${number}.${subtype}`;
}

export function createImageReader(
  baseUrl: string,
  fetchBytes: (url: string) => Promise<FetchedBytes>,
): ImageReader {
  const byUrl = new Map<string, InlineImage>();

  async function read(url: string, img: Element): Promise<InlineImage> {
    const known = byUrl.get(url);
    if (known) return known;

    let fetched: FetchedBytes;
    try {
      fetched = await fetchBytes(url);
    } catch {
      throw new DraftReadError('an inline image');
    }
    if (!fetched.contentType.startsWith('image/')) throw new DraftReadError('an inline image');

    const number = byUrl.size + 1;
    const image: InlineImage = {
      contentId: contentIdFor(img.getAttribute('data-surl'), number),
      blobUrl: url,
      filename: filenameFor(img.getAttribute('alt'), number, fetched.contentType),
      contentType: fetched.contentType,
      base64: bytesToBase64(fetched.bytes),
    };
    byUrl.set(url, image);
    return image;
  }

  return {
    async inline(html) {
      if (!/<img/i.test(html)) return html;
      const parsed = new DOMParser().parseFromString(html, 'text/html');
      let changed = false;
      for (const img of parsed.body.querySelectorAll('img')) {
        const url = resolve(img.getAttribute('src'), baseUrl);
        if (url === null || !needsInlining(url)) continue;
        const image = await read(url.href, img);
        img.setAttribute('src', `cid:${image.contentId}`);
        img.removeAttribute('data-surl');
        changed = true;
      }
      return changed ? parsed.body.innerHTML : html;
    },
    images: () => [...byUrl.values()],
  };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/gmail/inline-images.test.ts`
Expected: PASS, 11 tests.

- [ ] **Step 5: Check the assumption against spike 0.0.8 (open fact 2)**

In the two reply reports, `bodyImageTags` and `quotedImages.tags` show the real `img` markup, and `inlineImages` and `quotedImages.probes` show whether the content script could download each picture. Three outcomes:

- The sources are `blob:` or `mail.google.com` addresses and `fromPage.status` is 200 with an image content type: nothing to change.
- A source is `cid:…` with no downloadable address: such a picture cannot be attached. Add a test that a `cid:` source left in the HTML without a matching attachment fails the read with `DraftReadError('an inline image in the quoted text')`, implement it, and record the ruling.
- `fromPage` fails but `fromBackground` succeeds: the download has to move to the service worker. Stop and report, because that changes `SendPayload`.

- [ ] **Step 6: Format, check and commit**

```bash
npm run format
npm run check
git add src/gmail/inline-images.ts src/gmail/inline-images.test.ts
git commit -m "Send pasted and quoted pictures as inline attachments

A picture in the compose window is either a blob in the page or a
Gmail address that only the signed-in user can load. Both are
downloaded in the content script and re-pointed at a content ID, so
the outgoing HTML never holds an address the recipient cannot load or
one that discloses the account key. A picture that cannot be
downloaded, or an address that does not answer with an image, fails
the read."
```

---

### Task 4: What ehlo draws in the compose window

**Files:**
- Create: `src/gmail/from-control.ts`, `src/gmail/compose-ui.ts`, `src/gmail/content.css`
- Test: `src/gmail/from-control.test.ts`, `src/gmail/compose-ui.test.ts`

**Interfaces:**
- Consumes: `FromOption`, `OverlayState`, `ErrorAction` from `src/send/compose-handle.ts`.
- Produces:
  - `interface FromControl { element: HTMLElement; update(options: FromOption[], selected: string, onChange: (address: string) => void): void }`
  - `createFromControl(doc: Document, gmailAccount: string): FromControl`
  - `interface Overlay { show(state: OverlayState): void; hide(): void }`
  - `createOverlay(host: HTMLElement): Overlay`
  - `fillNotice(element: HTMLElement, message: string, actions: ErrorAction[]): void`
  - CSS classes `ehlo-from`, `ehlo-from-select`, `ehlo-from-hint`, `ehlo-overlay-host`, `ehlo-overlay`, `ehlo-overlay-text`, `ehlo-notice`, `ehlo-notice-text`, `ehlo-button`, `ehlo-banner`

- [ ] **Step 1: Write the failing tests**

`src/gmail/from-control.test.ts`:

```ts
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createFromControl } from './from-control';

const GMAIL = 'me@gmail.com';
const OPTIONS = [
  { address: GMAIL, label: GMAIL },
  { address: 'me@example.com', label: 'Me Example <me@example.com>' },
];

function selectOf(element: HTMLElement): HTMLSelectElement {
  return element.querySelector('select') as HTMLSelectElement;
}

function choose(element: HTMLElement, address: string): void {
  const select = selectOf(element);
  select.value = address;
  select.dispatchEvent(new Event('change'));
}

describe('From control', () => {
  it('lists every address and selects the given one', () => {
    const control = createFromControl(document, GMAIL);
    control.update(OPTIONS, 'me@example.com', () => undefined);
    const select = selectOf(control.element);
    expect([...select.options].map((option) => option.textContent)).toEqual([
      GMAIL,
      'Me Example <me@example.com>',
    ]);
    expect(select.value).toBe('me@example.com');
  });

  it('reports a change', () => {
    const control = createFromControl(document, GMAIL);
    const onChange = vi.fn();
    control.update(OPTIONS, GMAIL, onChange);
    choose(control.element, 'me@example.com');
    expect(onChange).toHaveBeenCalledWith('me@example.com');
  });

  it('says who sends the message when a custom address is selected', () => {
    const control = createFromControl(document, GMAIL);
    control.update(OPTIONS, 'me@example.com', () => undefined);
    const hint = control.element.querySelector('.ehlo-from-hint') as HTMLElement;
    expect(hint.textContent).toBe('sent by ehlo through Resend');
    choose(control.element, GMAIL);
    expect(hint.textContent).toBe('');
  });

  it('keeps the same element and reports to the newest listener after an update', () => {
    const control = createFromControl(document, GMAIL);
    const first = vi.fn();
    const second = vi.fn();
    control.update(OPTIONS, GMAIL, first);
    const select = selectOf(control.element);
    control.update(OPTIONS, 'me@example.com', second);
    expect(selectOf(control.element)).toBe(select);
    expect(select.options).toHaveLength(2);
    choose(control.element, GMAIL);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(GMAIL);
  });

  it('shows a label containing markup as text', () => {
    const control = createFromControl(document, GMAIL);
    control.update([{ address: 'x@example.com', label: '<b>x</b>' }], 'x@example.com', () => undefined);
    expect(control.element.querySelector('b')).toBeNull();
  });
});
```

`src/gmail/compose-ui.test.ts`:

```ts
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOverlay, fillNotice } from './compose-ui';

function host(position = 'static'): HTMLElement {
  const element = document.createElement('div');
  element.style.position = position;
  element.innerHTML = '<div class="body" tabindex="0"></div>';
  document.body.append(element);
  return element;
}

function keydownOn(target: Element): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('overlay', () => {
  it('covers the compose window with the text and a Cancel button', () => {
    const compose = host();
    const onCancel = vi.fn();
    createOverlay(compose).show({ text: 'Sending as me@example.com in 5s', onCancel });
    const overlay = compose.querySelector('.ehlo-overlay') as HTMLElement;
    expect(overlay.querySelector('.ehlo-overlay-text')?.textContent).toBe(
      'Sending as me@example.com in 5s',
    );
    (overlay.querySelector('button') as HTMLButtonElement).click();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('updates in place on each tick and keeps focus on Cancel', () => {
    const compose = host();
    const overlay = createOverlay(compose);
    overlay.show({ text: 'in 5s', onCancel: () => undefined });
    const button = compose.querySelector('button') as HTMLButtonElement;
    expect(document.activeElement).toBe(button);
    overlay.show({ text: 'in 4s', onCancel: () => undefined });
    expect(compose.querySelectorAll('.ehlo-overlay')).toHaveLength(1);
    expect(compose.querySelector('.ehlo-overlay-text')?.textContent).toBe('in 4s');
    expect(document.activeElement).toBe(button);
  });

  it('calls the newest cancel handler', () => {
    const compose = host();
    const overlay = createOverlay(compose);
    const first = vi.fn();
    const second = vi.fn();
    overlay.show({ text: 'a', onCancel: first });
    overlay.show({ text: 'b', onCancel: second });
    (compose.querySelector('button') as HTMLButtonElement).click();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('hides the Cancel button once the send cannot be cancelled', () => {
    const compose = host();
    createOverlay(compose).show({ text: 'Sending…', onCancel: null });
    expect((compose.querySelector('button') as HTMLButtonElement).hidden).toBe(true);
  });

  it('stops typing from reaching the draft while it is shown, and allows it again after', () => {
    const compose = host();
    const body = compose.querySelector('.body') as HTMLElement;
    const overlay = createOverlay(compose);
    overlay.show({ text: 'a', onCancel: () => undefined });
    expect(keydownOn(body).defaultPrevented).toBe(true);
    overlay.hide();
    expect(keydownOn(body).defaultPrevented).toBe(false);
  });

  it('lets keys reach its own Cancel button', () => {
    const compose = host();
    createOverlay(compose).show({ text: 'a', onCancel: () => undefined });
    const button = compose.querySelector('button') as HTMLButtonElement;
    expect(keydownOn(button).defaultPrevented).toBe(false);
  });

  it('makes an unpositioned compose element its positioning parent only while shown', () => {
    const compose = host('static');
    const overlay = createOverlay(compose);
    overlay.show({ text: 'a', onCancel: null });
    expect(compose.classList.contains('ehlo-overlay-host')).toBe(true);
    overlay.hide();
    expect(compose.classList.contains('ehlo-overlay-host')).toBe(false);
    expect(compose.querySelector('.ehlo-overlay')).toBeNull();
  });

  it('leaves an already positioned compose element alone', () => {
    const compose = host('absolute');
    createOverlay(compose).show({ text: 'a', onCancel: null });
    expect(compose.classList.contains('ehlo-overlay-host')).toBe(false);
  });
});

describe('fillNotice', () => {
  it('shows the message and a button per action', () => {
    const element = document.createElement('div');
    const retry = vi.fn();
    fillNotice(element, 'Could not reach Resend.', [{ label: 'Retry', run: retry }]);
    expect(element.querySelector('.ehlo-notice-text')?.textContent).toBe('Could not reach Resend.');
    const button = element.querySelector('button') as HTMLButtonElement;
    expect(button.textContent).toBe('Retry');
    button.click();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('announces itself to screen readers', () => {
    const element = document.createElement('div');
    fillNotice(element, 'Problem', []);
    expect(element.getAttribute('role')).toBe('alert');
  });

  it('shows markup in the message as text', () => {
    const element = document.createElement('div');
    fillNotice(element, 'Resend rejected the message: <img src=x onerror=alert(1)>', []);
    expect(element.querySelector('img')).toBeNull();
    expect(element.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('replaces what it showed before', () => {
    const element = document.createElement('div');
    fillNotice(element, 'First', [{ label: 'Retry', run: () => undefined }]);
    fillNotice(element, 'Second', []);
    expect(element.textContent).toBe('Second');
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/gmail/from-control.test.ts src/gmail/compose-ui.test.ts`
Expected: FAIL, `./from-control` and `./compose-ui` cannot be resolved.

- [ ] **Step 3: Implement**

`src/gmail/from-control.ts`:

```ts
import type { FromOption } from '../send/compose-handle';

export interface FromControl {
  element: HTMLElement;
  update(options: FromOption[], selected: string, onChange: (address: string) => void): void;
}

export function createFromControl(doc: Document, gmailAccount: string): FromControl {
  const element = doc.createElement('div');
  element.className = 'ehlo-from';

  const select = doc.createElement('select');
  select.className = 'ehlo-from-select';
  select.setAttribute('aria-label', 'Send from');

  const hint = doc.createElement('span');
  hint.className = 'ehlo-from-hint';
  element.append(select, hint);

  let notify: (address: string) => void = () => undefined;

  function showHint(): void {
    hint.textContent = select.value === gmailAccount ? '' : 'sent by ehlo through Resend';
  }

  select.addEventListener('change', () => {
    showHint();
    notify(select.value);
  });

  return {
    element,
    update(options, selected, onChange) {
      notify = onChange;
      select.replaceChildren(
        ...options.map((option) => {
          const item = doc.createElement('option');
          item.value = option.address;
          item.textContent = option.label;
          return item;
        }),
      );
      select.value = selected;
      showHint();
    },
  };
}
```

`src/gmail/compose-ui.ts`:

```ts
import type { ErrorAction, OverlayState } from '../send/compose-handle';

const KEPT_FROM_THE_DRAFT = ['keydown', 'keypress', 'beforeinput', 'paste', 'drop'] as const;

export interface Overlay {
  show(state: OverlayState): void;
  hide(): void;
}

function button(doc: Document, label: string): HTMLButtonElement {
  const element = doc.createElement('button');
  element.type = 'button';
  element.className = 'ehlo-button';
  element.textContent = label;
  return element;
}

export function createOverlay(host: HTMLElement): Overlay {
  const doc = host.ownerDocument;
  const element = doc.createElement('div');
  element.className = 'ehlo-overlay';
  element.setAttribute('role', 'status');
  element.tabIndex = -1;

  const text = doc.createElement('div');
  text.className = 'ehlo-overlay-text';
  const cancel = button(doc, 'Cancel');
  element.append(text, cancel);

  let onCancel: (() => void) | null = null;
  cancel.addEventListener('click', () => onCancel?.());

  function keepFromDraft(event: Event): void {
    if (event.target instanceof Node && element.contains(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  return {
    show(state) {
      text.textContent = state.text;
      onCancel = state.onCancel;
      cancel.hidden = state.onCancel === null;
      if (element.isConnected) return;

      if (getComputedStyle(host).position === 'static') host.classList.add('ehlo-overlay-host');
      host.append(element);
      for (const type of KEPT_FROM_THE_DRAFT) host.addEventListener(type, keepFromDraft, true);
      (state.onCancel === null ? element : cancel).focus();
    },
    hide() {
      if (!element.isConnected) return;
      element.remove();
      host.classList.remove('ehlo-overlay-host');
      for (const type of KEPT_FROM_THE_DRAFT) host.removeEventListener(type, keepFromDraft, true);
    },
  };
}

export function fillNotice(element: HTMLElement, message: string, actions: ErrorAction[]): void {
  const doc = element.ownerDocument;
  element.classList.add('ehlo-notice');
  element.setAttribute('role', 'alert');

  const text = doc.createElement('span');
  text.className = 'ehlo-notice-text';
  text.textContent = message;

  const buttons = actions.map((action) => {
    const actionButton = button(doc, action.label);
    actionButton.addEventListener('click', () => action.run());
    return actionButton;
  });
  element.replaceChildren(text, ...buttons);
}
```

`src/gmail/content.css`:

```css
.ehlo-from {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 28px;
}

.ehlo-from-select {
  max-width: 100%;
  padding: 2px 4px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font: inherit;
}

.ehlo-from-select:hover,
.ehlo-from-select:focus {
  border-color: #dadce0;
}

.ehlo-from-hint {
  color: #5f6368;
  font-size: 12px;
  white-space: nowrap;
}

.ehlo-overlay-host {
  position: relative;
}

.ehlo-overlay {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 16px;
  background: rgb(255 255 255 / 92%);
  color: #202124;
  font:
    14px/1.4 Roboto,
    Arial,
    sans-serif;
  text-align: center;
}

.ehlo-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: #fce8e6;
  color: #b3261e;
  font:
    13px/1.4 Roboto,
    Arial,
    sans-serif;
}

.ehlo-button {
  padding: 4px 12px;
  border: 1px solid #dadce0;
  border-radius: 4px;
  background: #fff;
  color: #1a73e8;
  font: inherit;
  cursor: pointer;
}

.ehlo-banner {
  position: fixed;
  bottom: 16px;
  left: 50%;
  z-index: 2147483000;
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: 560px;
  padding: 10px 16px;
  border-radius: 8px;
  background: #b3261e;
  box-shadow: 0 2px 8px rgb(0 0 0 / 30%);
  color: #fff;
  font:
    13px/1.4 Roboto,
    Arial,
    sans-serif;
  transform: translateX(-50%);
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/gmail/from-control.test.ts src/gmail/compose-ui.test.ts`
Expected: PASS, 17 tests in 2 files.

- [ ] **Step 5: Format, check and commit**

```bash
npm run format
npm run check
git add src/gmail/from-control.ts src/gmail/from-control.test.ts src/gmail/compose-ui.ts src/gmail/compose-ui.test.ts src/gmail/content.css
git commit -m "Add the From row, the send overlay and the error notice

The overlay updates in place on each countdown tick so Cancel keeps
focus, and keeps typing out of the draft while it is shown, because
the message being sent is the one read before the countdown started.
Everything is written with textContent, so error text from Resend
that contains markup shows as text."
```

---

### Task 5: The compose handle

**Files:**
- Create: `src/gmail/compose-handle.ts`
- Test: `src/gmail/compose-handle.test.ts`

**Interfaces:**
- Consumes: `ComposeHandle`, `DraftReadError`, `SendRequest` from `src/send/compose-handle.ts`; everything Tasks 1 to 4 produce.
- Produces:

```ts
export interface ComposeViewLike {
  getElement(): HTMLElement;
  getBodyElement(): HTMLElement;
  isReply(): boolean;
  getSubject(): string;
  getToRecipients(): GmailContact[];
  getCcRecipients(): GmailContact[];
  getBccRecipients(): GmailContact[];
  addRecipientRow(options: { labelText: string; el: HTMLElement }): { destroy(): void };
  addComposeNotice(): { el: HTMLElement; destroy(): void };
  send(): void;
  discard(): void;
  onPresending(handler: (event: { cancel(): void }) => void): void;
  onScheduleMenuOpening(handler: (event: { cancel(): void }) => void): void;
  onDestroy(handler: () => void): void;
}

export interface ComposeHandleDeps {
  view: ComposeViewLike;
  gmailAccount: string;
  baseUrl: string;
  loadOriginal(messageId: string): Promise<OriginalMessage>;
  fetchBytes(url: string): Promise<FetchedBytes>;
  setBusy(busy: boolean): void;
}

export function createComposeHandle(deps: ComposeHandleDeps): ComposeHandle;
```

Facts this task relies on, from reading InboxSDK 2.2.37:

- `ComposeView.send()` clicks Gmail's Send button on the next tick, which raises `presending` again. `sendWithGmail` therefore lets one `presending` pass.
- `ComposeView.discard()` clicks Gmail's discard button. The spike saw the draft deleted and the window closed.
- `addComposeNotice()` returns `{ el, destroy }`. If InboxSDK cannot find Gmail's notice area it logs and leaves `el` out of the page, so the handle checks `el.isConnected`.

- [ ] **Step 1: Write the failing test**

`src/gmail/compose-handle.test.ts`:

```ts
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DraftReadError } from '../send/compose-handle';
import type { SendRequest } from '../send/compose-handle';
import { createComposeHandle } from './compose-handle';
import type { ComposeViewLike } from './compose-handle';
import type { OriginalMessage } from './original-message';
import type { FetchedBytes } from './page-fetch';

const GMAIL = 'me@gmail.com';
const BASE = 'https://mail.google.com/mail/u/0/';
const BLOB = 'blob:https://mail.google.com/1f0e';
const PNG: FetchedBytes = { bytes: new TextEncoder().encode('ehlo'), contentType: 'image/png' };
const QUOTE = '<div class="gmail_quote"><blockquote>Earlier</blockquote></div>';
const ORIGINAL: OriginalMessage = {
  recipients: ['me@example.com'],
  reply: { messageId: '<orig@x>', inReplyTo: null, references: null },
};
const UPLOADED_CHIP =
  '<div><input name="attach" type="hidden" value="a"><a href="https://mail.google.com/mail/u/0/?view=att&amp;attid=0.1"><div>a.pdf</div></a></div>';
const UPLOADING_CHIP = '<div><input name="attach" type="hidden" value="b"><div>b.zip</div></div>';
const OPTIONS = [
  { address: GMAIL, label: GMAIL },
  { address: 'me@example.com', label: 'Me Example <me@example.com>' },
];

interface Parts {
  reply?: boolean;
  rm?: string;
  uet?: string;
  body?: string;
  chips?: string;
  typing?: string;
  noticeAttaches?: boolean;
}

type CancellableHandler = (event: { cancel(): void }) => void;

function build(parts: Parts = {}) {
  const root = document.createElement('div');
  root.innerHTML =
    '<form><input role="combobox"><input type="hidden" name="draft" value="#msg-a:r123">' +
    '<input type="hidden" name="rm"><input type="hidden" name="uet"></form>' +
    '<div class="body"></div><div class="chips"></div>';
  document.body.append(root);

  const input = (selector: string) => root.querySelector(selector) as HTMLInputElement;
  const body = root.querySelector('.body') as HTMLElement;
  input('[role="combobox"]').value = parts.typing ?? '';
  input('[name="rm"]').value = parts.rm ?? '';
  input('[name="uet"]').value = parts.uet ?? '';
  body.innerHTML = parts.body ?? '<div>Hi Bob</div>';
  (root.querySelector('.chips') as HTMLElement).innerHTML = parts.chips ?? '';

  const presending: CancellableHandler[] = [];
  const scheduling: CancellableHandler[] = [];
  const destroying: (() => void)[] = [];
  const raise = (handlers: CancellableHandler[]) => {
    const event = { cancel: vi.fn() };
    handlers.forEach((handler) => handler(event));
    return event;
  };

  const addRecipientRow = vi.fn((options: { labelText: string; el: HTMLElement }) => {
    root.prepend(options.el);
    return { destroy: () => options.el.remove() };
  });
  const send = vi.fn();
  const discard = vi.fn();
  const view: ComposeViewLike = {
    getElement: () => root,
    getBodyElement: () => body,
    isReply: () => parts.reply ?? false,
    getSubject: () => 'Hello',
    getToRecipients: () => [{ emailAddress: 'bob@example.org', name: 'Bob' }],
    getCcRecipients: () => [{ emailAddress: 'cy@example.org' }],
    getBccRecipients: () => [],
    addRecipientRow,
    addComposeNotice: () => {
      const el = document.createElement('div');
      if (parts.noticeAttaches ?? true) root.append(el);
      return { el, destroy: () => el.remove() };
    },
    send,
    discard,
    onPresending: (handler) => {
      presending.push(handler);
    },
    onScheduleMenuOpening: (handler) => {
      scheduling.push(handler);
    },
    onDestroy: (handler) => {
      destroying.push(handler);
    },
  };

  const loadOriginal = vi.fn<(messageId: string) => Promise<OriginalMessage>>(async () => ORIGINAL);
  const fetchBytes = vi.fn<(url: string) => Promise<FetchedBytes>>(async () => PNG);
  const setBusy = vi.fn<(busy: boolean) => void>();
  const handle = createComposeHandle({
    view,
    gmailAccount: GMAIL,
    baseUrl: BASE,
    loadOriginal,
    fetchBytes,
    setBusy,
  });

  return {
    root,
    body,
    view,
    handle,
    loadOriginal,
    fetchBytes,
    setBusy,
    addRecipientRow,
    send,
    discard,
    setField: (name: string, value: string) => {
      input(`[name="${name}"]`).value = value;
    },
    pressSend: () => raise(presending),
    openScheduleMenu: () => raise(scheduling),
    close: () => destroying.forEach((handler) => handler()),
  };
}

async function failureOf(work: Promise<unknown>): Promise<DraftReadError> {
  const failure = await work.then(
    () => new Error('expected a failure'),
    (error: unknown) => error,
  );
  expect(failure).toBeInstanceOf(DraftReadError);
  return failure as DraftReadError;
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('reading a draft', () => {
  it('reads a new message', async () => {
    expect(await build().handle.readDraft()).toEqual({
      draftId: 'msg-a:r123',
      to: [{ name: 'Bob', address: 'bob@example.org' }],
      cc: [{ name: '', address: 'cy@example.org' }],
      bcc: [],
      subject: 'Hello',
      bodyHtml: '<div>Hi Bob</div>',
      quotedHtml: '',
      inlineImages: [],
      attachments: [],
      pendingUploads: 0,
    });
  });

  it('carries the collapsed quote', async () => {
    expect((await build({ uet: QUOTE }).handle.readDraft()).quotedHtml).toBe(QUOTE);
  });

  it('does not carry the quote twice once it is expanded into the body', async () => {
    const draft = await build({ uet: QUOTE, body: `<div>Hi</div>${QUOTE}` }).handle.readDraft();
    expect(draft.bodyHtml).toBe(`<div>Hi</div>${QUOTE}`);
    expect(draft.quotedHtml).toBe('');
  });

  it('attaches a pasted picture without changing what is on screen', async () => {
    const { handle, body } = build({
      body: `<div><img src="${BLOB}" data-surl="cid:ii_abc" alt="photo.png"></div>`,
    });
    const draft = await handle.readDraft();
    expect(draft.bodyHtml).toBe('<div><img src="cid:ii_abc" alt="photo.png"></div>');
    expect(draft.inlineImages.map((image) => image.contentId)).toEqual(['ii_abc']);
    expect(body.querySelector('img')?.getAttribute('src')).toBe(BLOB);
  });

  it('attaches a picture inside the collapsed quote', async () => {
    const { handle } = build({
      uet: '<div class="gmail_quote"><img src="?view=fimg&amp;attid=0.1"></div>',
    });
    const draft = await handle.readDraft();
    expect(draft.quotedHtml).toBe('<div class="gmail_quote"><img src="cid:ehlo-inline-1"></div>');
    expect(draft.inlineImages).toHaveLength(1);
  });

  it('lists finished attachments and counts uploads in progress', async () => {
    const draft = await build({ chips: UPLOADED_CHIP + UPLOADING_CHIP }).handle.readDraft();
    expect(draft.attachments).toEqual([
      { filename: 'a.pdf', url: 'https://mail.google.com/mail/u/0/?view=att&attid=0.1' },
    ]);
    expect(draft.pendingUploads).toBe(1);
  });

  it('returns identical data when the same draft is read twice', async () => {
    const { handle } = build({ uet: QUOTE, body: `<div><img src="${BLOB}"></div>` });
    expect(await handle.readDraft()).toEqual(await handle.readDraft());
  });

  it('refuses while an address is still being typed', async () => {
    const failure = await failureOf(build({ typing: 'bob@exam' }).handle.readDraft());
    expect(failure.part).toBe('the recipients, because "bob@exam" is still being typed');
  });

  it("names the body when Gmail's body element cannot be found", async () => {
    const built = build();
    built.view.getBodyElement = () => {
      throw new Error('Could not find body element');
    };
    expect((await failureOf(built.handle.readDraft())).part).toBe('the message body');
  });

  it('fails the read when a picture cannot be downloaded', async () => {
    const built = build({ body: `<img src="${BLOB}">` });
    built.fetchBytes.mockRejectedValue(new Error('offline'));
    expect((await failureOf(built.handle.readDraft())).part).toBe('an inline image');
  });
});

describe('the original message', () => {
  it('is not a reply and has no original recipients for a new message', async () => {
    const { handle, loadOriginal } = build();
    expect(handle.isReply()).toBe(false);
    expect(await handle.originalRecipients()).toEqual([]);
    expect(loadOriginal).not.toHaveBeenCalled();
  });

  it('treats a reply or forward as a reply and reads who the original was sent to', async () => {
    const { handle, loadOriginal } = build({ reply: true, rm: '#msg-f:1' });
    expect(handle.isReply()).toBe(true);
    expect(await handle.originalRecipients()).toEqual(['me@example.com']);
    expect(loadOriginal).toHaveBeenCalledWith('msg-f:1');
  });

  it('is a reply as soon as the form names a message, whatever InboxSDK says', () => {
    expect(build({ reply: false, rm: '#msg-f:1' }).handle.isReply()).toBe(true);
  });

  it('waits for Gmail to name the message being replied to', async () => {
    vi.useFakeTimers();
    const { handle, setField } = build({ reply: true });
    const pending = handle.originalRecipients();
    await vi.advanceTimersByTimeAsync(450);
    setField('rm', '#msg-f:1');
    await vi.advanceTimersByTimeAsync(200);
    expect(await pending).toEqual(['me@example.com']);
  });

  it('fails when a reply never names its message', async () => {
    vi.useFakeTimers();
    const failure = failureOf(build({ reply: true }).handle.originalRecipients());
    await vi.advanceTimersByTimeAsync(2000);
    expect((await failure).part).toBe('the original message');
  });

  it('returns the threading headers', async () => {
    expect(await build({ rm: '#msg-f:1' }).handle.replyContext()).toEqual(ORIGINAL.reply);
  });

  it('fails when the original has no Message-ID', async () => {
    const built = build({ rm: '#msg-f:1' });
    built.loadOriginal.mockResolvedValue({ recipients: [], reply: null });
    expect((await failureOf(built.handle.replyContext())).part).toBe(
      'the original message headers',
    );
  });

  it('fails when the compose window names no message', async () => {
    expect((await failureOf(build().handle.replyContext())).part).toBe(
      'the original message headers',
    );
  });
});

describe('send requests', () => {
  function listening(parts: Parts = {}) {
    const built = build(parts);
    const requests: SendRequest[] = [];
    built.handle.onSendRequested((request) => requests.push(request));
    return { ...built, requests };
  }

  it('raises a send request whose cancel stops Gmail', () => {
    const { requests, pressSend } = listening();
    const event = pressSend();
    expect(requests.map((request) => request.kind)).toEqual(['send']);
    expect(event.cancel).not.toHaveBeenCalled();
    requests[0]?.cancel();
    expect(event.cancel).toHaveBeenCalledTimes(1);
  });

  it('raises a schedule request when the schedule menu is opening', () => {
    const { requests, openScheduleMenu } = listening();
    const event = openScheduleMenu();
    expect(requests.map((request) => request.kind)).toEqual(['schedule']);
    requests[0]?.cancel();
    expect(event.cancel).toHaveBeenCalledTimes(1);
  });

  it('lets exactly one Gmail send through after sendWithGmail', () => {
    vi.useFakeTimers();
    const { handle, requests, pressSend, send } = listening();
    handle.sendWithGmail();
    expect(send).toHaveBeenCalledTimes(1);
    pressSend();
    expect(requests).toHaveLength(0);
    pressSend();
    expect(requests).toHaveLength(1);
  });

  it("drops the permission if Gmail's Send button was never pressed", () => {
    vi.useFakeTimers();
    const { handle, requests, pressSend } = listening();
    handle.sendWithGmail();
    vi.advanceTimersByTime(1000);
    pressSend();
    expect(requests).toHaveLength(1);
  });
});

describe('what it shows', () => {
  it('adds one From row and updates it in place', () => {
    const { handle, root, addRecipientRow } = build();
    handle.showFromControl(OPTIONS, GMAIL, () => undefined);
    handle.showFromControl(OPTIONS, 'me@example.com', () => undefined);
    expect(addRecipientRow).toHaveBeenCalledTimes(1);
    expect(addRecipientRow.mock.calls[0]?.[0].labelText).toBe('From');
    expect(root.querySelectorAll('select')).toHaveLength(1);
    expect((root.querySelector('select') as HTMLSelectElement).value).toBe('me@example.com');
  });

  it('shows an error with its actions, then clears it', () => {
    const { handle, root } = build();
    const retry = vi.fn();
    handle.showError('Could not reach Resend.', [{ label: 'Retry', run: retry }]);
    expect(root.querySelector('.ehlo-notice-text')?.textContent).toBe('Could not reach Resend.');
    (root.querySelector('.ehlo-notice button') as HTMLButtonElement).click();
    expect(retry).toHaveBeenCalledTimes(1);
    handle.clearError();
    expect(root.querySelector('.ehlo-notice')).toBeNull();
  });

  it('replaces an earlier error', () => {
    const { handle, root } = build();
    handle.showError('First', []);
    handle.showError('Second', []);
    expect(root.querySelectorAll('.ehlo-notice')).toHaveLength(1);
    expect(root.querySelector('.ehlo-notice-text')?.textContent).toBe('Second');
  });

  it('still shows an error when Gmail gives the notice no place', () => {
    const { handle, root } = build({ noticeAttaches: false });
    handle.showError('Problem', []);
    expect(root.querySelector('.ehlo-notice')).not.toBeNull();
  });

  it('shows and hides the overlay, reporting when the window is busy', () => {
    const { handle, root, setBusy } = build();
    handle.showOverlay({ text: 'Sending…', onCancel: null });
    expect(root.querySelector('.ehlo-overlay')).not.toBeNull();
    expect(setBusy).toHaveBeenLastCalledWith(true);
    handle.showOverlay(null);
    expect(root.querySelector('.ehlo-overlay')).toBeNull();
    expect(setBusy).toHaveBeenLastCalledWith(false);
  });

  it('discards the draft through Gmail', () => {
    const { handle, discard } = build();
    handle.discardAndClose();
    expect(discard).toHaveBeenCalledTimes(1);
  });

  it('tidies up and reports when the compose window closes', () => {
    const { handle, root, setBusy, close } = build();
    const onClosed = vi.fn();
    handle.onClosed(onClosed);
    handle.showOverlay({ text: 'Sending…', onCancel: null });
    close();
    expect(root.querySelector('.ehlo-overlay')).toBeNull();
    expect(setBusy).toHaveBeenLastCalledWith(false);
    expect(onClosed).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/gmail/compose-handle.test.ts`
Expected: FAIL, `./compose-handle` cannot be resolved.

- [ ] **Step 3: Implement `src/gmail/compose-handle.ts`**

```ts
import { DraftReadError } from '../send/compose-handle';
import type { ComposeHandle } from '../send/compose-handle';
import type { Draft } from '../types';
import {
  draftIdOf,
  quotedHtmlOf,
  repliedMessageIdOf,
  scanAttachments,
  toContacts,
  unfinishedRecipientText,
} from './compose-fields';
import type { GmailContact } from './compose-fields';
import { createOverlay, fillNotice } from './compose-ui';
import { createFromControl } from './from-control';
import type { FromControl } from './from-control';
import { createImageReader } from './inline-images';
import type { OriginalMessage } from './original-message';
import type { FetchedBytes } from './page-fetch';
import { withTimeout } from './with-timeout';

const READ_DRAFT_TIMEOUT_MS = 60_000;
const ORIGINAL_MESSAGE_TIMEOUT_MS = 30_000;
const REPLY_TARGET_CHECKS = 10;
const REPLY_TARGET_WAIT_MS = 200;
const GMAIL_SEND_GRACE_MS = 1_000;

interface Cancellable {
  cancel(): void;
}

interface PlacedElement {
  el: HTMLElement;
  destroy(): void;
}

export interface ComposeViewLike {
  getElement(): HTMLElement;
  getBodyElement(): HTMLElement;
  isReply(): boolean;
  getSubject(): string;
  getToRecipients(): GmailContact[];
  getCcRecipients(): GmailContact[];
  getBccRecipients(): GmailContact[];
  addRecipientRow(options: { labelText: string; el: HTMLElement }): { destroy(): void };
  addComposeNotice(): PlacedElement;
  send(): void;
  discard(): void;
  onPresending(handler: (event: Cancellable) => void): void;
  onScheduleMenuOpening(handler: (event: Cancellable) => void): void;
  onDestroy(handler: () => void): void;
}

export interface ComposeHandleDeps {
  view: ComposeViewLike;
  gmailAccount: string;
  baseUrl: string;
  loadOriginal(messageId: string): Promise<OriginalMessage>;
  fetchBytes(url: string): Promise<FetchedBytes>;
  setBusy(busy: boolean): void;
}

function reading<T>(part: string, read: () => T): T {
  try {
    return read();
  } catch {
    throw new DraftReadError(part);
  }
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export function createComposeHandle(deps: ComposeHandleDeps): ComposeHandle {
  const { view } = deps;
  const root = view.getElement();
  const overlay = createOverlay(root);
  let fromControl: FromControl | null = null;
  let notice: PlacedElement | null = null;
  let letNextSendThrough = false;

  async function repliedMessageId(): Promise<string | null> {
    for (let check = 0; check < REPLY_TARGET_CHECKS; check += 1) {
      const messageId = repliedMessageIdOf(root);
      if (messageId !== null || !view.isReply()) return messageId;
      await pause(REPLY_TARGET_WAIT_MS);
    }
    return repliedMessageIdOf(root);
  }

  async function readDraftNow(): Promise<Draft> {
    const unfinished = unfinishedRecipientText(root);
    if (unfinished !== null) {
      throw new DraftReadError(`the recipients, because "${unfinished}" is still being typed`);
    }

    const body = reading('the message body', () => view.getBodyElement());
    const recipients = reading('the recipients', () => ({
      to: toContacts(view.getToRecipients()),
      cc: toContacts(view.getCcRecipients()),
      bcc: toContacts(view.getBccRecipients()),
    }));
    const subject = reading('the subject', () => view.getSubject());
    const bodyAsShown = body.innerHTML;
    const quoteAsStored = quotedHtmlOf(root, body);
    const { attachments, pendingUploads } = scanAttachments(root);
    const draftId = draftIdOf(root);

    const images = createImageReader(deps.baseUrl, deps.fetchBytes);
    const bodyHtml = await images.inline(bodyAsShown);
    const quotedHtml = await images.inline(quoteAsStored);

    return {
      draftId,
      ...recipients,
      subject,
      bodyHtml,
      quotedHtml,
      inlineImages: images.images(),
      attachments,
      pendingUploads,
    };
  }

  function clearError(): void {
    if (notice === null) return;
    notice.destroy();
    notice.el.remove();
    notice = null;
  }

  return {
    isReply: () => repliedMessageIdOf(root) !== null || view.isReply(),

    async originalRecipients() {
      const part = 'the original message';
      const messageId = await repliedMessageId();
      if (messageId === null) {
        if (view.isReply()) throw new DraftReadError(part);
        return [];
      }
      const original = await withTimeout(
        deps.loadOriginal(messageId),
        ORIGINAL_MESSAGE_TIMEOUT_MS,
        part,
      );
      return original.recipients;
    },

    readDraft: () => withTimeout(readDraftNow(), READ_DRAFT_TIMEOUT_MS, 'the draft'),

    async replyContext() {
      const part = 'the original message headers';
      const messageId = repliedMessageIdOf(root);
      if (messageId === null) throw new DraftReadError(part);
      const original = await withTimeout(
        deps.loadOriginal(messageId),
        ORIGINAL_MESSAGE_TIMEOUT_MS,
        part,
      );
      if (original.reply === null) throw new DraftReadError(part);
      return original.reply;
    },

    onSendRequested(handler) {
      view.onPresending((event) => {
        if (letNextSendThrough) {
          letNextSendThrough = false;
          return;
        }
        handler({ kind: 'send', cancel: () => event.cancel() });
      });
      view.onScheduleMenuOpening((event) => {
        handler({ kind: 'schedule', cancel: () => event.cancel() });
      });
    },

    showFromControl(options, selected, onChange) {
      if (fromControl === null) {
        fromControl = createFromControl(root.ownerDocument, deps.gmailAccount);
        view.addRecipientRow({ labelText: 'From', el: fromControl.element });
      }
      fromControl.update(options, selected, onChange);
    },

    showOverlay(state) {
      if (state === null) overlay.hide();
      else overlay.show(state);
      deps.setBusy(state !== null);
    },

    showError(message, actions) {
      clearError();
      const placed = view.addComposeNotice();
      fillNotice(placed.el, message, actions);
      if (!placed.el.isConnected) root.prepend(placed.el);
      notice = placed;
    },

    clearError,

    sendWithGmail() {
      letNextSendThrough = true;
      setTimeout(() => {
        letNextSendThrough = false;
      }, GMAIL_SEND_GRACE_MS);
      view.send();
    },

    discardAndClose() {
      view.discard();
    },

    onClosed(handler) {
      view.onDestroy(() => {
        overlay.hide();
        deps.setBusy(false);
        handler();
      });
    },
  };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/gmail/compose-handle.test.ts`
Expected: PASS, 29 tests.

- [ ] **Step 5: Check the assumptions against spike 0.0.8 (open facts 4, 5 and 9)**

- Fact 4: with "Block schedule: on", choosing Schedule send must not open the date picker, and the report's `sendEvents` must hold `scheduleSendMenuOpening (cancel called)` followed by `scheduleSendMenuOpenCanceled`. If the event never appears, InboxSDK's hook does not work in this Gmail. Then add `src/gmail/schedule-guard.ts`: a capture-phase listener on the compose element for `mousedown`, `mouseup`, `click` and `keydown` (Enter, Space, ArrowDown) on the element matching `[role="button"][aria-haspopup="true"]` whose previous sibling is a `[role="button"]`, raising the same `schedule` request, with jsdom tests for a click, a key press, and a click elsewhere. Wire it in `onSendRequested` in place of `onScheduleMenuOpening`, and record the ruling.
- Fact 5: "Add notice" must show a pink bar inside the compose window and inside an inline reply, and the event log must say `addComposeNotice connected=true`. "Overlay 5s" must cover the whole compose window. If the overlay log shows a compose element whose `position` is `static` and the overlay did not cover it, the `ehlo-overlay-host` class is doing its job only if the screenshot shows cover; otherwise record what was seen and stop for a decision on where the overlay should attach.
- Fact 9: `sendEvents` begins with `at open: … rm="…"` and `1s after open: …`. If `rm` is empty at open and filled a second later, the two-second wait in `repliedMessageId` is what makes replies work; note it. If `rm` is still empty after a second on a reply, lengthen `REPLY_TARGET_CHECKS` to cover the delay seen and add that to the ledger.

- [ ] **Step 6: Format, check and commit**

```bash
npm run format
npm run check
git add src/gmail/compose-handle.ts src/gmail/compose-handle.test.ts
git commit -m "Implement the compose handle over a narrow view interface

The handle is everything the send flow knows about Gmail. It is
written against the dozen InboxSDK methods it needs, so it is tested
with a fake view. sendWithGmail lets one Gmail send pass and drops
that permission after a second, so a Send button that was never
clicked cannot let a later custom-address send leave from Gmail.
The draft is read in one synchronous pass before any download, so
what is sent is what was on screen at that moment."
```

---

### Task 6: Service worker additions and the content script's client

**Files:**
- Create: `src/background/read-ik.ts`, `src/gmail/background-client.ts`
- Modify: `src/background/protocol.ts`, `src/background/router.ts`, `src/background/index.ts`
- Test: `src/background/protocol.test.ts`, `src/background/router.test.ts` (both modified), `src/gmail/background-client.test.ts`

**Interfaces:**
- Consumes: `BackgroundRequest`, `BackgroundReply`, `createRouter`, `Store` from Plan 1; `ComposeConfig`, `SendPayload`, `SendResult`.
- Produces:
  - `BackgroundRequest` gains `{ type: 'ehlo/read-ik' }`
  - `interface RequestContext { tabId: number | null }`
  - `createRouter(deps: { store: Store; send(payload: SendPayload): Promise<SendResult>; readIk(tabId: number): Promise<string | null> }): (request: BackgroundRequest, context?: RequestContext) => Promise<unknown>`
  - `readIk(tabId: number): Promise<string | null>`
  - `type SendToBackground = (request: BackgroundRequest) => Promise<BackgroundReply | undefined>`
  - `interface BackgroundClient { loadConfig(gmailAccount: string): Promise<ComposeConfig>; wasDraftSent(draftId: string): Promise<boolean>; send(payload: SendPayload): Promise<SendResult>; readIk(): Promise<string | null> }`
  - `createBackgroundClient(sendToBackground: SendToBackground, onContextLost: () => void): BackgroundClient`

- [ ] **Step 1: Write the failing tests**

In `src/background/protocol.test.ts`, add inside the `describe`:

```ts
  it('accepts a request for the account key', () => {
    expect(isBackgroundRequest({ type: 'ehlo/read-ik' })).toBe(true);
  });
```

In `src/background/router.test.ts`, replace `setup` and add two tests at the end of the `describe`:

```ts
function setup() {
  const store = createStore(
    memoryArea({ identities: [WORK, OTHER], resendApiKey: 're_secret_key' }),
  );
  const send = vi.fn<(payload: SendPayload) => Promise<SendResult>>(async () => ({
    ok: true,
    providerId: 're_1',
  }));
  const readIk = vi.fn<(tabId: number) => Promise<string | null>>(async () => 'abc123');
  return { store, send, readIk, route: createRouter({ store, send, readIk }) };
}
```

```ts
  it('reads the account key in the tab that asked', async () => {
    const { route, readIk } = setup();
    expect(await route({ type: 'ehlo/read-ik' }, { tabId: 7 })).toBe('abc123');
    expect(readIk).toHaveBeenCalledWith(7);
  });

  it('has no account key for a sender that is not a tab', async () => {
    const { route, readIk } = setup();
    expect(await route({ type: 'ehlo/read-ik' })).toBeNull();
    expect(readIk).not.toHaveBeenCalled();
  });
```

`src/gmail/background-client.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import type { BackgroundReply, BackgroundRequest } from '../background/protocol';
import { createBackgroundClient } from './background-client';

function setup(answer: (request: BackgroundRequest) => Promise<BackgroundReply | undefined>) {
  const sendToBackground = vi.fn(answer);
  const onContextLost = vi.fn();
  return {
    sendToBackground,
    onContextLost,
    client: createBackgroundClient(sendToBackground, onContextLost),
  };
}

describe('background client', () => {
  it('asks for the compose config of an account', async () => {
    const config = { identities: [], settings: { undoSeconds: 5, blindCopy: true }, hasApiKey: true };
    const { client, sendToBackground } = setup(async () => ({ status: 'ok', value: config }));
    expect(await client.loadConfig('me@gmail.com')).toEqual(config);
    expect(sendToBackground).toHaveBeenCalledWith({
      type: 'ehlo/get-compose-config',
      gmailAccount: 'me@gmail.com',
    });
  });

  it('asks whether a draft was sent', async () => {
    const { client, sendToBackground } = setup(async () => ({ status: 'ok', value: true }));
    expect(await client.wasDraftSent('msg-a:r1')).toBe(true);
    expect(sendToBackground).toHaveBeenCalledWith({
      type: 'ehlo/was-draft-sent',
      draftId: 'msg-a:r1',
    });
  });

  it('asks for the account key', async () => {
    const { client, sendToBackground } = setup(async () => ({ status: 'ok', value: 'abc123' }));
    expect(await client.readIk()).toBe('abc123');
    expect(sendToBackground).toHaveBeenCalledWith({ type: 'ehlo/read-ik' });
  });

  it('turns an error reply into a failure', async () => {
    const { client, onContextLost } = setup(async () => ({ status: 'error', error: 'boom' }));
    await expect(client.readIk()).rejects.toThrow('boom');
    expect(onContextLost).not.toHaveBeenCalled();
  });

  it('fails when nothing answered', async () => {
    const { client } = setup(async () => undefined);
    await expect(client.readIk()).rejects.toThrow('did not answer');
  });

  it('reports that the extension was reloaded under the page', async () => {
    const { client, onContextLost } = setup(async () => {
      throw new Error('Extension context invalidated.');
    });
    await expect(client.readIk()).rejects.toThrow('invalidated');
    expect(onContextLost).toHaveBeenCalledTimes(1);
  });

  it('does not blame a reload for another kind of failure', async () => {
    const { client, onContextLost } = setup(async () => {
      throw new Error('The message port closed before a response was received.');
    });
    await expect(client.readIk()).rejects.toThrow('message port');
    expect(onContextLost).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/background src/gmail/background-client.test.ts`
Expected: FAIL. `protocol.test.ts` fails on the new case, `router.test.ts` fails to type-check or returns `undefined` for `ehlo/read-ik`, and `./background-client` cannot be resolved.

- [ ] **Step 3: Implement**

In `src/background/protocol.ts`, add the request to the union and to the set:

```ts
export type BackgroundRequest =
  | { type: 'ehlo/get-compose-config'; gmailAccount: string }
  | { type: 'ehlo/was-draft-sent'; draftId: string }
  | { type: 'ehlo/send'; payload: SendPayload }
  | { type: 'ehlo/read-ik' };
```

```ts
const REQUEST_TYPES: ReadonlySet<unknown> = new Set([
  'ehlo/get-compose-config',
  'ehlo/was-draft-sent',
  'ehlo/send',
  'ehlo/read-ik',
]);
```

In `src/background/router.ts`, extend the dependencies, accept a context and add the case:

```ts
export interface RouterDeps {
  store: Store;
  send(payload: SendPayload): Promise<SendResult>;
  readIk(tabId: number): Promise<string | null>;
}

export interface RequestContext {
  tabId: number | null;
}

const NO_TAB: RequestContext = { tabId: null };

export function createRouter(
  deps: RouterDeps,
): (request: BackgroundRequest, context?: RequestContext) => Promise<unknown> {
  return async (request, context = NO_TAB) => {
    switch (request.type) {
```

and after the `'ehlo/send'` case:

```ts
      case 'ehlo/read-ik':
        return context.tabId === null ? null : deps.readIk(context.tabId);
```

`src/background/read-ik.ts`:

```ts
export async function readIk(tabId: number): Promise<string | null> {
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: () => {
        const globals = (window as unknown as { GLOBALS?: unknown }).GLOBALS;
        const value: unknown = Array.isArray(globals) ? globals[9] : null;
        return typeof value === 'string' ? value : null;
      },
    });
    const result: unknown = injection?.result;
    return typeof result === 'string' && /^[0-9a-f]+$/i.test(result) ? result : null;
  } catch {
    return null;
  }
}
```

A `null` here surfaces to the user as "could not read the original message's headers", with "Send without threading" offered, so the failure is not silent.

In `src/background/index.ts`, add the InboxSDK import as the first line, pass `readIk` to the router and pass the sender's tab:

```ts
import '@inboxsdk/core/background.js';
```

```ts
import { readIk } from './read-ik';
```

```ts
const route = createRouter({
  store,
  send: (payload) => handleSend(payload, { store, provider, fetchAttachment }),
  readIk,
});
```

```ts
  route(message, { tabId: sender.tab?.id ?? null }).then(
```

`src/gmail/background-client.ts`:

```ts
import type { BackgroundReply, BackgroundRequest } from '../background/protocol';
import type { ComposeConfig, SendPayload, SendResult } from '../types';

export type SendToBackground = (
  request: BackgroundRequest,
) => Promise<BackgroundReply | undefined>;

export interface BackgroundClient {
  loadConfig(gmailAccount: string): Promise<ComposeConfig>;
  wasDraftSent(draftId: string): Promise<boolean>;
  send(payload: SendPayload): Promise<SendResult>;
  readIk(): Promise<string | null>;
}

export function createBackgroundClient(
  sendToBackground: SendToBackground,
  onContextLost: () => void,
): BackgroundClient {
  async function ask<T>(request: BackgroundRequest): Promise<T> {
    let reply: BackgroundReply | undefined;
    try {
      reply = await sendToBackground(request);
    } catch (error) {
      if (/context invalidated/i.test(String(error))) onContextLost();
      throw error;
    }
    if (reply === undefined) throw new Error('ehlo did not answer');
    if (reply.status === 'error') throw new Error(reply.error);
    return reply.value as T;
  }

  return {
    loadConfig: (gmailAccount) => ask({ type: 'ehlo/get-compose-config', gmailAccount }),
    wasDraftSent: (draftId) => ask({ type: 'ehlo/was-draft-sent', draftId }),
    send: (payload) => ask({ type: 'ehlo/send', payload }),
    readIk: () => ask({ type: 'ehlo/read-ik' }),
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/background src/gmail/background-client.test.ts`
Expected: PASS. The background files gain 3 tests and `background-client.test.ts` has 7.

- [ ] **Step 5: Format, check and commit**

```bash
npm run format
npm run check
git add src/background/protocol.ts src/background/protocol.test.ts src/background/router.ts src/background/router.test.ts src/background/read-ik.ts src/background/index.ts src/gmail/background-client.ts src/gmail/background-client.test.ts
git commit -m "Let the content script ask for Gmail's account key

The Show original address needs Gmail's account key, which exists only
as a variable in the page's own script world. The service worker reads
it there with chrome.scripting and accepts nothing but a hex string.
The service worker also hosts InboxSDK's page-world injection. The
content script's client notices when the extension was reloaded under
the page, which otherwise looks like a network failure."
```

---

### Task 7: Page-level safeguards

**Files:**
- Create: `src/gmail/compose-watch.ts`, `src/gmail/page-banner.ts`, `src/gmail/leave-guard.ts`
- Test: `src/gmail/compose-watch.test.ts`, `src/gmail/page-banner.test.ts`, `src/gmail/leave-guard.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:
  - `unclaimedComposeForms(page: ParentNode, claimed: Iterable<Element>): number`
  - `startComposeWatch(options: { countUnclaimed(): number; onChange(unattended: boolean): void; intervalMs: number; checksBeforeWarning: number }): () => void`
  - `interface PageBanner { show(message: string): void; hide(): void }`
  - `createPageBanner(doc: Document): PageBanner`
  - `interface LeaveGuard { set(owner: object, busy: boolean): void }`
  - `createLeaveGuard(target: EventTarget): LeaveGuard`

The spec's "no From control appears" row is implemented without depending on InboxSDK: every Gmail compose form holds `input[name="composeid"]`, so a form that no ehlo compose handle owns for several checks in a row means ehlo is not attached to it, whatever the reason.

- [ ] **Step 1: Write the failing tests**

`src/gmail/compose-watch.test.ts`:

```ts
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startComposeWatch, unclaimedComposeForms } from './compose-watch';

describe('unclaimedComposeForms', () => {
  function page(): HTMLElement {
    const root = document.createElement('div');
    root.innerHTML =
      '<div id="a"><form><input type="hidden" name="composeid" value="1"></form></div>' +
      '<div id="b"><form><input type="hidden" name="composeid" value="2"></form></div>';
    return root;
  }

  it('counts compose forms no handle owns', () => {
    expect(unclaimedComposeForms(page(), [])).toBe(2);
  });

  it('does not count a form inside an owned compose window', () => {
    const root = page();
    expect(unclaimedComposeForms(root, [root.querySelector('#a') as Element])).toBe(1);
  });

  it('is zero when there are no compose forms', () => {
    expect(unclaimedComposeForms(document.createElement('div'), [])).toBe(0);
  });
});

describe('compose watch', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function watch(counts: { unclaimed: number }) {
    const onChange = vi.fn();
    const stop = startComposeWatch({
      countUnclaimed: () => counts.unclaimed,
      onChange,
      intervalMs: 2000,
      checksBeforeWarning: 3,
    });
    return { onChange, stop };
  }

  it('stays quiet while every compose form is owned', () => {
    const { onChange } = watch({ unclaimed: 0 });
    vi.advanceTimersByTime(20000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('warns once a form has stayed unowned for three checks', () => {
    const { onChange } = watch({ unclaimed: 1 });
    vi.advanceTimersByTime(4000);
    expect(onChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(onChange).toHaveBeenCalledWith(true);
    vi.advanceTimersByTime(10000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('does not warn about a form that is owned a moment after it appears', () => {
    const counts = { unclaimed: 1 };
    const { onChange } = watch(counts);
    vi.advanceTimersByTime(4000);
    counts.unclaimed = 0;
    vi.advanceTimersByTime(10000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('withdraws the warning when the form goes away', () => {
    const counts = { unclaimed: 1 };
    const { onChange } = watch(counts);
    vi.advanceTimersByTime(6000);
    counts.unclaimed = 0;
    vi.advanceTimersByTime(2000);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it('stops checking when stopped', () => {
    const { onChange, stop } = watch({ unclaimed: 1 });
    stop();
    vi.advanceTimersByTime(20000);
    expect(onChange).not.toHaveBeenCalled();
  });
});
```

`src/gmail/page-banner.test.ts`:

```ts
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createPageBanner } from './page-banner';

afterEach(() => {
  document.body.replaceChildren();
});

function shown(): HTMLElement | null {
  return document.querySelector('.ehlo-banner');
}

describe('page banner', () => {
  it('shows a message on the page', () => {
    createPageBanner(document).show('ehlo is not active.');
    expect(shown()?.querySelector('span')?.textContent).toBe('ehlo is not active.');
    expect(shown()?.getAttribute('role')).toBe('alert');
  });

  it('shows one banner however often it is asked', () => {
    const banner = createPageBanner(document);
    banner.show('First');
    banner.show('Second');
    expect(document.querySelectorAll('.ehlo-banner')).toHaveLength(1);
    expect(shown()?.querySelector('span')?.textContent).toBe('Second');
  });

  it('hides', () => {
    const banner = createPageBanner(document);
    banner.show('Message');
    banner.hide();
    expect(shown()).toBeNull();
  });

  it('stays away after the user dismisses it, for that message only', () => {
    const banner = createPageBanner(document);
    banner.show('Message');
    (shown()?.querySelector('button') as HTMLButtonElement).click();
    expect(shown()).toBeNull();
    banner.show('Message');
    expect(shown()).toBeNull();
    banner.show('Another message');
    expect(shown()).not.toBeNull();
  });
});
```

`src/gmail/leave-guard.test.ts`:

```ts
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createLeaveGuard } from './leave-guard';

function leaving(target: EventTarget): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('leave guard', () => {
  it('does not interfere when nothing is being sent', () => {
    const target = new EventTarget();
    createLeaveGuard(target);
    expect(leaving(target)).toBe(false);
  });

  it('asks before leaving while a compose window is busy', () => {
    const target = new EventTarget();
    createLeaveGuard(target).set({}, true);
    expect(leaving(target)).toBe(true);
  });

  it('stops asking once that window is done', () => {
    const target = new EventTarget();
    const guard = createLeaveGuard(target);
    const owner = {};
    guard.set(owner, true);
    guard.set(owner, true);
    guard.set(owner, false);
    expect(leaving(target)).toBe(false);
  });

  it('keeps asking while any other window is still busy', () => {
    const target = new EventTarget();
    const guard = createLeaveGuard(target);
    const first = {};
    const second = {};
    guard.set(first, true);
    guard.set(second, true);
    guard.set(first, false);
    expect(leaving(target)).toBe(true);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/gmail/compose-watch.test.ts src/gmail/page-banner.test.ts src/gmail/leave-guard.test.ts`
Expected: FAIL, the three modules cannot be resolved.

- [ ] **Step 3: Implement**

`src/gmail/compose-watch.ts`:

```ts
export interface ComposeWatchOptions {
  countUnclaimed(): number;
  onChange(unattended: boolean): void;
  intervalMs: number;
  checksBeforeWarning: number;
}

export function unclaimedComposeForms(page: ParentNode, claimed: Iterable<Element>): number {
  const owners = [...claimed];
  return [...page.querySelectorAll('input[name="composeid"]')].filter(
    (input) => !owners.some((owner) => owner.contains(input)),
  ).length;
}

export function startComposeWatch(options: ComposeWatchOptions): () => void {
  let checksInARow = 0;
  let warned = false;

  const timer = setInterval(() => {
    checksInARow = options.countUnclaimed() > 0 ? checksInARow + 1 : 0;
    const unattended = checksInARow >= options.checksBeforeWarning;
    if (unattended === warned) return;
    warned = unattended;
    options.onChange(unattended);
  }, options.intervalMs);

  return () => clearInterval(timer);
}
```

`src/gmail/page-banner.ts`:

```ts
export interface PageBanner {
  show(message: string): void;
  hide(): void;
}

export function createPageBanner(doc: Document): PageBanner {
  const element = doc.createElement('div');
  element.className = 'ehlo-banner';
  element.setAttribute('role', 'alert');

  const text = doc.createElement('span');
  const dismiss = doc.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'ehlo-button';
  dismiss.textContent = 'Dismiss';
  element.append(text, dismiss);

  const dismissed = new Set<string>();
  dismiss.addEventListener('click', () => {
    dismissed.add(text.textContent ?? '');
    element.remove();
  });

  return {
    show(message) {
      if (dismissed.has(message)) return;
      text.textContent = message;
      if (!element.isConnected) doc.body.append(element);
    },
    hide() {
      element.remove();
    },
  };
}
```

`src/gmail/leave-guard.ts`:

```ts
export interface LeaveGuard {
  set(owner: object, busy: boolean): void;
}

function askBeforeLeaving(event: Event): void {
  event.preventDefault();
  (event as BeforeUnloadEvent).returnValue = true;
}

export function createLeaveGuard(target: EventTarget): LeaveGuard {
  const busyOwners = new Set<object>();

  return {
    set(owner, busy) {
      const wasBusy = busyOwners.size > 0;
      if (busy) busyOwners.add(owner);
      else busyOwners.delete(owner);
      const isBusy = busyOwners.size > 0;

      if (isBusy && !wasBusy) target.addEventListener('beforeunload', askBeforeLeaving);
      if (!isBusy && wasBusy) target.removeEventListener('beforeunload', askBeforeLeaving);
    },
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/gmail/compose-watch.test.ts src/gmail/page-banner.test.ts src/gmail/leave-guard.test.ts`
Expected: PASS, 16 tests in 3 files.

- [ ] **Step 5: Check the assumption against spike 0.0.8 (open fact 8)**

Every spike report carries `composeForms`. With one compose window and one inline reply open, `composeIdInputsOnPage` must equal `composeViewsTracked`. If Gmail keeps extra `composeid` inputs that InboxSDK never reports, compare with `visibleOnes`: if that matches `composeViewsTracked`, change `unclaimedComposeForms` to take an `isVisible(input: Element): boolean` argument, count only visible forms, add a test with a hidden form, pass `(input) => (input.parentElement?.getClientRects().length ?? 0) > 0` from the content script in Task 8, and record the ruling. If neither matches, stop and report: the watch would warn every user.

- [ ] **Step 6: Format, check and commit**

```bash
npm run format
npm run check
git add src/gmail/compose-watch.ts src/gmail/compose-watch.test.ts src/gmail/page-banner.ts src/gmail/page-banner.test.ts src/gmail/leave-guard.ts src/gmail/leave-guard.test.ts
git commit -m "Warn when ehlo is not attached to a compose window

If InboxSDK fails to load, misses a compose window, or the handle
cannot be built, mail would leave from the Gmail address with no sign
that anything is wrong. The watch counts Gmail's own compose forms
that no ehlo handle owns, without relying on InboxSDK, and a banner
says so. The leave guard asks before the tab is closed mid-send."
```

---

### Task 8: The content script, the manifest and the block rule

**Files:**
- Create: `src/gmail/inboxsdk-app-id.ts`, `src/gmail/inboxsdk-adapter.ts`, `src/gmail/content.ts`, `rules/block-inboxsdk.json`
- Modify: `src/send/send-flow.ts`, `manifest.json`, `scripts/build.mjs`
- Test: `src/gmail/inboxsdk-app-id.test.ts`, `src/send/send-flow.test.ts` (modified)

**Interfaces:**
- Consumes: everything Tasks 1 to 7 produce; `createSendFlow`, `startCountdown` from Plan 1.
- Produces: `INBOXSDK_APP_ID: string`; `adaptComposeView(view: ComposeView): ComposeViewLike`; `dist/` holding `content.js`, `content.css`, `pageWorld.js` and `block-inboxsdk.json` after `npm run build`.

`content.ts` and `inboxsdk-adapter.ts` are wiring with no logic of their own, like `src/background/index.ts`. They are exercised by the smoke test in Step 8 and the checklist in Task 9.

- [ ] **Step 1: Write the failing tests**

`src/gmail/inboxsdk-app-id.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { INBOXSDK_APP_ID } from './inboxsdk-app-id';

async function sha1Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

describe('InboxSDK app ID', () => {
  it('passes the check InboxSDK runs locally, so Gmail shows no warning banner', async () => {
    const match = /^sdk_(.{5,15})_([0-9a-f]{10})$/.exec(INBOXSDK_APP_ID);
    expect(match).not.toBeNull();
    expect((await sha1Hex(match?.[1] ?? '')).slice(0, 10)).toBe(match?.[2]);
  });
});
```

In `src/send/send-flow.test.ts`, add inside `describe('From control', …)`:

```ts
  it('does not read the original message when the account has no identities', async () => {
    const loadOriginalRecipients = vi.fn(async (): Promise<string[]> => []);
    await setup({
      config: { identities: [] },
      prepare: (fake) => {
        fake.state.isReply = true;
        fake.state.loadOriginalRecipients = loadOriginalRecipients;
      },
    });
    expect(loadOriginalRecipients).not.toHaveBeenCalled();
  });
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/gmail/inboxsdk-app-id.test.ts src/send/send-flow.test.ts`
Expected: FAIL. `./inboxsdk-app-id` cannot be resolved, and the new send-flow test fails with `expected "vi.fn()" to not be called at all, but actually been called 1 times`.

- [ ] **Step 3: Implement the constant and the flow change**

`src/gmail/inboxsdk-app-id.ts`:

```ts
// Not a secret: InboxSDK checks it locally and ehlo blocks every request that would carry it.
// Replace with the production ID before the first release (docs/release.md).
export const INBOXSDK_APP_ID = 'sdk_testsend_8e6ab06f98';
```

In `src/send/send-flow.ts`, in `start()`, between `renderFromControl();` and `compose.originalRecipients().then(`:

```ts
    if (config.identities.length === 0) return;
```

An account with no addresses configured gets no From row and no behaviour from ehlo, so it should cost no fetch either.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/gmail/inboxsdk-app-id.test.ts src/send/send-flow.test.ts`
Expected: PASS.

- [ ] **Step 5: Write the adapter and the content script**

`src/gmail/inboxsdk-adapter.ts`:

```ts
import type { ComposeView } from '@inboxsdk/core';
import type { ComposeViewLike } from './compose-handle';

export function adaptComposeView(view: ComposeView): ComposeViewLike {
  return {
    getElement: () => view.getElement(),
    getBodyElement: () => view.getBodyElement(),
    isReply: () => view.isReply(),
    getSubject: () => view.getSubject(),
    getToRecipients: () => view.getToRecipients(),
    getCcRecipients: () => view.getCcRecipients(),
    getBccRecipients: () => view.getBccRecipients(),
    addRecipientRow: (options) => view.addRecipientRow(options),
    addComposeNotice: () => view.addComposeNotice(),
    send: () => view.send(),
    discard: () => view.discard(),
    onPresending: (handler) => {
      view.on('presending', handler);
    },
    onScheduleMenuOpening: (handler) => {
      view.on('scheduleSendMenuOpening', handler);
    },
    onDestroy: (handler) => {
      view.on('destroy', () => handler());
    },
  };
}
```

`src/gmail/content.ts`:

```ts
import * as InboxSDK from '@inboxsdk/core';
import { startCountdown } from '../send/countdown';
import { createSendFlow } from '../send/send-flow';
import { createBackgroundClient } from './background-client';
import { createComposeHandle } from './compose-handle';
import { startComposeWatch, unclaimedComposeForms } from './compose-watch';
import { adaptComposeView } from './inboxsdk-adapter';
import { INBOXSDK_APP_ID } from './inboxsdk-app-id';
import { createLeaveGuard } from './leave-guard';
import { createOriginalMessageLoader } from './original-message';
import { createPageBanner } from './page-banner';
import { createPageFetcher } from './page-fetch';

const NOT_ACTIVE =
  'ehlo is not active in a compose window on this page. Mail sent from it goes out from your Gmail address. Reloading Gmail usually fixes this.';
const RELOADED =
  'ehlo was updated or turned off. Reload this Gmail tab to keep sending from your own address.';
const WATCH_INTERVAL_MS = 2_000;
const CHECKS_BEFORE_WARNING = 3;

const banner = createPageBanner(document);
const client = createBackgroundClient(
  (request) => chrome.runtime.sendMessage(request),
  () => banner.show(RELOADED),
);
const fetcher = createPageFetcher((input, init) => fetch(input, init));
const leaveGuard = createLeaveGuard(window);
const claimed = new Set<Element>();
let accountUsesEhlo = true;
let accountKey: string | null = null;

async function readIk(): Promise<string | null> {
  accountKey ??= await client.readIk();
  return accountKey;
}

startComposeWatch({
  countUnclaimed: () => (accountUsesEhlo ? unclaimedComposeForms(document, claimed) : 0),
  onChange: (unattended) => {
    if (unattended) banner.show(NOT_ACTIVE);
    else banner.hide();
  },
  intervalMs: WATCH_INTERVAL_MS,
  checksBeforeWarning: CHECKS_BEFORE_WARNING,
});

InboxSDK.load(2, INBOXSDK_APP_ID).then(
  (sdk) => {
    const gmailAccount = sdk.User.getEmailAddress();
    const loadOriginal = createOriginalMessageLoader({
      base: location.origin + location.pathname,
      readIk,
      fetchText: fetcher.text,
    });

    client.loadConfig(gmailAccount).then(
      (config) => {
        accountUsesEhlo = config.identities.length > 0;
      },
      () => undefined,
    );

    sdk.Compose.registerComposeViewHandler((composeView) => {
      const element = composeView.getElement();
      const owner = {};
      const compose = createComposeHandle({
        view: adaptComposeView(composeView),
        gmailAccount,
        baseUrl: location.href,
        loadOriginal,
        fetchBytes: fetcher.bytes,
        setBusy: (busy) => leaveGuard.set(owner, busy),
      });
      claimed.add(element);
      composeView.on('destroy', () => {
        claimed.delete(element);
      });

      void createSendFlow({
        compose,
        gmailAccount,
        loadConfig: () => client.loadConfig(gmailAccount),
        wasDraftSent: client.wasDraftSent,
        send: client.send,
        startCountdown,
        newIdempotencyKey: () => crypto.randomUUID(),
      }).start();
    });
  },
  (error: unknown) => {
    console.error('ehlo: InboxSDK did not load', error);
  },
);
```

Notes for the implementer:

- A compose window is added to `claimed` only after its handle was built. If building it throws, the window stays unclaimed and the watch shows the banner.
- `accountUsesEhlo` starts true and stays true when the config cannot be loaded, so a failure warns rather than hides.
- If InboxSDK never loads, nothing is claimed and the watch warns as soon as a compose form has been open for six seconds.

- [ ] **Step 6: Add the block rule, the manifest entries and the build steps**

`rules/block-inboxsdk.json`:

```json
[
  {
    "id": 1,
    "priority": 1,
    "action": { "type": "block" },
    "condition": {
      "urlFilter": "||inboxsdk.com",
      "initiatorDomains": ["mail.google.com"],
      "resourceTypes": ["xmlhttprequest", "ping", "image", "script", "other"]
    }
  }
]
```

Open fact 6: in any spike 0.0.8 report, `blockedInboxSdkRequests.matchesForThisTabInLastFiveMinutes` must be above 0 shortly after Gmail loads. If it is 0, the rule with `initiatorDomains` does not match InboxSDK's requests: remove the `initiatorDomains` line here, which is the form the first round proved, and record the ruling.

`manifest.json`:

```json
{
  "manifest_version": 3,
  "name": "ehlo",
  "version": "0.1.0",
  "description": "Send from your own domain in Gmail, through your own Resend account.",
  "minimum_chrome_version": "116",
  "permissions": ["storage", "scripting", "declarativeNetRequest"],
  "host_permissions": [
    "https://mail.google.com/*",
    "https://mail-attachment.googleusercontent.com/*",
    "https://api.resend.com/*"
  ],
  "background": { "service_worker": "background.js" },
  "options_ui": { "page": "options.html", "open_in_tab": true },
  "content_scripts": [
    {
      "matches": ["https://mail.google.com/*"],
      "js": ["content.js"],
      "css": ["content.css"],
      "run_at": "document_end"
    }
  ],
  "declarative_net_request": {
    "rule_resources": [{ "id": "block_inboxsdk", "enabled": true, "path": "block-inboxsdk.json" }]
  }
}
```

`scripts/build.mjs`:

```js
import { build } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });

await build({
  entryPoints: {
    background: 'src/background/index.ts',
    options: 'src/options/options.ts',
    content: 'src/gmail/content.ts',
  },
  bundle: true,
  format: 'iife',
  target: 'chrome116',
  outdir: 'dist',
  logLevel: 'info',
});

await cp('manifest.json', 'dist/manifest.json');
await cp('src/options/options.html', 'dist/options.html');
await cp('src/options/options.css', 'dist/options.css');
await cp('src/gmail/content.css', 'dist/content.css');
await cp('rules/block-inboxsdk.json', 'dist/block-inboxsdk.json');
await cp('node_modules/@inboxsdk/core/pageWorld.js', 'dist/pageWorld.js');
```

`pageWorld.js` must sit at the extension's root under that exact name: InboxSDK's background script injects it by that path.

- [ ] **Step 7: Build and inspect the output**

```bash
npm run format
npm run check
npm run build
ls dist
grep -c "api.resend.com" dist/content.js
grep -c "resendApiKey" dist/content.js
grep -c "inboxsdk__injectPageWorld" dist/background.js
```

Expected: `npm run check` passes. `dist` holds `background.js`, `block-inboxsdk.json`, `content.css`, `content.js`, `manifest.json`, `options.css`, `options.html`, `options.js`, `pageWorld.js`. The first two counts are `0`: the content script contains no call to Resend and no reference to the stored key. The third is at least `1`.

If `npm run typecheck` rejects `adaptComposeView` because InboxSDK's declared types differ from `ComposeViewLike` (a contact type, an event payload), map the value explicitly inside the adapter. Do not cast the whole view.

- [ ] **Step 8: Smoke test in Chrome (done by the person signed in to Gmail)**

1. `chrome://extensions` → remove or disable the spike → **Load unpacked** → `dist/` (or reload ehlo if it is already loaded).
2. Reload Gmail. Open a compose window.
   Expected: a From row with a dropdown listing the Gmail address and `you@yourdomain.com`. No InboxSDK warning banner.
3. Choose the custom address, write to an address you can read, press Send.
   Expected: "Preparing to send…" then "Sending as … in 5s" with Cancel, then the window closes.
4. Expected in the recipient's mailbox: the message, from the custom address. Expected in Gmail's inbox: the blind copy.
5. Open the service worker's console from `chrome://extensions`.
   Expected: no errors.

Record the outcome in the commit message body. If step 2 shows no From row, open the page console and look for errors before changing any code: use superpowers:systematic-debugging.

- [ ] **Step 9: Commit**

```bash
git add src/gmail/inboxsdk-app-id.ts src/gmail/inboxsdk-app-id.test.ts src/gmail/inboxsdk-adapter.ts src/gmail/content.ts src/send/send-flow.ts src/send/send-flow.test.ts rules/block-inboxsdk.json manifest.json scripts/build.mjs
git commit -m "Wire ehlo into Gmail's compose window

The content script builds one send flow per compose window and
nothing else: every decision lives in the tested modules behind it.
InboxSDK's reporting is blocked by a static rule limited to requests
made from mail.google.com. The app ID is a committed constant because
it is a checksum of a name, not a credential."
```

---

### Task 9: The manual checklist, the guides and the release package

**Files:**
- Create: `docs/manual-test.md`, `docs/setup.md`, `docs/release.md`, `scripts/package.mjs`
- Modify: `README.md`, `package.json`, `.gitignore`, `.prettierignore`, `eslint.config.js`

**Interfaces:**
- Consumes: the loadable extension from Task 8.
- Produces: `npm run package`, which writes `ehlo-<version>.zip`; the three documents.

- [ ] **Step 1: Write `docs/manual-test.md`**

````markdown
# Manual test checklist

Run this against a real Gmail account before each release, and again after Gmail removes
third-party "Send mail as" in January 2027. `src/gmail/` reads Gmail's page, and only a real
Gmail page can show that it still reads it correctly.

## Before you start

- `npm run build`, then load `dist/` at `chrome://extensions` (Load unpacked) and reload Gmail.
- In ehlo's options: a Resend key, one custom address for this Gmail account, undo set to 5
  seconds, blind copy on.
- A second mailbox at another provider that you can read. Below it is called "the outside
  mailbox".

Tick each line only when you saw the expected result yourself.

## Sending

1. **New message.** Compose, From = custom address, To = the outside mailbox, a subject and a
   line of text, Send.
   Expected: countdown, the window closes, the message arrives from the custom address with
   your display name. The blind copy arrives in Gmail.
2. **Keyboard send.** Same, but send with Ctrl+Enter (Cmd+Enter on a Mac).
   Expected: same as 1.
3. **Reply with the quote collapsed.** From the outside mailbox, write to the custom address.
   In Gmail, reply without expanding the "…".
   Expected: From is preselected to the custom address. The reply arrives in the outside
   mailbox inside the same conversation, with the earlier message quoted once.
4. **Reply with the quote expanded.** Reply again, click "…" first, type between the quoted
   lines.
   Expected: the quote, with your edits, appears once.
5. **Forward with an attachment.** Forward a received message that has an attachment.
   Expected: the forwarded text and the attachment arrive, and the attachment opens.
6. **Pasted picture.** Paste a screenshot into a new message.
   Expected: the picture shows in the received message, not as an attachment-only file and not
   as a broken image.
7. **Picture in quoted text.** Reply to a message whose body contains a picture, once collapsed
   and once expanded.
   Expected: the picture shows in the quoted part of the received reply. View the received
   message's source: it contains no `mail.google.com` address.
8. **Large attachment.** Attach a file of about 20 MB and send.
   Expected: it arrives. If the compose window instead shows "Could not reach Resend" after
   about 30 seconds, note the file size and connection: that is open item 12 in the spec.
9. **Send and Archive.** If the button is enabled in your Gmail, use it on a reply with the
   custom address.
   Expected: ehlo sends it. Nothing leaves from the Gmail address.

## Refusals

10. **Attachment still uploading.** Attach a large file and press Send before the upload ends.
    Expected: "Wait for attachments to finish uploading, then send again." Nothing is sent.
11. **Address still being typed.** Click into To, type an address, do not press Enter or Tab,
    press Ctrl+Enter.
    Expected: a message that the address is still being typed. Nothing is sent.
12. **No To recipient.** Put the only recipient in Bcc.
    Expected: "Add at least one recipient in To."
13. **Undo.** Press Send, then Cancel during the countdown.
    Expected: back to editing, nothing sent. Send again works.
14. **Typing during the countdown.** Press Send, then try to type in the body.
    Expected: nothing is typed.
15. **Wrong key.** Save the key `re_invalid` in the options, send.
    Expected: "Resend rejected the API key. Check it in ehlo's options." The draft is intact.
    Restore the key. Press Send again without reopening the window: it sends.
16. **Offline.** Turn the network off in DevTools, send.
    Expected: "Could not reach Resend…" with Retry. Turn the network on, press Retry: exactly
    one message arrives.
17. **Schedule send, custom address.** From = custom address, open the arrow next to Send,
    choose Schedule send.
    Expected: the date picker does not open, and a message says Schedule send is not supported
    for custom addresses.
18. **Schedule send, Gmail address.** From = Gmail address, schedule a message.
    Expected: Gmail schedules it as usual. Delete it from Scheduled afterwards.

## From and fail closed

19. **Gmail address untouched.** New message, From = Gmail address, Send.
    Expected: Gmail sends it itself. It appears in Gmail's Sent folder.
20. **Wrong-From warning.** Reply to a message that was sent to the custom address, change From
    to the Gmail address, Send.
    Expected: "This conversation was sent to … Send from Gmail anyway?" Cancel keeps the
    draft. "Send from Gmail" sends from Gmail.
21. **Send from Gmail instead.** Trigger 11, then press "Send from Gmail address instead".
    Expected: Gmail sends it. Then, in a new message with the custom address, Send goes
    through ehlo again.
22. **From row placement.** Look at the From row in a compose window and in an inline reply.
    Expected: aligned with Gmail's own recipient rows. If it sits low in the inline reply,
    adjust `.ehlo-from` in `src/gmail/content.css` in DevTools until it lines up, copy the
    rule back into the file, and rebuild.
23. **Second Gmail account.** In a second signed-in account with no addresses configured, open
    a compose window.
    Expected: no From row, and sending works as plain Gmail. Add an address for that account
    in the options, reopen compose: the From row lists only that account's addresses.
24. **Popped-out compose.** Shift-click Compose to open it in its own window.
    Expected: either the From row appears and sending works, or within about ten seconds a
    red banner says ehlo is not active. A window with neither is a failure.
25. **Extension reloaded under the page.** With Gmail open, press the reload arrow for ehlo at
    `chrome://extensions`, then press Send with a custom address in an already open window.
    Expected: a red banner asking to reload the Gmail tab. Nothing leaves from the Gmail
    address.
26. **Leaving mid-send.** Press Send, and during the countdown try to close the tab.
    Expected: the browser asks whether to leave.

## Privacy

27. **InboxSDK reporting.** Open DevTools → Network on the Gmail tab, filter for `inboxsdk`,
    reload Gmail, open a compose window.
    Expected: every request to `inboxsdk.com` is shown as blocked. None has a status code.
28. **Key out of reach of the page.** In DevTools → Console, switch the context dropdown from
    "top" to ehlo's content script and run `chrome.storage.local.get(null)`.
    Expected: an error about access, not your settings.
29. **Where the message goes.** In the service worker's Network tab (from
    `chrome://extensions`), send a message with an attachment.
    Expected: requests to `mail.google.com`, `mail-attachment.googleusercontent.com` and
    `api.resend.com` only.

## Blind copy

30. **Threading of the copy.** Do 1, then reply from the outside mailbox.
    Expected: the reply appears in Gmail in the same conversation as the blind copy of what
    you sent. If it appears as a separate conversation, keep the second wording of the
    "Keeping a copy" section in `docs/setup.md` (see `docs/release.md`).
````

- [ ] **Step 2: Write `docs/setup.md`**

````markdown
# Setting up ehlo

ehlo lets you send from your own domain inside Gmail by handing the message to your own
[Resend](https://resend.com) account. This guide takes about fifteen minutes. You need access
to your domain's DNS settings.

ehlo only sends. Receiving mail for your domain in Gmail keeps working the way it does today,
through whatever forwards `you@yourdomain.com` to your Gmail address (your registrar's email
forwarding, Cloudflare Email Routing, ImprovMX and similar). If mail to your domain does not
reach Gmail yet, set that up first.

## 1. Verify your domain in Resend

1. Create a Resend account and open **Domains → Add Domain**.
2. Enter your domain.
3. Resend lists DNS records to add. Add each one at your DNS provider exactly as shown.
4. Press **Verify** in Resend and wait until the domain shows as verified.

Add a DMARC record too if your domain has none. Without one, some receivers treat your mail
with more suspicion. A minimal one is a TXT record at `_dmarc.yourdomain.com` with the value
`v=DMARC1; p=none;`.

## 2. Create a key that can only send

1. In Resend open **API Keys → Create API Key**.
2. Permission: **Sending access**. Domain: your domain.
3. Copy the key. Resend shows it once.

A key limited this way cannot read your Resend account or send from another domain.

## 3. Install ehlo

Until ehlo is in the Chrome Web Store:

1. Download `ehlo-<version>.zip` from the releases page and unzip it, or build it yourself
   (see the README).
2. Open `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and choose
   the unzipped folder.

## 4. Tell ehlo about your address

1. On ehlo's card at `chrome://extensions`, open **Details → Extension options**.
2. Paste the Resend key and save.
3. Add an address: the Gmail account it belongs to, the address on your domain, the name
   recipients should see, and optionally a reply-to address. Mark it as default if new
   messages should start with it.
4. Press **Send test message**. A message from your address should arrive in Gmail within a
   few seconds.

## 5. Use it

Reload Gmail. Every compose window now has a **From** row listing your Gmail address and the
addresses you added.

- Choose your own address and press Send. ehlo sends the message through Resend. For a few
  seconds you can cancel.
- Choose your Gmail address and Gmail sends the message itself, exactly as before.
- When you reply to a message that was sent to your own address, ehlo selects that address
  for you.

Until January 2027 Gmail may still show its own "From" choice above ehlo's row. ehlo's row is
the one that decides whether ehlo sends the message.

## Keeping a copy of what you send

Gmail's Sent folder only holds mail that Gmail sent. So that you still have a copy, ehlo adds
your Gmail address as a hidden recipient of every message it sends. The copy arrives in your
inbox, and replies you receive join the same conversation.

To keep those copies out of the inbox:

1. In Gmail open **Settings → See all settings → Filters and Blocked Addresses → Create a new
   filter**.
2. In **From**, enter your own-domain address. Press **Create filter**.
3. Tick **Skip the Inbox (Archive it)**, **Mark as read**, **Never send it to Spam**, and
   **Apply the label**, with a label such as `Sent as me`.

You can turn the copy off in ehlo's options. Then nothing you send through ehlo is kept in
Gmail.

## What ehlo does not do

- It does not work in the Gmail mobile apps or in other browsers.
- Schedule send works only with your Gmail address.
- Attachments and pictures together are limited to 25 MB per message, and a message can have
  at most 50 recipients.
- Messages sent through ehlo are not in Gmail's Sent folder. The copy described above is how
  you find them.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| No From row | Reload Gmail. Check that the address in the options is listed under the Gmail account you are signed in to |
| A red banner saying ehlo is not active | Reload the Gmail tab. Until you do, that window sends from your Gmail address |
| "Resend rejected the API key" | Paste the key again in the options. Check that it was not deleted in Resend |
| "Resend says … is not verified" | Finish step 1. The domain must show as verified in Resend |
| "Could not reach Resend" | Check your connection and press Retry. ehlo will not send the message twice |
| "ehlo could not read …" | Nothing was sent. Try again, or use "Send from Gmail address instead" |

## What leaves your browser

The message goes to Resend, using your key. Nothing goes to the ehlo project: it runs no
server. ehlo uses the InboxSDK library to find Gmail's compose windows, and blocks that
library's own usage reporting. Your key is stored in Chrome's extension storage on your
computer and is never given to the Gmail page.
````

The paragraph under "Keeping a copy of what you send" that ends "and replies you receive join the same conversation" is the first wording. The second wording, used if checklist item 30 shows the copy as a separate conversation, replaces that sentence with: "The copy arrives in your inbox as its own conversation. Replies you receive appear as a separate conversation, so search for the subject to see both."

- [ ] **Step 3: Write `docs/release.md`**

````markdown
# Releasing ehlo

1. **InboxSDK app ID.** Before the first public release, register a production ID at
   <https://www.inboxsdk.com/register> with a name of 5 to 15 characters, and put it in
   `src/gmail/inboxsdk-app-id.ts`. `npm run check` fails if the ID is malformed. The ID is
   committed on purpose: see "InboxSDK app ID" in the design spec.
2. **Version.** Set the same version in `manifest.json` and `package.json`.
3. **Checks.** `npm run check` must pass.
4. **Manual checklist.** Run every item in `docs/manual-test.md` against the build you are
   about to publish. If item 30 shows the blind copy as a separate conversation, switch
   `docs/setup.md` to the second wording of "Keeping a copy of what you send".
5. **Package.** `npm run package` writes `ehlo-<version>.zip`.
6. **Publish.** Tag the commit `v<version>` and attach the zip to a GitHub release.
7. **Chrome Web Store.** Upload the same zip. The store needs a 128-pixel icon and a privacy
   disclosure: the text under "What leaves your browser" in `docs/setup.md` is the disclosure.
   Publishing credentials belong in the CI provider's secret store, never in this repository.

Anyone can check a published zip against the source: build the tagged commit with
`npm ci && npm run package` and compare the files.
````

- [ ] **Step 4: Add the package script**

`scripts/package.mjs`:

```js
import { execFileSync } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';

const { version } = JSON.parse(await readFile('manifest.json', 'utf8'));
const archive = `ehlo-${version}.zip`;

execFileSync('node', ['scripts/build.mjs'], { stdio: 'inherit' });
await rm(archive, { force: true });
execFileSync('zip', ['-qr', `../${archive}`, '.'], { cwd: 'dist', stdio: 'inherit' });
```

In `package.json`, add to `scripts` after `"build"`:

```json
    "package": "node scripts/package.mjs",
```

Run: `npm run package && unzip -l ehlo-0.1.0.zip`
Expected: the archive lists the nine files from Task 8 Step 7 at its top level, with `manifest.json` among them. `*.zip` is already ignored by git.

- [ ] **Step 5: Update `README.md`**

Replace the whole file:

````markdown
# ehlo

Send from your own domain in Gmail, through your own Resend account.

In January 2027 Gmail removes "Send mail as" for addresses that Google does not host. ehlo is a
Chrome extension that puts it back: you pick your address in a From row in Gmail's compose
window, and ehlo sends the message through your own [Resend](https://resend.com) account.

- No server run by this project.
- No Google sign-in.
- Your Resend key stays in your browser.

**Setup guide:** [docs/setup.md](docs/setup.md)

## How it works

A content script on `mail.google.com` adds the From row. When you press Send with your own
address selected, it stops Gmail's send, reads the draft from the page, and hands it to the
extension's service worker. The service worker downloads the attachments from Gmail with your
session, assembles the message, and posts it to Resend with your key. Your Gmail address is
added as a hidden recipient so you keep a copy.

If ehlo cannot read something, it does not send and it does not fall back to your Gmail
address. It tells you what failed. Sending from Gmail instead is always a button you press.

## What leaves your browser

- The message, to `api.resend.com`, using your key.
- Nothing else. ehlo uses [InboxSDK](https://www.inboxsdk.com) to find Gmail's compose windows.
  That library reports usage to its maker; ehlo ships a rule that blocks those requests
  (`rules/block-inboxsdk.json`).

Permissions: `storage` for your settings, `scripting` to read one value from Gmail's page and
to load InboxSDK, `declarativeNetRequest` for the block rule, and access to `mail.google.com`,
`mail-attachment.googleusercontent.com` and `api.resend.com`.

## Development

```
npm install
npm run check      # typecheck, lint, format check, tests
npm run build      # unpacked extension in dist/
npm run package    # ehlo-<version>.zip
```

Load `dist/` at `chrome://extensions` with Developer mode on.

`src/gmail/` is the only code that touches Gmail's page. It is covered by unit tests with a
fake page and by [docs/manual-test.md](docs/manual-test.md), which is run against real Gmail
before each release. The design is in `docs/superpowers/specs/2026-12-11-ehlo-design.md`.

## License

MIT
````

- [ ] **Step 6: Format, check and commit**

```bash
npm run format
npm run check
git add docs/manual-test.md docs/setup.md docs/release.md scripts/package.mjs package.json README.md
git commit -m "Add the setup guide, the manual checklist and the package script

The Gmail-facing code can only be proven against real Gmail, so the
checklist is part of the release. The setup guide is what a person
losing Send mail as needs to get going on their own."
```

- [ ] **Step 7: Run the manual checklist (done by the person signed in to Gmail)**

Run every item in `docs/manual-test.md`. For each item that fails: reproduce it, write a failing unit test that captures the cause where a unit test can (a fixture with the markup seen, a fake view behaving as Gmail did), fix it under superpowers:systematic-debugging, and re-run that item. Items 8, 24 and 30 have a documented second outcome that is not a failure; record which outcome was seen.

Commit each fix on its own, with the checklist item number in the message body.

- [ ] **Step 8: Remove the spike (only after the checklist passes and the spike is removed from Chrome)**

`spike/` is untracked and git-ignored, so deleting it cannot be undone. Ask the person before running:

```bash
rm -rf spike
```

Then remove `spike/` from `.gitignore` and `.prettierignore`, and `'spike/**'` from the `ignores` list in `eslint.config.js`.

```bash
npm run format
npm run check
git add .gitignore .prettierignore eslint.config.js
git commit -m "Remove the spike's ignore entries

The throwaway probe answered its questions and is deleted."
```

In spec section 3, the words "(`spike/`, to be deleted)" become "(since deleted)". Commit that with the spec's remaining open items updated from the checklist results:

```bash
git add docs/superpowers/specs/2026-12-11-ehlo-design.md
git commit -m "Record the checklist results in the design spec"
```

---

## After this plan

Outside the repository, for the person who owns the project: create the public GitHub repository and push, register the production InboxSDK app ID, submit to the Chrome Web Store, and check the name `ehlo` against the store, domains and trademarks (spec section 11.7). Spec section 12 lists what comes later.
