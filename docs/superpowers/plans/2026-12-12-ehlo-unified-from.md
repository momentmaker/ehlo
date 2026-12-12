# ehlo Unified From (first build) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give ehlo one From control that lists Gmail's addresses and ehlo's together, tie each address to its own provider key, show who a message is being sent as next to the Send button, and offer to move the aliases Gmail already has.

**Architecture:** The single stored key becomes a list of connections, and each address points at one. A pure function turns the Gmail account, ehlo's addresses and Gmail's aliases into the list of From entries, each with a route (`gmail` or `ehlo`). The send flow keeps one selected address and syncs Gmail's own From to it. `src/gmail/` gains its own dropdown, a row placed in Gmail's recipient table, and a chip positioned from Gmail's Send button, and stops using the two InboxSDK helpers that broke the layout.

**Tech Stack:** TypeScript, Vitest with jsdom, `@inboxsdk/core` 2.2.37, Chrome Manifest V3. No new dependency and no new permission.

**Spec:** `docs/superpowers/specs/2026-12-12-ehlo-unified-from-design.md`, sections 3.1 to 3.6, 3.8, 3.9, 3.13, 4 and 8. It builds on `docs/superpowers/specs/2026-12-11-ehlo-design.md`.

## Global Constraints

- The project name is `ehlo`, always lowercase.
- Every fail-closed rule of the base spec is unchanged: no code path sends from Gmail on the user's behalf, and sending through Gmail instead is always a button the user presses.
- Keys stay in the service worker and the options page. What the content script receives about a connection is its provider's display name and whether a key is present. Nothing in `src/gmail/` touches `chrome.storage`.
- Nothing outside `src/gmail/` imports `@inboxsdk/core` or queries Gmail's DOM, except `src/background/index.ts` importing `@inboxsdk/core/background.js`.
- `src/send/` and `src/message/` do not import from `src/gmail/`.
- Text from Gmail, from Resend or from the user reaches the page only through `textContent` or `setAttribute`.
- Addresses are compared without regard to case, with `sameAddress` from `src/settings/schema.ts`.
- An account with no ehlo address sees plain Gmail: ehlo adds no control, hides nothing and never changes Gmail's own From there.
- The date after which alias notes are dropped is 1 February 2027 (UTC), in one constant.
- Out of scope here, built in the second plan: signatures, the domain check, the Gmail filter file, the redesigned options page, and changing an address's colour.
- No comments that restate what code does. Never use `--no-verify`. Never disable a test to make it pass.
- Stage files by name. Never `git add -A` or `git add .`: an untracked `.env` holding a live key sits in the repository root.
- End every commit message with the attribution line the session requires.
- Before each commit run `npm run format` and then `npm run check`; both must succeed.

Unlike the Gmail plan, the code in this plan has not been run before being written down. Where a step's output differs from what is written, treat it as the plan being wrong, fix the smallest thing that satisfies the spec, and record the ruling.

## Review Focus

1. The same address in Gmail's alias list and in ehlo, written with different letter case. It must appear once, as ehlo's. Task 2, `from-entries.test.ts`.
2. Gmail refuses a From change, for example because the alias was removed in another tab. The control must not show an address Gmail is not using. Task 4, `send-flow.test.ts`.
3. An install with the old single key is opened by the service worker and the options page at the same moment. There must be one connection afterwards, and the key must be gone from its old place. Task 1, `store.test.ts`.
4. An address whose connection was removed. The send must be refused, never sent with another connection's key. Task 1, `handle-send.test.ts`.
5. The alias list reported by a page is not what it should be: entries that are not addresses, or thousands of them. The service worker must store only well-formed entries and a bounded number. Task 5, `router.test.ts`.

## File Structure

```
src/types.ts                         Connection, ComposeIdentity, GmailAlias; Identity gains connectionId and color
src/settings/schema.ts               colours, connection helpers
src/settings/store.ts                connections, one-time conversion, aliases, dismissed nudges
src/settings/setup-link.ts           the options-page link that pre-fills an address (new)
src/providers/registry.ts            provider name to label and factory (new)
src/send/from-entries.ts             the entries of the From control and the starting selection (new)
src/send/compose-handle.ts           the interface gains Gmail's From, the cue, entries
src/send/send-flow.ts                routes, Gmail From sync, fallback label
src/send/pick-from.ts                deleted, replaced by from-entries.ts
src/gmail/from-menu.ts               the dropdown (new), replaces from-control.ts
src/gmail/from-row.ts                ehlo's row in Gmail's recipient table (new)
src/gmail/sending-chip.ts            the "as …" chip (new)
src/gmail/compose-handle.ts          uses the three above; reads and sets Gmail's From
src/gmail/inboxsdk-adapter.ts        four more InboxSDK calls
src/gmail/page-banner.ts             a banner row can carry an action
src/gmail/content.ts                 alias reporting, nudges, set-up links
src/background/                      protocol, router, handle-send, index
src/options/                         connections, per-address key, found-in-Gmail rows
docs/setup.md, docs/manual-test.md
```

---

### Task 1: Connections

**Files:**
- Modify: `src/types.ts`, `src/settings/schema.ts`, `src/settings/store.ts`, `src/testing/fixtures.ts`, `src/message/validate-draft.ts`, `src/background/handle-send.ts`, `src/background/router.ts`, `src/background/index.ts`, `src/send/send-flow.ts`, `src/options/options.html`, `src/options/options.css`, `src/options/options.ts`
- Create: `src/providers/registry.ts`
- Test: `src/providers/registry.test.ts` (new); `src/settings/schema.test.ts`, `src/settings/store.test.ts`, `src/background/handle-send.test.ts`, `src/background/router.test.ts`, `src/send/send-flow.test.ts`, `src/gmail/background-client.test.ts` (modified)

**Interfaces:**
- Consumes: the existing store, router, `handleSend`, send flow.
- Produces:
  - `type ProviderName = 'resend'`
  - `interface Connection { id: string; provider: ProviderName; label: string; apiKey: string }`
  - `Identity` gains `connectionId: string` and `color: string`
  - `interface ComposeIdentity extends Identity { providerLabel: string; ready: boolean }`
  - `interface GmailAlias { address: string; name: string }`
  - `ComposeConfig` is `{ identities: ComposeIdentity[]; settings: Settings }`; `hasApiKey` is gone
  - `ADDRESS_COLORS: readonly string[]` (eight), `LEGACY_CONNECTION_ID = 'legacy'`
  - `pickColor(used: string[]): string`
  - `createIdentity(input: IdentityInput, id: string, link: { connectionId: string; color: string }): Identity`
  - `validateConnection(input: { label: string; apiKey: string }): string | null`
  - `createConnection(input: { label: string; apiKey: string }, id: string): Connection`
  - `maskKey(apiKey: string): string`
  - store: `getConnections(): Promise<Connection[]>`, `saveConnections(connections: Connection[]): Promise<void>`; `getApiKey` and `saveApiKey` are removed
  - `PROVIDERS: Record<ProviderName, { label: string; create(fetchFn: typeof fetch): Provider }>`, `providerLabel(name: ProviderName): string`
  - `SendDeps` is `{ store: Store; providerFor(name: ProviderName): Provider; fetchAttachment(ref: AttachmentRef): Promise<OutgoingAttachment> }`
  - fixtures: `CONNECTION: Connection`, and `WORK` typed `ComposeIdentity`

- [ ] **Step 1: Write the failing tests**

`src/providers/registry.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { providerLabel, PROVIDERS } from './registry';

describe('provider registry', () => {
  it('names Resend', () => {
    expect(providerLabel('resend')).toBe('Resend');
  });

  it('builds a provider that can send', () => {
    const provider = PROVIDERS.resend.create(async () => new Response('{}'));
    expect(typeof provider.send).toBe('function');
  });
});
```

In `src/settings/schema.test.ts`, extend the import from `./schema` with `ADDRESS_COLORS`, `createConnection`, `maskKey`, `pickColor`, `validateConnection`, change the `identity` helper, and append the new tests:

```ts
function identity(overrides: Partial<Identity> = {}): Identity {
  return {
    ...createIdentity(input, 'id-1', { connectionId: 'c1', color: ADDRESS_COLORS[0] as string }),
    ...overrides,
  };
}
```

```ts
describe('createIdentity', () => {
  it('carries the connection and the colour it was given', () => {
    expect(createIdentity(input, 'id-9', { connectionId: 'c2', color: '#d93025' })).toEqual({
      id: 'id-9',
      ...input,
      isDefault: false,
      connectionId: 'c2',
      color: '#d93025',
    });
  });
});

describe('pickColor', () => {
  it('offers eight distinct colours', () => {
    expect(new Set(ADDRESS_COLORS).size).toBe(8);
  });

  it('gives the first colour nobody uses', () => {
    expect(pickColor([])).toBe(ADDRESS_COLORS[0]);
    expect(pickColor([ADDRESS_COLORS[0] as string, ADDRESS_COLORS[2] as string])).toBe(
      ADDRESS_COLORS[1],
    );
  });

  it('starts over when every colour is used', () => {
    expect(pickColor([...ADDRESS_COLORS])).toBe(ADDRESS_COLORS[0]);
    expect(pickColor([...ADDRESS_COLORS, ADDRESS_COLORS[0] as string])).toBe(ADDRESS_COLORS[1]);
  });
});

describe('connections', () => {
  it('needs a key', () => {
    expect(validateConnection({ label: 'Work', apiKey: '   ' })).toBe('Enter an API key.');
    expect(validateConnection({ label: '', apiKey: 're_abc' })).toBeNull();
  });

  it('is created for Resend, trimmed, with a label that falls back to the provider', () => {
    expect(createConnection({ label: '  ', apiKey: ' re_abc ' }, 'c1')).toEqual({
      id: 'c1',
      provider: 'resend',
      label: 'Resend',
      apiKey: 're_abc',
    });
    expect(createConnection({ label: ' Work ', apiKey: 're_abc' }, 'c2').label).toBe('Work');
  });

  it('shows only the end of a key', () => {
    expect(maskKey('re_1234567890abcd')).toBe('…abcd');
    expect(maskKey('abc')).toBe('…');
  });
});
```

In `src/settings/store.test.ts`, change the imports and the `WORK` constant at the top to:

```ts
import { describe, expect, it } from 'vitest';
import { CONNECTION, WORK } from '../testing/fixtures';
import { memoryArea } from '../testing/memory-area';
import { ADDRESS_COLORS, DEFAULT_SETTINGS, LEGACY_CONNECTION_ID } from './schema';
import { createStore, MAX_REMEMBERED_FROM, MAX_SENT_DRAFT_IDS } from './store';
```

Delete the local `const WORK = createIdentity(…);` block. Replace the test `starts with no identities, default settings and no key` and the test `saves and removes the API key` with:

```ts
  it('starts with no identities, default settings and no connections', async () => {
    const store = createStore(memoryArea());
    expect(await store.getIdentities()).toEqual([]);
    expect(await store.getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(await store.getConnections()).toEqual([]);
  });

  it('round-trips connections', async () => {
    const store = createStore(memoryArea());
    await store.saveConnections([CONNECTION]);
    expect(await store.getConnections()).toEqual([CONNECTION]);
  });
```

and append, inside the same `describe`:

```ts
  describe('an install from before connections', () => {
    const OLD_WORK = {
      id: 'id-work',
      gmailAccount: 'me@gmail.com',
      address: 'me@example.com',
      displayName: 'Me Example',
      replyTo: null,
      isDefault: false,
    };
    const OLD_SIDE = { ...OLD_WORK, id: 'id-side', address: 'side@example.com' };
    const OLD_OTHER = { ...OLD_WORK, id: 'id-other', gmailAccount: 'other@gmail.com' };

    function legacyArea() {
      return memoryArea({
        resendApiKey: 're_old_key',
        identities: [OLD_WORK, OLD_SIDE, OLD_OTHER],
      });
    }

    it('gets one connection made from the old key', async () => {
      const store = createStore(legacyArea());
      expect(await store.getConnections()).toEqual([
        { id: LEGACY_CONNECTION_ID, provider: 'resend', label: 'Resend', apiKey: 're_old_key' },
      ]);
    });

    it('points every address at that connection and gives each a colour of its account', async () => {
      const identities = await createStore(legacyArea()).getIdentities();
      expect(identities.map((identity) => identity.connectionId)).toEqual([
        LEGACY_CONNECTION_ID,
        LEGACY_CONNECTION_ID,
        LEGACY_CONNECTION_ID,
      ]);
      expect(identities.map((identity) => identity.color)).toEqual([
        ADDRESS_COLORS[0],
        ADDRESS_COLORS[1],
        ADDRESS_COLORS[0],
      ]);
    });

    it('removes the key from its old place', async () => {
      const area = legacyArea();
      await createStore(area).getConnections();
      expect((await area.get(['resendApiKey'])).resendApiKey).toBe('');
    });

    it('ends up the same when two contexts convert at once', async () => {
      const area = legacyArea();
      const [first, second] = await Promise.all([
        createStore(area).getConnections(),
        createStore(area).getConnections(),
      ]);
      expect(first).toEqual(second);
      expect(await createStore(area).getConnections()).toHaveLength(1);
    });

    it('leaves addresses without a connection when there was no key', async () => {
      const store = createStore(memoryArea({ identities: [OLD_WORK] }));
      expect((await store.getIdentities())[0]?.connectionId).toBe('');
      expect(await store.getConnections()).toEqual([]);
    });

    it('does not touch an install that already has connections', async () => {
      const store = createStore(memoryArea({ connections: [CONNECTION], identities: [WORK] }));
      expect(await store.getConnections()).toEqual([CONNECTION]);
      expect(await store.getIdentities()).toEqual([WORK]);
    });
  });
```

In `src/background/handle-send.test.ts`: add `CONNECTION` to the import from `../testing/fixtures`, and change `setup` to store a connection and to hand `handleSend` a provider lookup:

```ts
function setup() {
  const store = createStore(
    memoryArea({
      identities: [WORK],
      connections: [CONNECTION],
      settings: { undoSeconds: 5, blindCopy: true },
    }),
  );
  const send = vi.fn<Provider['send']>(async () => ({ ok: true, providerId: 're_1' }));
  const providerFor = vi.fn(() => ({ send }));
  const fetchAttachment = vi.fn<(ref: AttachmentRef) => Promise<OutgoingAttachment>>(
    async (ref) => ({
      filename: ref.filename,
      contentType: 'application/pdf',
      base64: 'AAAA',
      contentId: null,
    }),
  );
  return { store, send, providerFor, fetchAttachment, deps: { store, providerFor, fetchAttachment } };
}
```

In the first test replace `'re_key',` with `CONNECTION.apiKey,`. Replace the test `refuses to send without a stored key` with these four:

```ts
  it('refuses to send when the address has no connection', async () => {
    const { store, send, deps } = setup();
    await store.saveConnections([]);
    expect(await handleSend(payloadFor(), deps)).toMatchObject({ kind: 'not_configured' });
    expect(send).not.toHaveBeenCalled();
  });

  it('refuses to send when the connection has no key', async () => {
    const { store, send, deps } = setup();
    await store.saveConnections([{ ...CONNECTION, apiKey: '' }]);
    expect(await handleSend(payloadFor(), deps)).toMatchObject({ kind: 'not_configured' });
    expect(send).not.toHaveBeenCalled();
  });

  it("uses the key of the address's own connection", async () => {
    const { store, send, providerFor, deps } = setup();
    await store.saveConnections([{ ...CONNECTION, id: 'c0', apiKey: 're_other' }, CONNECTION]);
    await handleSend(payloadFor(), deps);
    expect(send.mock.calls[0]?.[1]).toBe(CONNECTION.apiKey);
    expect(providerFor).toHaveBeenCalledWith('resend');
  });

  it("never falls back to another connection's key", async () => {
    const { store, send, deps } = setup();
    await store.saveConnections([{ ...CONNECTION, id: 'c0', apiKey: 're_other' }]);
    expect(await handleSend(payloadFor(), deps)).toMatchObject({ kind: 'not_configured' });
    expect(send).not.toHaveBeenCalled();
  });
```

In `src/background/router.test.ts`: add `CONNECTION` to the fixtures import, change the store in `setup` to

```ts
  const store = createStore(
    memoryArea({
      identities: [WORK, OTHER],
      connections: [{ ...CONNECTION, apiKey: 're_secret_key' }],
    }),
  );
```

remove the line `hasApiKey: true,` from the expected config of the first test, and add:

```ts
  it('marks an address whose connection has no key as not ready', async () => {
    const { store, route } = setup();
    await store.saveConnections([{ ...CONNECTION, apiKey: '' }]);
    const config = (await route({
      type: 'ehlo/get-compose-config',
      gmailAccount: GMAIL,
    })) as ComposeConfig;
    expect(config.identities.map((identity) => identity.ready)).toEqual([false]);
  });

  it('marks an address whose connection is gone as not ready, with no provider name', async () => {
    const { store, route } = setup();
    await store.saveConnections([]);
    const config = (await route({
      type: 'ehlo/get-compose-config',
      gmailAccount: GMAIL,
    })) as ComposeConfig;
    expect(config.identities[0]).toMatchObject({ ready: false, providerLabel: '' });
  });
```

with `ComposeConfig` added to that file's type import from `../types`.

In `src/send/send-flow.test.ts`: remove `hasApiKey: true,` from `DEFAULT_CONFIG`; replace the test `stops when no Resend key is configured` and the test `picks up a Resend key added after the window opened` with:

```ts
  it('stops when the address has no key', async () => {
    const { compose, countdown } = await sendAsWork({
      config: { identities: [{ ...WORK, ready: false }] },
    });
    expect(compose.state.error?.message).toContain('no API key');
    expect(countdown.started).toHaveLength(0);
  });
```

```ts
  it('picks up a key added after the window opened', async () => {
    let loads = 0;
    const { compose, countdown } = await sendAsWork({
      loadConfig: async () => {
        loads += 1;
        return { ...DEFAULT_CONFIG, identities: [{ ...WORK, ready: loads > 1 }] };
      },
    });
    expect(compose.state.error).toBeNull();
    expect(countdown.started).toHaveLength(1);
  });
```

In `src/gmail/background-client.test.ts` remove `hasApiKey: true` from the config object of the first test.

In `src/send/failure-text.test.ts`, change the text expected for `not_configured` to `"This address or its key is no longer set up in ehlo's options."` (spec 3.13: a connection need not be Resend's).

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/providers src/settings src/background src/send`
Expected: FAIL. The `not_configured` text differs, `./registry` cannot be resolved, `ADDRESS_COLORS` and the other new names are not exported, `CONNECTION` is not exported by the fixtures, and `getConnections` is not a function.

- [ ] **Step 3: Implement the types, the fixtures and the schema**

In `src/types.ts`, replace the `Identity` interface and the `ComposeConfig` interface, and add the new types:

```ts
export type ProviderName = 'resend';

export interface Connection {
  id: string;
  provider: ProviderName;
  label: string;
  apiKey: string;
}

export interface Identity {
  id: string;
  gmailAccount: string;
  address: string;
  displayName: string;
  replyTo: string | null;
  isDefault: boolean;
  connectionId: string;
  color: string;
}

export interface ComposeIdentity extends Identity {
  providerLabel: string;
  ready: boolean;
}

export interface GmailAlias {
  address: string;
  name: string;
}
```

```ts
export interface ComposeConfig {
  identities: ComposeIdentity[];
  settings: Settings;
}
```

`src/testing/fixtures.ts`, the whole file:

```ts
import type { ComposeIdentity, Connection, Draft } from '../types';

export const GMAIL = 'me@gmail.com';

export const CONNECTION: Connection = {
  id: 'c1',
  provider: 'resend',
  label: 'Resend',
  apiKey: 're_test_key',
};

export const WORK: ComposeIdentity = {
  id: 'id-work',
  gmailAccount: GMAIL,
  address: 'me@example.com',
  displayName: 'Me Example',
  replyTo: null,
  isDefault: false,
  connectionId: CONNECTION.id,
  color: '#1a73e8',
  providerLabel: 'Resend',
  ready: true,
};

export function draftWith(overrides: Partial<Draft> = {}): Draft {
  return {
    draftId: 'r1',
    to: [{ name: 'Bob', address: 'bob@example.org' }],
    cc: [],
    bcc: [],
    subject: 'Hello',
    bodyHtml: '<div>Hi Bob</div>',
    quotedHtml: '',
    inlineImages: [],
    attachments: [],
    pendingUploads: 0,
    ...overrides,
  };
}
```

In `src/settings/schema.ts`: change the type import to `import type { Connection, Identity, Settings } from '../types';`, add after `MAX_UNDO_SECONDS`:

```ts
export const ADDRESS_COLORS = [
  '#1a73e8',
  '#d93025',
  '#188038',
  '#e37400',
  '#9334e6',
  '#12b5cb',
  '#e52592',
  '#795548',
] as const;
export const LEGACY_CONNECTION_ID = 'legacy';

export interface ConnectionInput {
  label: string;
  apiKey: string;
}

export function pickColor(used: string[]): string {
  const free = ADDRESS_COLORS.find((color) => !used.includes(color));
  return free ?? (ADDRESS_COLORS[used.length % ADDRESS_COLORS.length] as string);
}

export function validateConnection(input: ConnectionInput): string | null {
  return input.apiKey.trim() === '' ? 'Enter an API key.' : null;
}

export function createConnection(input: ConnectionInput, id: string): Connection {
  return {
    id,
    provider: 'resend',
    label: input.label.trim() || 'Resend',
    apiKey: input.apiKey.trim(),
  };
}

export function maskKey(apiKey: string): string {
  return apiKey.length > 4 ? `…${apiKey.slice(-4)}` : '…';
}
```

and replace `createIdentity`:

```ts
export function createIdentity(
  input: IdentityInput,
  id: string,
  link: { connectionId: string; color: string },
): Identity {
  return { id, ...input, isDefault: false, ...link };
}
```

- [ ] **Step 4: Implement the store, the registry, the send path and the config**

In `src/settings/store.ts`: change the imports to

```ts
import type { Connection, Identity, Settings } from '../types';
import { LEGACY_CONNECTION_ID, normalizeSettings, pickColor, sameAddress } from './schema';
```

add inside `createStore`, before `sentDraftIds`:

```ts
  let conversion: Promise<void> | null = null;

  async function convertLegacyData(): Promise<void> {
    const stored = await area.get(['resendApiKey', 'connections', 'identities']);
    const legacyKey = typeof stored.resendApiKey === 'string' ? stored.resendApiKey : '';
    const connections = Array.isArray(stored.connections)
      ? (stored.connections as Connection[])
      : [];
    const identities = Array.isArray(stored.identities)
      ? (stored.identities as (Omit<Identity, 'connectionId' | 'color'> & Partial<Identity>)[])
      : [];
    const incomplete = identities.some(
      (identity) => identity.connectionId === undefined || identity.color === undefined,
    );
    if (legacyKey === '' && !incomplete) return;

    const converted: Connection[] =
      legacyKey !== '' && connections.length === 0
        ? [{ id: LEGACY_CONNECTION_ID, provider: 'resend', label: 'Resend', apiKey: legacyKey }]
        : connections;
    const fallbackConnection = converted[0]?.id ?? '';

    const completed: Identity[] = [];
    for (const identity of identities) {
      const usedInAccount = completed
        .filter((other) => sameAddress(other.gmailAccount, identity.gmailAccount))
        .map((other) => other.color);
      completed.push({
        ...identity,
        connectionId: identity.connectionId ?? fallbackConnection,
        color: identity.color ?? pickColor(usedInAccount),
      });
    }

    await area.set({ connections: converted, identities: completed, resendApiKey: '' });
  }

  function converted(): Promise<void> {
    conversion ??= convertLegacyData();
    return conversion;
  }
```

replace `getIdentities` and the two key methods:

```ts
    async getIdentities(): Promise<Identity[]> {
      await converted();
      const stored = await read('identities');
      return Array.isArray(stored) ? (stored as Identity[]) : [];
    },
```

```ts
    async getConnections(): Promise<Connection[]> {
      await converted();
      const stored = await read('connections');
      return Array.isArray(stored) ? (stored as Connection[]) : [];
    },

    saveConnections(connections: Connection[]): Promise<void> {
      return area.set({ connections });
    },
```

`getApiKey` and `saveApiKey` are deleted.

`src/providers/registry.ts`:

```ts
import type { ProviderName } from '../types';
import type { Provider } from './provider';
import { createResendProvider } from './resend';

export interface ProviderEntry {
  label: string;
  create(fetchFn: typeof fetch): Provider;
}

export const PROVIDERS: Record<ProviderName, ProviderEntry> = {
  resend: { label: 'Resend', create: createResendProvider },
};

export function providerLabel(name: ProviderName): string {
  return PROVIDERS[name].label;
}
```

In `src/background/handle-send.ts`: add `ProviderName` to the type import from `../types`, replace `SendDeps` and the start of `handleSend` down to the `not_configured` return, and replace the provider call near the end:

```ts
export interface SendDeps {
  store: Store;
  providerFor(name: ProviderName): Provider;
  fetchAttachment(ref: AttachmentRef): Promise<OutgoingAttachment>;
}

export async function handleSend(payload: SendPayload, deps: SendDeps): Promise<SendResult> {
  const [identities, connections, settings] = await Promise.all([
    deps.store.getIdentities(),
    deps.store.getConnections(),
    deps.store.getSettings(),
  ]);
  const identity = identities.find(
    (candidate) =>
      candidate.id === payload.identityId &&
      sameAddress(candidate.gmailAccount, payload.gmailAccount),
  );
  const connection = identity
    ? connections.find((candidate) => candidate.id === identity.connectionId)
    : undefined;
  if (!identity || !connection || connection.apiKey === '') {
    return { ok: false, kind: 'not_configured', detail: '' };
  }
```

```ts
  const result = await deps
    .providerFor(connection.provider)
    .send(message, connection.apiKey, payload.idempotencyKey);
```

In `src/background/router.ts`: add `import { providerLabel } from '../providers/registry';` and replace the `'ehlo/get-compose-config'` case:

```ts
      case 'ehlo/get-compose-config': {
        const [identities, connections, settings] = await Promise.all([
          deps.store.getIdentities(),
          deps.store.getConnections(),
          deps.store.getSettings(),
        ]);
        const config: ComposeConfig = {
          identities: identities
            .filter((identity) => sameAddress(identity.gmailAccount, request.gmailAccount))
            .map((identity) => {
              const connection = connections.find(
                (candidate) => candidate.id === identity.connectionId,
              );
              return {
                ...identity,
                providerLabel: connection ? providerLabel(connection.provider) : '',
                ready: connection !== undefined && connection.apiKey !== '',
              };
            }),
          settings,
        };
        return config;
      }
```

In `src/background/index.ts`: replace the `createResendProvider` import with `import { PROVIDERS } from '../providers/registry';`, and replace the `provider` constant and the `send` line:

```ts
const fetchFromWorker: typeof fetch = (input, init) => fetch(input, init);
const fetchAttachment = createAttachmentFetcher(fetchFromWorker);
const route = createRouter({
  store,
  send: (payload) =>
    handleSend(payload, {
      store,
      providerFor: (name) => PROVIDERS[name].create(fetchFromWorker),
      fetchAttachment,
    }),
  readIk,
});
```

In `src/message/validate-draft.ts`, replace the `no_api_key` message:

```ts
      message: "This address has no API key in ehlo's options yet. Add one before sending.",
```

In `src/send/send-flow.ts`: remove the line `hasApiKey: false,` from `NO_IDENTITIES`, and in `prepare` replace `hasApiKey: config.hasApiKey,` with:

```ts
      hasApiKey: config.identities.some((current) => current.id === identity.id && current.ready),
```

In `src/send/failure-text.ts`, replace the `not_configured` text:

```ts
      return "This address or its key is no longer set up in ehlo's options.";
```

and make the same change to the `not_configured` row of the table in section 7 of `docs/superpowers/specs/2026-12-11-ehlo-design.md`.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/providers src/settings src/background src/send/send-flow.test.ts src/gmail/background-client.test.ts`
Expected: PASS.

Run: `npm run typecheck`
Expected: errors only in `src/options/options.ts` (it still calls `getApiKey`, `saveApiKey` and the old `createIdentity`). Step 6 fixes them.

- [ ] **Step 6: Rework the options page for connections**

This is the smallest change that keeps the page working. The second plan redesigns it.

`src/options/options.html`, replace the first two `<section>` elements (the key section and the addresses section) with:

```html
      <section>
        <h2>Connections</h2>
        <p>
          A connection is a Resend API key. Create each key with "Sending access" limited to one
          domain. Keys are stored only in this browser.
        </p>
        <ul id="connection-list"></ul>
        <form id="connection-form">
          <label>
            Label (optional)
            <input id="connection-label" type="text" placeholder="yourdomain.com" />
          </label>
          <label>
            API key
            <input id="connection-key" type="password" autocomplete="off" placeholder="re_..." />
          </label>
          <button type="submit">Add connection</button>
        </form>
        <p id="connection-error" class="status" role="alert"></p>
      </section>

      <section>
        <h2>Sending addresses</h2>
        <ul id="identity-list"></ul>
        <form id="identity-form">
          <label>
            Gmail account
            <input id="identity-gmail" type="email" required placeholder="you@gmail.com" />
          </label>
          <label>
            Send as
            <input id="identity-address" type="email" required placeholder="you@yourdomain.com" />
          </label>
          <label>
            Display name
            <input id="identity-name" type="text" required />
          </label>
          <label>
            Reply-to (optional)
            <input id="identity-reply-to" type="email" />
          </label>
          <label>
            Send through
            <select id="identity-connection"></select>
          </label>
          <button type="submit">Add address</button>
        </form>
        <p id="identity-error" class="status" role="alert"></p>
      </section>
```

`src/options/options.css`, append:

```css
select {
  width: 338px;
  padding: 6px 8px;
  font: inherit;
}

.dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
```

`src/options/options.ts`, the whole file:

```ts
import { buildTestMessage } from '../message/test-message';
import { PROVIDERS, providerLabel } from '../providers/registry';
import { describeFailure } from '../send/failure-text';
import { chromeLocalArea } from '../settings/chrome-area';
import {
  createConnection,
  createIdentity,
  markDefault,
  maskKey,
  pickColor,
  sameAddress,
  validateConnection,
  validateIdentity,
} from '../settings/schema';
import { createStore } from '../settings/store';
import type { Identity } from '../types';

const store = createStore(chromeLocalArea);

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`options.html is missing #${id}`);
  return found as T;
}

function trimmedValue(id: string): string {
  return element<HTMLInputElement>(id).value.trim();
}

function button(label: string, onClick: () => Promise<void>): HTMLButtonElement {
  const created = document.createElement('button');
  created.type = 'button';
  created.textContent = label;
  created.addEventListener('click', () => void onClick());
  return created;
}

function text(tag: string, content: string, className = ''): HTMLElement {
  const created = document.createElement(tag);
  created.textContent = content;
  created.className = className;
  return created;
}

async function sendTest(identity: Identity, status: HTMLElement): Promise<void> {
  const connections = await store.getConnections();
  const connection = connections.find((candidate) => candidate.id === identity.connectionId);
  if (!connection || connection.apiKey === '') {
    status.textContent = 'This address has no API key. Add a connection and choose it.';
    return;
  }
  status.textContent = 'Sending…';
  const provider = PROVIDERS[connection.provider].create((input, init) => fetch(input, init));
  const result = await provider.send(
    buildTestMessage(identity),
    connection.apiKey,
    crypto.randomUUID(),
  );
  status.textContent = result.ok
    ? `Sent. Check ${identity.gmailAccount}.`
    : describeFailure(result, identity);
}

async function renderConnections(): Promise<void> {
  const [connections, identities] = await Promise.all([
    store.getConnections(),
    store.getIdentities(),
  ]);

  const items = connections.map((connection) => {
    const item = document.createElement('li');
    const inUse = identities.some((identity) => identity.connectionId === connection.id);
    item.append(
      text(
        'span',
        `${connection.label} · ${providerLabel(connection.provider)} · key ${maskKey(connection.apiKey)}`,
      ),
      button('Remove', async () => {
        if (inUse) {
          element('connection-error').textContent =
            'An address still sends through this connection. Remove or change that address first.';
          return;
        }
        const current = await store.getConnections();
        await store.saveConnections(current.filter((entry) => entry.id !== connection.id));
        element('connection-error').textContent = '';
        await renderConnections();
      }),
    );
    return item;
  });
  element('connection-list').replaceChildren(...items);

  const choices = connections.map((connection) => {
    const option = document.createElement('option');
    option.value = connection.id;
    option.textContent = `${connection.label} (${maskKey(connection.apiKey)})`;
    return option;
  });
  element('identity-connection').replaceChildren(...choices);
}

async function renderIdentities(): Promise<void> {
  const [identities, connections] = await Promise.all([
    store.getIdentities(),
    store.getConnections(),
  ]);
  const items = identities.map((identity) => {
    const item = document.createElement('li');
    const dot = text('span', '', 'dot');
    dot.style.background = identity.color;
    const marker = identity.isDefault ? ' (default)' : '';
    const connection = connections.find((candidate) => candidate.id === identity.connectionId);
    const through = connection ? ` · through ${connection.label}` : ' · no connection';
    const summary = text(
      'span',
      `${identity.displayName} <${identity.address}> for ${identity.gmailAccount}${marker}${through}`,
    );
    const status = text('span', '', 'status');

    item.append(
      dot,
      summary,
      button(identity.isDefault ? 'Unset default' : 'Make default', async () => {
        const current = await store.getIdentities();
        await store.saveIdentities(markDefault(current, identity.id, !identity.isDefault));
        await renderIdentities();
      }),
      button('Send test message', () => sendTest(identity, status)),
      button('Remove', async () => {
        const current = await store.getIdentities();
        await store.saveIdentities(current.filter((entry) => entry.id !== identity.id));
        await renderIdentities();
        await renderConnections();
      }),
      status,
    );
    return item;
  });
  element('identity-list').replaceChildren(...items);
}

async function renderSettings(): Promise<void> {
  const settings = await store.getSettings();
  element<HTMLInputElement>('settings-undo').value = String(settings.undoSeconds);
  element<HTMLInputElement>('settings-blind-copy').checked = settings.blindCopy;
}

async function addConnection(): Promise<void> {
  const input = { label: trimmedValue('connection-label'), apiKey: trimmedValue('connection-key') };
  const problem = validateConnection(input);
  element('connection-error').textContent = problem ?? '';
  if (problem !== null) return;

  const existing = await store.getConnections();
  await store.saveConnections([...existing, createConnection(input, crypto.randomUUID())]);
  element<HTMLFormElement>('connection-form').reset();
  await renderConnections();
  await renderIdentities();
}

async function addIdentity(): Promise<void> {
  const replyTo = trimmedValue('identity-reply-to');
  const input = {
    gmailAccount: trimmedValue('identity-gmail').toLowerCase(),
    address: trimmedValue('identity-address'),
    displayName: trimmedValue('identity-name'),
    replyTo: replyTo === '' ? null : replyTo,
  };
  const connectionId = element<HTMLSelectElement>('identity-connection').value;
  const existing = await store.getIdentities();
  const problem =
    validateIdentity(input, existing) ??
    (connectionId === '' ? 'Add a connection first, then choose it under "Send through".' : null);
  element('identity-error').textContent = problem ?? '';
  if (problem !== null) return;

  const colorsInAccount = existing
    .filter((identity) => sameAddress(identity.gmailAccount, input.gmailAccount))
    .map((identity) => identity.color);
  const created = createIdentity(input, crypto.randomUUID(), {
    connectionId,
    color: pickColor(colorsInAccount),
  });
  await store.saveIdentities([...existing, created]);
  element<HTMLFormElement>('identity-form').reset();
  await renderIdentities();
  await renderConnections();
}

async function saveSettings(): Promise<void> {
  await store.saveSettings({
    undoSeconds: Number(element<HTMLInputElement>('settings-undo').value),
    blindCopy: element<HTMLInputElement>('settings-blind-copy').checked,
  });
  await renderSettings();
  element('settings-status').textContent = 'Saved.';
}

function onSubmit(formId: string, handler: () => Promise<void>): void {
  element<HTMLFormElement>(formId).addEventListener('submit', (event) => {
    event.preventDefault();
    void handler();
  });
}

onSubmit('connection-form', addConnection);
onSubmit('identity-form', addIdentity);
onSubmit('settings-form', saveSettings);

void Promise.all([renderConnections(), renderIdentities(), renderSettings()]);
```

- [ ] **Step 7: Format, check, build and commit**

```bash
npm run format
npm run check
npm run build
```

Expected: all pass.

```bash
git add src/types.ts src/settings/schema.ts src/settings/schema.test.ts src/settings/store.ts src/settings/store.test.ts src/testing/fixtures.ts src/providers/registry.ts src/providers/registry.test.ts src/message/validate-draft.ts src/send/failure-text.ts src/send/failure-text.test.ts docs/superpowers/specs/2026-12-11-ehlo-design.md src/background/handle-send.ts src/background/handle-send.test.ts src/background/router.ts src/background/router.test.ts src/background/index.ts src/send/send-flow.ts src/send/send-flow.test.ts src/gmail/background-client.test.ts src/options/options.html src/options/options.css src/options/options.ts
git commit -m "Tie each address to its own provider key

The setup guide tells people to create a key limited to one domain,
so anyone with two domains needs two keys. The single stored key
becomes a list of connections and each address points at one. An
existing install is converted once, the same way whichever context
gets there first, and the key is removed from its old place. A send
is refused when the address's own connection is missing or empty, and
never uses another connection's key."
```

---

### Task 2: The entries of the From control

**Files:**
- Create: `src/send/from-entries.ts`
- Test: `src/send/from-entries.test.ts`

**Interfaces:**
- Consumes: `sameAddress`; `ComposeIdentity`, `GmailAlias` from Task 1.
- Produces:
  - `SEND_AS_CUTOFF: number` (1 February 2027 UTC, in milliseconds)
  - `interface FromEntry { address: string; name: string; route: 'gmail' | 'ehlo'; color: string | null; marker: string; offersSetup: boolean }`
  - `entryLabel(entry: { name: string; address: string }): string`
  - `isGoogleMailbox(address: string): boolean`
  - `aliasesAwaitingSetup(input: { gmailAccount: string; addresses: string[]; gmailAliases: GmailAlias[]; now: number }): GmailAlias[]`
  - `buildFromEntries(input: { gmailAccount: string; identities: ComposeIdentity[]; gmailAliases: GmailAlias[]; now: number }): FromEntry[]`
  - `findEntry(entries: FromEntry[], address: string | null): FromEntry | undefined`
  - `pickStartingAddress(input: { entries: FromEntry[]; identities: ComposeIdentity[]; gmailAccount: string; originalRecipients: string[]; gmailFrom: string }): string`

- [ ] **Step 1: Write the failing test**

`src/send/from-entries.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { GMAIL, WORK } from '../testing/fixtures';
import type { GmailAlias } from '../types';
import {
  aliasesAwaitingSetup,
  buildFromEntries,
  entryLabel,
  findEntry,
  isGoogleMailbox,
  pickStartingAddress,
  SEND_AS_CUTOFF,
} from './from-entries';

const BEFORE = Date.UTC(2026, 11, 12);
const AFTER = SEND_AS_CUTOFF;
const SIDE = { ...WORK, id: 'id-side', address: 'side@example.com', displayName: 'Side', color: '#d93025' };

const ME_IN_GMAIL: GmailAlias = { address: GMAIL, name: 'Me' };
const WORK_IN_GMAIL: GmailAlias = { address: 'ME@Example.com', name: 'Me Example' };
const OLD_ALIAS: GmailAlias = { address: 'old@elsewhere.org', name: 'Me Old' };
const SECOND_GMAIL: GmailAlias = { address: 'me.too@googlemail.com', name: 'Me Too' };

function entries(gmailAliases: GmailAlias[], now = BEFORE, identities = [WORK]) {
  return buildFromEntries({ gmailAccount: GMAIL, identities, gmailAliases, now });
}

describe('entryLabel', () => {
  it('shows the name and the address, or the address alone', () => {
    expect(entryLabel({ name: 'Me', address: GMAIL })).toBe('Me <me@gmail.com>');
    expect(entryLabel({ name: '', address: GMAIL })).toBe(GMAIL);
  });
});

describe('isGoogleMailbox', () => {
  it.each(['a@gmail.com', 'a@GoogleMail.com'])('is true for %s', (address) => {
    expect(isGoogleMailbox(address)).toBe(true);
  });

  it.each(['a@example.com', 'a@notgmail.com', 'a@gmail.com.evil.example'])(
    'is false for %s',
    (address) => {
      expect(isGoogleMailbox(address)).toBe(false);
    },
  );
});

describe('buildFromEntries', () => {
  it('lists the Gmail address, then ehlo addresses, then the other Gmail aliases', () => {
    const built = entries([ME_IN_GMAIL, OLD_ALIAS], BEFORE, [WORK, SIDE]);
    expect(built.map((entry) => entry.address)).toEqual([
      GMAIL,
      WORK.address,
      SIDE.address,
      OLD_ALIAS.address,
    ]);
  });

  it('marks the Gmail address as sent by Gmail, with the name Gmail has for it', () => {
    expect(entries([ME_IN_GMAIL])[0]).toEqual({
      address: GMAIL,
      name: 'Me',
      route: 'gmail',
      color: null,
      marker: 'Gmail',
      offersSetup: false,
    });
  });

  it('lists the Gmail address even when Gmail offers no alias list', () => {
    expect(entries([])[0]).toMatchObject({ address: GMAIL, name: '', route: 'gmail' });
  });

  it('marks an ehlo address with its colour and its provider', () => {
    expect(entries([ME_IN_GMAIL])[1]).toEqual({
      address: WORK.address,
      name: 'Me Example',
      route: 'ehlo',
      color: WORK.color,
      marker: 'ehlo · Resend',
      offersSetup: false,
    });
  });

  it('says so when an ehlo address has no key', () => {
    const built = entries([], BEFORE, [{ ...WORK, providerLabel: '', ready: false }]);
    expect(built[1]?.marker).toBe('ehlo · no key');
  });

  it('shows an address that is in both lists once, as ehlo’s, whatever its letter case', () => {
    const built = entries([ME_IN_GMAIL, WORK_IN_GMAIL]);
    expect(built.map((entry) => entry.address)).toEqual([GMAIL, WORK.address]);
    expect(built[1]?.route).toBe('ehlo');
  });

  it('warns that an alias on another domain may end, and offers to set it up', () => {
    expect(entries([ME_IN_GMAIL, OLD_ALIAS])[2]).toEqual({
      address: OLD_ALIAS.address,
      name: 'Me Old',
      route: 'gmail',
      color: null,
      marker: 'Gmail · may end Jan 2027',
      offersSetup: true,
    });
  });

  it('drops the warning and the offer from 1 February 2027', () => {
    expect(entries([ME_IN_GMAIL, OLD_ALIAS], AFTER)[2]).toMatchObject({
      marker: 'Gmail',
      offersSetup: false,
    });
    expect(entries([ME_IN_GMAIL, OLD_ALIAS], AFTER - 1)[2]?.offersSetup).toBe(true);
  });

  it('never warns about an alias Google hosts', () => {
    expect(entries([ME_IN_GMAIL, SECOND_GMAIL])[2]).toMatchObject({
      marker: 'Gmail',
      offersSetup: false,
    });
  });
});

describe('aliasesAwaitingSetup', () => {
  it('returns the aliases on other domains that ehlo does not have yet', () => {
    expect(
      aliasesAwaitingSetup({
        gmailAccount: GMAIL,
        addresses: [WORK.address],
        gmailAliases: [ME_IN_GMAIL, WORK_IN_GMAIL, OLD_ALIAS, SECOND_GMAIL],
        now: BEFORE,
      }),
    ).toEqual([OLD_ALIAS]);
  });

  it('returns none once the cutoff has passed', () => {
    expect(
      aliasesAwaitingSetup({
        gmailAccount: GMAIL,
        addresses: [],
        gmailAliases: [OLD_ALIAS],
        now: AFTER,
      }),
    ).toEqual([]);
  });
});

describe('findEntry', () => {
  it('finds an entry whatever the letter case, and nothing for null', () => {
    const built = entries([ME_IN_GMAIL]);
    expect(findEntry(built, 'ME@EXAMPLE.COM')?.address).toBe(WORK.address);
    expect(findEntry(built, null)).toBeUndefined();
    expect(findEntry(built, 'nobody@example.com')).toBeUndefined();
  });
});

describe('pickStartingAddress', () => {
  function pick(
    overrides: Partial<Parameters<typeof pickStartingAddress>[0]> & { aliases?: GmailAlias[] } = {},
  ) {
    const identities = overrides.identities ?? [WORK];
    return pickStartingAddress({
      entries: entries(overrides.aliases ?? [ME_IN_GMAIL, OLD_ALIAS], BEFORE, identities),
      identities,
      gmailAccount: GMAIL,
      originalRecipients: [],
      gmailFrom: GMAIL,
      ...overrides,
    });
  }

  it('is the Gmail address when nothing else applies', () => {
    expect(pick()).toBe(GMAIL);
  });

  it('is the default ehlo address', () => {
    expect(pick({ identities: [{ ...WORK, isDefault: true }] })).toBe(WORK.address);
  });

  it('is what Gmail itself selected, ahead of the default', () => {
    expect(
      pick({
        identities: [{ ...WORK, isDefault: true }],
        gmailFrom: OLD_ALIAS.address,
      }),
    ).toBe(OLD_ALIAS.address);
  });

  it('is the ehlo entry when Gmail selected an alias that ehlo also has', () => {
    expect(pick({ aliases: [ME_IN_GMAIL, WORK_IN_GMAIL], gmailFrom: 'ME@Example.com' })).toBe(
      WORK.address,
    );
  });

  it('is the ehlo address the conversation was sent to, ahead of what Gmail selected', () => {
    expect(
      pick({ originalRecipients: ['Me@Example.com'], gmailFrom: OLD_ALIAS.address }),
    ).toBe(WORK.address);
  });

  it('ignores a Gmail selection that is not in the list', () => {
    expect(pick({ gmailFrom: 'gone@elsewhere.org' })).toBe(GMAIL);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/send/from-entries.test.ts`
Expected: FAIL, `./from-entries` cannot be resolved.

- [ ] **Step 3: Implement `src/send/from-entries.ts`**

```ts
import { sameAddress } from '../settings/schema';
import type { ComposeIdentity, GmailAlias } from '../types';

export const SEND_AS_CUTOFF = Date.UTC(2027, 1, 1);

const GOOGLE_MAIL_DOMAINS = ['gmail.com', 'googlemail.com'];

export interface FromEntry {
  address: string;
  name: string;
  route: 'gmail' | 'ehlo';
  color: string | null;
  marker: string;
  offersSetup: boolean;
}

export function entryLabel(entry: { name: string; address: string }): string {
  return entry.name === '' ? entry.address : `${entry.name} <${entry.address}>`;
}

export function isGoogleMailbox(address: string): boolean {
  const domain = address.slice(address.lastIndexOf('@') + 1).toLowerCase();
  return GOOGLE_MAIL_DOMAINS.includes(domain);
}

export function aliasesAwaitingSetup(input: {
  gmailAccount: string;
  addresses: string[];
  gmailAliases: GmailAlias[];
  now: number;
}): GmailAlias[] {
  if (input.now >= SEND_AS_CUTOFF) return [];
  return input.gmailAliases.filter(
    (alias) =>
      !isGoogleMailbox(alias.address) &&
      !sameAddress(alias.address, input.gmailAccount) &&
      !input.addresses.some((address) => sameAddress(address, alias.address)),
  );
}

export function buildFromEntries(input: {
  gmailAccount: string;
  identities: ComposeIdentity[];
  gmailAliases: GmailAlias[];
  now: number;
}): FromEntry[] {
  const { gmailAccount, identities, gmailAliases } = input;
  const addresses = identities.map((identity) => identity.address);
  const awaiting = aliasesAwaitingSetup({ gmailAccount, addresses, gmailAliases, now: input.now });

  const own: FromEntry = {
    address: gmailAccount,
    name: gmailAliases.find((alias) => sameAddress(alias.address, gmailAccount))?.name ?? '',
    route: 'gmail',
    color: null,
    marker: 'Gmail',
    offersSetup: false,
  };

  const ehlo: FromEntry[] = identities.map((identity) => ({
    address: identity.address,
    name: identity.displayName,
    route: 'ehlo',
    color: identity.color,
    marker: identity.providerLabel === '' ? 'ehlo · no key' : `ehlo · ${identity.providerLabel}`,
    offersSetup: false,
  }));

  const others: FromEntry[] = gmailAliases
    .filter(
      (alias) =>
        !sameAddress(alias.address, gmailAccount) &&
        !addresses.some((address) => sameAddress(address, alias.address)),
    )
    .map((alias) => {
      const mayEnd = awaiting.includes(alias);
      return {
        address: alias.address,
        name: alias.name,
        route: 'gmail',
        color: null,
        marker: mayEnd ? 'Gmail · may end Jan 2027' : 'Gmail',
        offersSetup: mayEnd,
      };
    });

  return [own, ...ehlo, ...others];
}

export function findEntry(entries: FromEntry[], address: string | null): FromEntry | undefined {
  if (address === null) return undefined;
  return entries.find((entry) => sameAddress(entry.address, address));
}

export function pickStartingAddress(input: {
  entries: FromEntry[];
  identities: ComposeIdentity[];
  gmailAccount: string;
  originalRecipients: string[];
  gmailFrom: string;
}): string {
  const { entries, identities, gmailAccount } = input;

  const addressed = entries.find(
    (entry) =>
      entry.route === 'ehlo' &&
      input.originalRecipients.some((recipient) => sameAddress(recipient, entry.address)),
  );
  if (addressed) return addressed.address;

  if (!sameAddress(input.gmailFrom, gmailAccount)) {
    const chosenByGmail = findEntry(entries, input.gmailFrom);
    if (chosenByGmail) return chosenByGmail.address;
  }

  const fallback = identities.find((identity) => identity.isDefault);
  return fallback ? fallback.address : gmailAccount;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/send/from-entries.test.ts`
Expected: PASS, 24 tests.

- [ ] **Step 5: Format, check and commit**

```bash
npm run format
npm run check
git add src/send/from-entries.ts src/send/from-entries.test.ts
git commit -m "Build the list of From entries from Gmail's aliases and ehlo's addresses

Until January every user has the same address in both places. One
function decides what the single From control lists, how each entry is
sent, and which aliases to warn about. Google only removes aliases it
does not host and ehlo cannot tell which those are, so the warning
says 'may end', is never shown for gmail.com addresses, and is dropped
after the removal date."
```

---

### Task 3: The dropdown, the row and the chip

**Files:**
- Create: `src/gmail/from-menu.ts`, `src/gmail/from-row.ts`, `src/gmail/sending-chip.ts`
- Modify: `src/send/compose-handle.ts` (one new exported type), `src/gmail/content.css`
- Test: `src/gmail/from-menu.test.ts`, `src/gmail/from-row.test.ts`, `src/gmail/sending-chip.test.ts`

**Interfaces:**
- Consumes: `FromEntry`, `entryLabel` from Task 2.
- Produces:
  - in `src/send/compose-handle.ts`: `interface SendingAsCue { address: string; name: string; via: string; color: string }` and `interface FromHandlers { onChange(address: string): void; onSetup(address: string): void }`
  - `interface FromMenu { element: HTMLElement; update(entries: FromEntry[], selected: string, handlers: FromHandlers): void; close(): void }`
  - `createFromMenu(doc: Document): FromMenu`
  - `findGmailFromRow(compose: Element): HTMLTableRowElement | null`
  - `placeFromRow(compose: Element, content: HTMLElement): (() => void) | null` — returns a remover, or null when Gmail's recipient table is not found
  - `interface SendingChip { show(cue: SendingAsCue): void; hide(): void }`
  - `createSendingChip(host: HTMLElement): SendingChip`
  - CSS classes `ehlo-from-button`, `ehlo-from-text`, `ehlo-from-caret`, `ehlo-from-list`, `ehlo-from-option`, `ehlo-from-active`, `ehlo-dot`, `ehlo-pill`, `ehlo-pill-gmail`, `ehlo-pill-ehlo`, `ehlo-pill-ending`, `ehlo-setup`, `ehlo-from-row`, `ehlo-compose`, `ehlo-chip`, `ehlo-chip-host`

Facts from the probe (spec section 8) that the fixtures copy:

- Gmail's From row is `<tr class="bzf zm">` in the table with class `GS`, holding `<td class="ok az4"><label class="gO zl">From</label></td>` and `<td class="az3">` with a `div[role="button"][aria-haspopup="true"]`.
- Gmail's Send button is matched by the selector InboxSDK uses: `.IZ .Up div > div[role=button]:not(.Uo):not([aria-haspopup=true])`.

- [ ] **Step 1: Write the failing tests**

`src/gmail/from-menu.test.ts`:

```ts
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FromEntry } from '../send/from-entries';
import { createFromMenu } from './from-menu';

const GMAIL_ENTRY: FromEntry = {
  address: 'me@gmail.com',
  name: 'Me',
  route: 'gmail',
  color: null,
  marker: 'Gmail',
  offersSetup: false,
};
const WORK_ENTRY: FromEntry = {
  address: 'me@example.com',
  name: 'Me Example',
  route: 'ehlo',
  color: '#1a73e8',
  marker: 'ehlo · Resend',
  offersSetup: false,
};
const OLD_ENTRY: FromEntry = {
  address: 'old@elsewhere.org',
  name: 'Me Old',
  route: 'gmail',
  color: null,
  marker: 'Gmail · may end Jan 2027',
  offersSetup: true,
};
const ENTRIES = [GMAIL_ENTRY, WORK_ENTRY, OLD_ENTRY];

function setup(selected = GMAIL_ENTRY.address, entries = ENTRIES) {
  const menu = createFromMenu(document);
  document.body.append(menu.element);
  const onChange = vi.fn();
  const onSetup = vi.fn();
  menu.update(entries, selected, { onChange, onSetup });
  const button = menu.element.querySelector('button') as HTMLButtonElement;
  return { menu, button, onChange, onSetup };
}

function list(): HTMLElement | null {
  return document.querySelector('.ehlo-from-list');
}

function options(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('.ehlo-from-list [role="option"]')];
}

function press(target: Element, key: string): void {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('From menu', () => {
  it('shows the selected address while closed', () => {
    const { button } = setup();
    expect(button.querySelector('.ehlo-from-text')?.textContent).toBe('Me <me@gmail.com>');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(list()).toBeNull();
  });

  it('gives an ehlo address a dot of its own colour, unlike a Gmail address', () => {
    const gmailDot = setup().button.querySelector<HTMLElement>('.ehlo-dot')?.style.backgroundColor;
    document.body.replaceChildren();
    const ehloDot = setup(WORK_ENTRY.address).button.querySelector<HTMLElement>('.ehlo-dot')?.style
      .backgroundColor;
    expect(ehloDot).not.toBe('');
    expect(ehloDot).not.toBe(gmailDot);
  });

  it('opens on a click and lists every entry with how it is sent', () => {
    const { button } = setup();
    button.click();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(list()?.getAttribute('role')).toBe('listbox');
    expect(options().map((option) => option.querySelector('.ehlo-pill')?.textContent)).toEqual([
      'Gmail',
      'ehlo · Resend',
      'Gmail · may end Jan 2027',
    ]);
    expect(options()[1]?.textContent).toContain('Me Example');
    expect(options()[1]?.textContent).toContain('me@example.com');
  });

  it('marks the selected entry for screen readers', () => {
    const { button } = setup(WORK_ENTRY.address);
    button.click();
    expect(options().map((option) => option.getAttribute('aria-selected'))).toEqual([
      'false',
      'true',
      'false',
    ]);
  });

  it('reports a choice and closes', () => {
    const { button, onChange } = setup();
    button.click();
    options()[1]?.click();
    expect(onChange).toHaveBeenCalledWith('me@example.com');
    expect(list()).toBeNull();
  });

  it('does not report choosing what is already selected', () => {
    const { button, onChange } = setup();
    button.click();
    options()[0]?.click();
    expect(onChange).not.toHaveBeenCalled();
    expect(list()).toBeNull();
  });

  it('opens with the arrow key, moves with it, and chooses with Enter', () => {
    const { button, onChange } = setup();
    press(button, 'ArrowDown');
    expect(options()[0]?.classList.contains('ehlo-from-active')).toBe(true);
    press(list() as HTMLElement, 'ArrowDown');
    expect(options()[1]?.classList.contains('ehlo-from-active')).toBe(true);
    press(list() as HTMLElement, 'Enter');
    expect(onChange).toHaveBeenCalledWith('me@example.com');
  });

  it('closes on Escape and gives focus back to the button', () => {
    const { button, onChange } = setup();
    button.click();
    press(list() as HTMLElement, 'Escape');
    expect(list()).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('closes when the user presses the mouse elsewhere', () => {
    const { button } = setup();
    button.click();
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(list()).toBeNull();
  });

  it('offers Set up on an alias that may end, without selecting it', () => {
    const { button, onChange, onSetup } = setup();
    button.click();
    (options()[2]?.querySelector('.ehlo-setup') as HTMLButtonElement).click();
    expect(onSetup).toHaveBeenCalledWith('old@elsewhere.org');
    expect(onChange).not.toHaveBeenCalled();
    expect(list()).toBeNull();
  });

  it('offers Set up only where the entry says so', () => {
    const { button } = setup();
    button.click();
    expect(options().map((option) => option.querySelector('.ehlo-setup') !== null)).toEqual([
      false,
      false,
      true,
    ]);
  });

  it('keeps keys pressed in the list from reaching Gmail', () => {
    const { button } = setup();
    const heardByGmail = vi.fn();
    document.body.addEventListener('keydown', heardByGmail);
    button.click();
    press(list() as HTMLElement, 'e');
    expect(heardByGmail).not.toHaveBeenCalled();
  });

  it('shows a name containing markup as text', () => {
    const { button } = setup(GMAIL_ENTRY.address, [{ ...GMAIL_ENTRY, name: '<img src=x>' }]);
    button.click();
    expect(document.querySelector('img')).toBeNull();
  });

  it('shows the new selection after an update', () => {
    const { menu, button } = setup();
    menu.update(ENTRIES, WORK_ENTRY.address, { onChange: vi.fn(), onSetup: vi.fn() });
    expect(button.querySelector('.ehlo-from-text')?.textContent).toBe(
      'Me Example <me@example.com>',
    );
  });

  it('can be closed from outside, for when its compose window goes away', () => {
    const { menu, button } = setup();
    button.click();
    menu.close();
    expect(list()).toBeNull();
  });
});
```

`src/gmail/from-row.test.ts`:

```ts
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { findGmailFromRow, placeFromRow } from './from-row';

const GMAIL_FROM_ROW =
  '<tr class="bzf zm"><td class="ok az4"><label class="gO zl">From</label></td><td class="az3"><div class="J-JN-M-I J-J5-Ji az2 az4 L3" role="button" tabindex="1" aria-haspopup="true" aria-expanded="false"><div class="J-J5-Ji J-JN-M-I-Jm"><span dir="ltr">ada lovelace &lt;ada@gmail.com&gt;</span></div><div class="J-J5-Ji J-JN-M-I-JG"></div></div><div class="ow"></div></td></tr>';
const TO_ROW =
  '<tr class="bzf"><td class="ok"><span class="gO">To</span></td><td class="az3"><input role="combobox"></td></tr>';
const CC_ROW = '<tr class="bzf"><td class="ok"><span class="gO">Cc</span></td><td></td></tr>';

function compose(rows: string | null): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = rows === null ? '<div>no table</div>' : `<table class="GS"><tbody>${rows}</tbody></table>`;
  return root;
}

function content(): HTMLElement {
  const element = document.createElement('div');
  element.className = 'content';
  return element;
}

function rowClasses(root: HTMLElement): string[] {
  return [...root.querySelectorAll('tr')].map((row) => row.className);
}

describe('findGmailFromRow', () => {
  it("finds Gmail's own From row", () => {
    const root = compose(GMAIL_FROM_ROW + TO_ROW + CC_ROW);
    expect(findGmailFromRow(root)?.className).toBe('bzf zm');
  });

  it('finds nothing when Gmail shows no From row', () => {
    expect(findGmailFromRow(compose(TO_ROW + CC_ROW))).toBeNull();
  });
});

describe('placeFromRow', () => {
  it("puts ehlo's row where Gmail's From row is", () => {
    const root = compose(GMAIL_FROM_ROW + TO_ROW + CC_ROW);
    placeFromRow(root, content());
    expect(rowClasses(root)).toEqual(['bzf ehlo-from-row', 'bzf zm', 'bzf', 'bzf']);
  });

  it('puts it first when Gmail has no From row', () => {
    const root = compose(TO_ROW + CC_ROW);
    placeFromRow(root, content());
    expect(rowClasses(root)).toEqual(['bzf ehlo-from-row', 'bzf', 'bzf']);
  });

  it("builds the row in the shape of Gmail's own, so it lines up", () => {
    const root = compose(TO_ROW);
    placeFromRow(root, content());
    const row = root.querySelector('.ehlo-from-row') as HTMLElement;
    expect(row.querySelector('td.ok.az4 > .gO.zl')?.textContent).toBe('From');
    expect(row.querySelector('td.az3 > .content')).not.toBeNull();
  });

  it("is not mistaken for Gmail's From row afterwards", () => {
    const root = compose(TO_ROW);
    placeFromRow(root, content());
    expect(findGmailFromRow(root)).toBeNull();
  });

  it('returns a way to take the row out again', () => {
    const root = compose(TO_ROW);
    const remove = placeFromRow(root, content());
    remove?.();
    expect(root.querySelector('.ehlo-from-row')).toBeNull();
  });

  it("returns null when Gmail's recipient table is not there", () => {
    const root = compose(null);
    expect(placeFromRow(root, content())).toBeNull();
    expect(root.querySelector('.ehlo-from-row')).toBeNull();
  });
});
```

`src/gmail/sending-chip.test.ts`:

```ts
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createSendingChip } from './sending-chip';

const SEND_ROW =
  '<div class="IZ"><div class="Up"><div><div role="button" class="send">Send</div><div role="button" aria-haspopup="true">more</div></div></div></div>';
const CUE = { address: 'me@example.com', name: 'Me Example', via: 'Resend', color: '#1a73e8' };

function rect(top: number, height: number): DOMRect {
  return { top, height, bottom: top + height, left: 0, right: 0, width: 0, x: 0, y: top } as DOMRect;
}

function host(withSendButton = true, position = 'static'): HTMLElement {
  const element = document.createElement('div');
  element.style.position = position;
  element.innerHTML = withSendButton ? SEND_ROW : '<div>no send row</div>';
  element.getBoundingClientRect = () => rect(100, 600);
  const send = element.querySelector<HTMLElement>('.send');
  if (send) send.getBoundingClientRect = () => rect(640, 36);
  document.body.append(element);
  return element;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('sending chip', () => {
  it('says which address the message is sent as', () => {
    const compose = host();
    createSendingChip(compose).show(CUE);
    const chip = compose.querySelector('.ehlo-chip') as HTMLElement;
    expect(chip.querySelector('.ehlo-chip-text')?.textContent).toBe('as me@example.com');
    expect(chip.title).toBe('Sending as Me Example <me@example.com> through Resend');
  });

  it('sits level with the middle of the Send button', () => {
    const compose = host();
    createSendingChip(compose).show(CUE);
    expect((compose.querySelector('.ehlo-chip') as HTMLElement).style.top).toBe('558px');
  });

  it('shows nothing when the Send button cannot be found', () => {
    const compose = host(false);
    createSendingChip(compose).show(CUE);
    expect(compose.querySelector('.ehlo-chip')).toBeNull();
  });

  it('updates in place', () => {
    const compose = host();
    const chip = createSendingChip(compose);
    chip.show(CUE);
    chip.show({ ...CUE, address: 'side@example.com' });
    expect(compose.querySelectorAll('.ehlo-chip')).toHaveLength(1);
    expect(compose.querySelector('.ehlo-chip-text')?.textContent).toBe('as side@example.com');
  });

  it('goes away when hidden', () => {
    const compose = host();
    const chip = createSendingChip(compose);
    chip.show(CUE);
    chip.hide();
    expect(compose.querySelector('.ehlo-chip')).toBeNull();
    expect(compose.classList.contains('ehlo-chip-host')).toBe(false);
  });

  it('makes an unpositioned compose element its positioning parent while shown', () => {
    const compose = host(true, 'static');
    createSendingChip(compose).show(CUE);
    expect(compose.classList.contains('ehlo-chip-host')).toBe(true);
  });

  it('leaves an already positioned compose element alone', () => {
    const compose = host(true, 'absolute');
    createSendingChip(compose).show(CUE);
    expect(compose.classList.contains('ehlo-chip-host')).toBe(false);
  });

  it('shows a name containing markup as text', () => {
    const compose = host();
    createSendingChip(compose).show({ ...CUE, address: '<img src=x>@example.com' });
    expect(compose.querySelector('img')).toBeNull();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/gmail/from-menu.test.ts src/gmail/from-row.test.ts src/gmail/sending-chip.test.ts`
Expected: FAIL, the three modules cannot be resolved.

- [ ] **Step 3: Implement**

In `src/send/compose-handle.ts`, add after the `SendRequest` interface:

```ts
export interface SendingAsCue {
  address: string;
  name: string;
  via: string;
  color: string;
}

export interface FromHandlers {
  onChange(address: string): void;
  onSetup(address: string): void;
}
```

`src/gmail/from-menu.ts`:

```ts
import type { FromHandlers } from '../send/compose-handle';
import { entryLabel } from '../send/from-entries';
import type { FromEntry } from '../send/from-entries';

const GMAIL_DOT = '#9aa0a6';
const NO_HANDLERS: FromHandlers = { onChange: () => undefined, onSetup: () => undefined };

let menusCreated = 0;

export interface FromMenu {
  element: HTMLElement;
  update(entries: FromEntry[], selected: string, handlers: FromHandlers): void;
  close(): void;
}

function pillClass(entry: FromEntry): string {
  if (entry.route === 'ehlo') return 'ehlo-pill ehlo-pill-ehlo';
  return entry.offersSetup ? 'ehlo-pill ehlo-pill-ending' : 'ehlo-pill ehlo-pill-gmail';
}

export function createFromMenu(doc: Document): FromMenu {
  menusCreated += 1;
  const menuId = menusCreated;

  const element = doc.createElement('div');
  element.className = 'ehlo-from';

  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'ehlo-from-button';
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', 'Send from');

  const dot = doc.createElement('span');
  dot.className = 'ehlo-dot';
  const label = doc.createElement('span');
  label.className = 'ehlo-from-text';
  const caret = doc.createElement('span');
  caret.className = 'ehlo-from-caret';
  caret.setAttribute('aria-hidden', 'true');
  caret.textContent = '▾';
  button.append(dot, label, caret);
  element.append(button);

  const list = doc.createElement('div');
  list.className = 'ehlo-from-list';
  list.setAttribute('role', 'listbox');
  list.tabIndex = -1;

  let entries: FromEntry[] = [];
  let selected = '';
  let handlers = NO_HANDLERS;
  let active = 0;

  function isOpen(): boolean {
    return list.isConnected;
  }

  function markActive(): void {
    [...list.children].forEach((item, index) => {
      item.classList.toggle('ehlo-from-active', index === active);
    });
    const current = list.children[active];
    if (current) list.setAttribute('aria-activedescendant', current.id);
  }

  function close(): void {
    if (!isOpen()) return;
    list.remove();
    button.setAttribute('aria-expanded', 'false');
    doc.removeEventListener('mousedown', closeOnOutsidePress, true);
    doc.defaultView?.removeEventListener('resize', close);
  }

  function closeOnOutsidePress(event: Event): void {
    const target = event.target;
    if (target instanceof Node && (list.contains(target) || button.contains(target))) return;
    close();
  }

  function open(): void {
    if (isOpen() || entries.length === 0) return;
    active = Math.max(
      0,
      entries.findIndex((entry) => entry.address === selected),
    );
    const anchor = button.getBoundingClientRect();
    list.style.left = `${anchor.left}px`;
    list.style.top = `${anchor.bottom + 4}px`;
    list.style.minWidth = `${anchor.width}px`;
    doc.body.append(list);
    markActive();
    button.setAttribute('aria-expanded', 'true');
    doc.addEventListener('mousedown', closeOnOutsidePress, true);
    doc.defaultView?.addEventListener('resize', close);
    list.focus();
  }

  function choose(index: number): void {
    const entry = entries[index];
    close();
    button.focus();
    if (entry && entry.address !== selected) handlers.onChange(entry.address);
  }

  function optionFor(entry: FromEntry, index: number): HTMLElement {
    const item = doc.createElement('div');
    item.className = 'ehlo-from-option';
    item.id = `ehlo-from-${menuId}-${index}`;
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', String(entry.address === selected));

    const itemDot = doc.createElement('span');
    itemDot.className = 'ehlo-dot';
    itemDot.style.backgroundColor = entry.color ?? GMAIL_DOT;

    const who = doc.createElement('span');
    who.className = 'ehlo-from-who';
    const name = doc.createElement('b');
    name.textContent = entry.name;
    const address = doc.createElement('span');
    address.className = 'ehlo-from-address';
    address.textContent = entry.name === '' ? entry.address : ` <${entry.address}>`;
    who.append(name, address);

    const pill = doc.createElement('span');
    pill.className = pillClass(entry);
    pill.textContent = entry.marker;

    item.append(itemDot, who, pill);
    item.addEventListener('click', () => choose(index));

    if (entry.offersSetup) {
      const setUp = doc.createElement('button');
      setUp.type = 'button';
      setUp.className = 'ehlo-setup';
      setUp.textContent = 'Set up';
      setUp.addEventListener('click', (event) => {
        event.stopPropagation();
        close();
        handlers.onSetup(entry.address);
      });
      item.append(setUp);
    }
    return item;
  }

  function render(): void {
    const current = entries.find((entry) => entry.address === selected);
    dot.style.backgroundColor = current?.color ?? GMAIL_DOT;
    label.textContent = current ? entryLabel(current) : selected;
    list.replaceChildren(...entries.map(optionFor));
    if (isOpen()) markActive();
  }

  button.addEventListener('click', () => {
    if (isOpen()) close();
    else open();
  });

  button.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    open();
  });

  list.addEventListener('keydown', (event) => {
    event.stopPropagation();
    const last = entries.length - 1;
    if (event.key === 'ArrowDown') active = active === last ? 0 : active + 1;
    else if (event.key === 'ArrowUp') active = active === 0 ? last : active - 1;
    else if (event.key === 'Home') active = 0;
    else if (event.key === 'End') active = last;
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(active);
      return;
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      close();
      button.focus();
      return;
    } else return;
    event.preventDefault();
    markActive();
  });

  return {
    element,
    update(nextEntries, nextSelected, nextHandlers) {
      entries = nextEntries;
      selected = nextSelected;
      handlers = nextHandlers;
      render();
    },
    close,
  };
}
```

`src/gmail/from-row.ts`:

```ts
const RECIPIENT_ROWS = '.GS tr';
const OWN_ROW = 'ehlo-from-row';

function gmailRows(compose: Element): HTMLTableRowElement[] {
  return [...compose.querySelectorAll<HTMLTableRowElement>(RECIPIENT_ROWS)].filter(
    (row) => !row.classList.contains(OWN_ROW) && !row.classList.contains('inboxsdk__recipient_row'),
  );
}

export function findGmailFromRow(compose: Element): HTMLTableRowElement | null {
  return (
    gmailRows(compose).find(
      (row) =>
        row.querySelector('[role="button"][aria-haspopup="true"]') !== null &&
        row.querySelector('input[role="combobox"]') === null,
    ) ?? null
  );
}

export function placeFromRow(compose: Element, content: HTMLElement): (() => void) | null {
  const first = gmailRows(compose)[0];
  const parent = first?.parentElement;
  if (!first || !parent) return null;

  const doc = compose.ownerDocument;
  const row = doc.createElement('tr');
  row.className = `bzf ${OWN_ROW}`;

  const labelCell = doc.createElement('td');
  labelCell.className = 'ok az4';
  const label = doc.createElement('span');
  label.className = 'gO zl';
  label.textContent = 'From';
  labelCell.append(label);

  const contentCell = doc.createElement('td');
  contentCell.className = 'az3';
  contentCell.append(content);

  row.append(labelCell, contentCell);
  parent.insertBefore(row, findGmailFromRow(compose) ?? first);
  return () => row.remove();
}
```

`src/gmail/sending-chip.ts`:

```ts
import type { SendingAsCue } from '../send/compose-handle';

const GMAIL_SEND_BUTTON = '.IZ .Up div > div[role=button]:not(.Uo):not([aria-haspopup=true])';
const HOST_CLASS = 'ehlo-chip-host';

export interface SendingChip {
  show(cue: SendingAsCue): void;
  hide(): void;
}

export function createSendingChip(host: HTMLElement): SendingChip {
  const doc = host.ownerDocument;
  const view = doc.defaultView;

  const element = doc.createElement('div');
  element.className = 'ehlo-chip';
  const dot = doc.createElement('span');
  dot.className = 'ehlo-dot';
  const label = doc.createElement('span');
  label.className = 'ehlo-chip-text';
  element.append(dot, label);

  const resizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reposition);

  function place(): boolean {
    const send = host.querySelector(GMAIL_SEND_BUTTON);
    if (!send) return false;
    const sendBox = send.getBoundingClientRect();
    const hostBox = host.getBoundingClientRect();
    element.style.top = `${sendBox.top - hostBox.top + sendBox.height / 2}px`;
    return true;
  }

  function hide(): void {
    if (!element.isConnected) return;
    element.remove();
    host.classList.remove(HOST_CLASS);
    view?.removeEventListener('resize', reposition);
    resizes?.disconnect();
  }

  function reposition(): void {
    if (element.isConnected && !place()) hide();
  }

  return {
    show(cue) {
      label.textContent = `as ${cue.address}`;
      element.title = `Sending as ${cue.name} <${cue.address}> through ${cue.via}`;
      dot.style.backgroundColor = cue.color;
      element.style.setProperty('--ehlo-color', cue.color);
      if (!place()) {
        hide();
        return;
      }
      if (element.isConnected) return;
      if (getComputedStyle(host).position === 'static') host.classList.add(HOST_CLASS);
      host.append(element);
      view?.addEventListener('resize', reposition);
      resizes?.observe(host);
    },
    hide,
  };
}
```

In `src/gmail/content.css`, replace the three rules for `.ehlo-from-select` (including its `:hover, :focus` rule) and `.ehlo-from-hint` with:

```css
.ehlo-dot {
  display: inline-block;
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.ehlo-from-button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  padding: 2px 6px 2px 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.ehlo-from-button:hover,
.ehlo-from-button:focus-visible {
  background: rgb(60 64 67 / 8%);
  outline: none;
}

.ehlo-from-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ehlo-from-caret {
  color: #5f6368;
  font-size: 11px;
}

.ehlo-from-list {
  position: fixed;
  z-index: 2147483000;
  padding: 6px 0;
  border-radius: 8px;
  background: #fff;
  box-shadow:
    0 1px 3px rgb(60 64 67 / 30%),
    0 4px 12px rgb(60 64 67 / 15%);
  color: #202124;
  font:
    14px/1.4 Roboto,
    Arial,
    sans-serif;
  outline: none;
}

.ehlo-from-option {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  cursor: pointer;
}

.ehlo-from-option:hover,
.ehlo-from-active {
  background: #f2f6fc;
}

.ehlo-from-who {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}

.ehlo-from-address {
  color: #5f6368;
}

.ehlo-pill {
  padding: 2px 8px;
  border-radius: 10px;
  font-size: 11px;
  white-space: nowrap;
}

.ehlo-pill-gmail {
  border: 1px solid #dadce0;
  color: #5f6368;
}

.ehlo-pill-ehlo {
  background: #e8f0fe;
  color: #174ea6;
  font-weight: 500;
}

.ehlo-pill-ending {
  background: #fef7e0;
  color: #8a5a00;
}

.ehlo-setup {
  padding: 2px 8px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #0b57d0;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.ehlo-compose
  .GS
  tr:has([role='button'][aria-haspopup='true']):not(.ehlo-from-row):not(
    :has(input[role='combobox'])
  ) {
  display: none;
}

.ehlo-chip-host {
  position: relative;
}

.ehlo-chip {
  position: absolute;
  right: 56px;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 40%;
  padding: 4px 10px;
  border: 1px solid color-mix(in srgb, var(--ehlo-color, #1a73e8) 35%, #fff);
  border-radius: 16px;
  background: color-mix(in srgb, var(--ehlo-color, #1a73e8) 8%, #fff);
  color: #3c4043;
  font:
    12.5px/1.4 Roboto,
    Arial,
    sans-serif;
  pointer-events: none;
  transform: translateY(-50%);
}

.ehlo-chip-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
```

The long selector hides Gmail's own From row inside a compose window that carries `ehlo-compose`, and only there. Prettier may lay it out differently; the selector text is what matters.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/gmail/from-menu.test.ts src/gmail/from-row.test.ts src/gmail/sending-chip.test.ts`
Expected: PASS, 31 tests in 3 files.

- [ ] **Step 5: Format, check and commit**

```bash
npm run format
npm run check
git add src/send/compose-handle.ts src/gmail/from-menu.ts src/gmail/from-menu.test.ts src/gmail/from-row.ts src/gmail/from-row.test.ts src/gmail/sending-chip.ts src/gmail/sending-chip.test.ts src/gmail/content.css
git commit -m "Add ehlo's own From dropdown, table row and sending-as chip

InboxSDK's recipient-row helper made the row sit low and kept the
address area open, and its status bar pushed the Send row out of the
window. These three pieces replace them: a dropdown that marks how
each address is sent, a row built in the shape of Gmail's own From
row, and a chip that floats level with the Send button and takes no
space."
```

---

### Task 4: The flow and the handle on the new interface

**Files:**
- Modify: `src/send/compose-handle.ts`, `src/send/send-flow.ts`, `src/gmail/compose-handle.ts`, `src/gmail/inboxsdk-adapter.ts`, `src/gmail/background-client.ts`, `src/gmail/content.ts`, `src/background/protocol.ts`, `src/background/router.ts`, `src/background/index.ts`
- Create: `src/settings/setup-link.ts`
- Delete: `src/send/pick-from.ts`, `src/send/pick-from.test.ts`, `src/gmail/from-control.ts`, `src/gmail/from-control.test.ts`
- Test: `src/settings/setup-link.test.ts` (new); `src/send/send-flow.test.ts`, `src/gmail/compose-handle.test.ts`, `src/gmail/background-client.test.ts`, `src/background/router.test.ts`, `src/background/protocol.test.ts` (modified)

**Interfaces:**
- Consumes: Tasks 1 to 3.
- Produces:
  - `ComposeHandle.showFromControl(entries: FromEntry[], selected: string, handlers: FromHandlers): void`
  - `ComposeHandle.gmailFromChoices(): GmailAlias[]`, `gmailFrom(): string`, `setGmailFrom(address: string): boolean`, `onGmailFromChanged(handler: (address: string) => void): void`, `showSendingAs(cue: SendingAsCue | null): void`
  - `FromOption` is removed from `src/send/compose-handle.ts`
  - `SendFlowDeps` gains `now(): number` and `openSetup(alias: { address: string; name: string }): void`
  - `ComposeViewLike` gains `getFromContactChoices(): GmailContact[]`, `getFromContact(): GmailContact`, `setFromEmail(email: string): void`, `onFromContactChanged(handler: (contact: GmailContact) => void): void`
  - `interface SetupRequest { gmailAccount: string; address: string; name: string }`, `setupFragment(request: SetupRequest): string`, `parseSetupFragment(fragment: string): SetupRequest | null`
  - `BackgroundRequest` gains `{ type: 'ehlo/open-setup'; gmailAccount: string; address: string; name: string }`
  - `RouterDeps` gains `openOptions(fragment: string): Promise<void>`
  - `BackgroundClient.openSetup(request: SetupRequest): Promise<void>`

The fallback button's label changes from `Send from Gmail address instead` to `Send through Gmail as <address> instead`, where the address is Gmail's own From at that moment (spec 3.3).

- [ ] **Step 1: Write the failing tests**

`src/settings/setup-link.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseSetupFragment, setupFragment } from './setup-link';

const REQUEST = { gmailAccount: 'me@gmail.com', address: 'old@elsewhere.org', name: 'Me & Old' };

describe('setup link', () => {
  it('survives the round trip, including awkward characters in the name', () => {
    expect(parseSetupFragment(setupFragment(REQUEST))).toEqual(REQUEST);
  });

  it('starts with a hash so it can be appended to the options page address', () => {
    expect(setupFragment(REQUEST).startsWith('#setup=1&')).toBe(true);
  });

  it.each(['', '#', '#other=1', '#setup=1&account=nope&address=old@elsewhere.org'])(
    'reads %j as no request',
    (fragment) => {
      expect(parseSetupFragment(fragment)).toBeNull();
    },
  );
});
```

In `src/background/protocol.test.ts`, add:

```ts
  it('accepts a request to open the options for an alias', () => {
    expect(
      isBackgroundRequest({
        type: 'ehlo/open-setup',
        gmailAccount: 'me@gmail.com',
        address: 'old@elsewhere.org',
        name: 'Me',
      }),
    ).toBe(true);
  });
```

In `src/background/router.test.ts`, add `openOptions` to `setup`:

```ts
  const openOptions = vi.fn<(fragment: string) => Promise<void>>(async () => undefined);
  return {
    store,
    send,
    readIk,
    openOptions,
    route: createRouter({ store, send, readIk, openOptions }),
  };
```

and add:

```ts
  it('opens the options page with the alias filled in', async () => {
    const { route, openOptions } = setup();
    await route({
      type: 'ehlo/open-setup',
      gmailAccount: GMAIL,
      address: 'old@elsewhere.org',
      name: 'Me Old',
    });
    expect(openOptions).toHaveBeenCalledWith(
      '#setup=1&account=me%40gmail.com&address=old%40elsewhere.org&name=Me+Old',
    );
  });
```

In `src/gmail/background-client.test.ts`, add:

```ts
  it('asks to open the options for an alias', async () => {
    const { client, sendToBackground } = setup(async () => ({ status: 'ok', value: undefined }));
    await client.openSetup({ gmailAccount: 'me@gmail.com', address: 'old@elsewhere.org', name: 'Me' });
    expect(sendToBackground).toHaveBeenCalledWith({
      type: 'ehlo/open-setup',
      gmailAccount: 'me@gmail.com',
      address: 'old@elsewhere.org',
      name: 'Me',
    });
  });
```

In `src/send/send-flow.test.ts`:

1. Replace the imports from `../types` and `./compose-handle` and add one for the entries:

```ts
import type {
  ComposeConfig,
  Draft,
  GmailAlias,
  ReplyContext,
  SendPayload,
  SendResult,
} from '../types';
import { DraftReadError } from './compose-handle';
import type {
  ComposeHandle,
  ErrorAction,
  OverlayState,
  SendingAsCue,
  SendRequest,
} from './compose-handle';
import type { FromEntry } from './from-entries';
```

2. Add below the imports:

```ts
const GMAIL_INSTEAD = `Send through Gmail as ${GMAIL} instead`;
```

and replace every `'Send from Gmail address instead'` in the file with `GMAIL_INSTEAD` (five places).

3. Replace the whole `fakeCompose` function:

```ts
function fakeCompose() {
  const state = {
    isReply: false,
    loadOriginalRecipients: async (): Promise<string[]> => [],
    readDraft: async (): Promise<Draft> => draftWith(),
    replyContext: async (): Promise<ReplyContext> => ({
      messageId: '<orig@x>',
      inReplyTo: null,
      references: null,
    }),
    fromControl: null as {
      entries: FromEntry[];
      selected: string;
      onChange: (address: string) => void;
      onSetup: (address: string) => void;
    } | null,
    overlay: null as OverlayState | null,
    error: null as { message: string; actions: ErrorAction[] } | null,
    gmailSends: 0,
    discards: 0,
    sendHandler: null as ((request: SendRequest) => void) | null,
    closedHandler: null as (() => void) | null,
    gmailAliases: [] as GmailAlias[],
    gmailFrom: GMAIL,
    gmailAcceptsFromChange: true,
    gmailFromRequests: [] as string[],
    gmailFromHandler: null as ((address: string) => void) | null,
    sendingAs: null as SendingAsCue | null,
  };

  const handle: ComposeHandle = {
    isReply: () => state.isReply,
    originalRecipients: () => state.loadOriginalRecipients(),
    readDraft: () => state.readDraft(),
    replyContext: () => state.replyContext(),
    onSendRequested: (handler) => {
      state.sendHandler = handler;
    },
    showFromControl: (entries, selected, handlers) => {
      state.fromControl = { entries, selected, ...handlers };
    },
    showOverlay: (overlay) => {
      state.overlay = overlay;
    },
    showError: (message, actions) => {
      state.error = { message, actions };
    },
    clearError: () => {
      state.error = null;
    },
    sendWithGmail: () => {
      state.gmailSends += 1;
    },
    discardAndClose: () => {
      state.discards += 1;
    },
    onClosed: (handler) => {
      state.closedHandler = handler;
    },
    gmailFromChoices: () => state.gmailAliases,
    gmailFrom: () => state.gmailFrom,
    setGmailFrom: (address) => {
      state.gmailFromRequests.push(address);
      if (!state.gmailAcceptsFromChange) return false;
      state.gmailFrom = address;
      return true;
    },
    onGmailFromChanged: (handler) => {
      state.gmailFromHandler = handler;
    },
    showSendingAs: (cue) => {
      state.sendingAs = cue;
    },
  };

  return { state, handle };
}
```

4. In `build`, add `const openSetup = vi.fn<(alias: { address: string; name: string }) => void>();` beside `notify`, pass `now: () => Date.UTC(2026, 11, 12),` and `openSetup,` to `createSendFlow`, and add `openSetup` to the returned object.

5. In the test `offers the Gmail address and each identity, with Gmail selected`, replace `compose.state.fromControl?.options.map((option) => option.address)` with `compose.state.fromControl?.entries.map((entry) => entry.address)`.

6. Append:

```ts
describe('one From control', () => {
  const ME: GmailAlias = { address: GMAIL, name: 'Me' };
  const WORK_IN_GMAIL: GmailAlias = { address: WORK.address, name: 'Me Example' };
  const OLD: GmailAlias = { address: 'old@elsewhere.org', name: 'Me Old' };

  function gmailOffers(aliases: GmailAlias[], gmailFrom = GMAIL): SetupOptions {
    return {
      prepare: (fake) => {
        fake.state.gmailAliases = aliases;
        fake.state.gmailFrom = gmailFrom;
      },
    };
  }

  it('lists an address Gmail and ehlo both have once, with Gmail-only aliases last', async () => {
    const { compose } = await setup(gmailOffers([ME, WORK_IN_GMAIL, OLD]));
    expect(compose.state.fromControl?.entries.map((entry) => [entry.address, entry.route])).toEqual([
      [GMAIL, 'gmail'],
      [WORK.address, 'ehlo'],
      [OLD.address, 'gmail'],
    ]);
  });

  it('makes Gmail send from a Gmail alias the user chooses, and leaves the send to Gmail', async () => {
    const { compose, rememberFrom } = await setup(gmailOffers([ME, OLD]));
    chooseFrom(compose, OLD.address);
    expect(compose.state.gmailFrom).toBe(OLD.address);
    expect(compose.state.fromControl?.selected).toBe(OLD.address);
    expect(rememberFrom).toHaveBeenCalledWith(OLD.address);
    expect(pressSend(compose).cancel).not.toHaveBeenCalled();
  });

  it('takes the send for an ehlo address and points Gmail at the same address when Gmail offers it', async () => {
    const { compose } = await setup(gmailOffers([ME, WORK_IN_GMAIL]));
    chooseFrom(compose, WORK.address);
    expect(compose.state.gmailFrom).toBe(WORK.address);
    expect(pressSend(compose).cancel).toHaveBeenCalledTimes(1);
  });

  it('points Gmail at the account address when Gmail does not offer the ehlo address', async () => {
    const { compose } = await setup(gmailOffers([ME, OLD], OLD.address));
    chooseFrom(compose, WORK.address);
    expect(compose.state.gmailFrom).toBe(GMAIL);
  });

  it('keeps the selection and says so when Gmail refuses a change', async () => {
    const { compose, rememberFrom } = await setup(gmailOffers([ME, OLD]));
    compose.state.gmailAcceptsFromChange = false;
    chooseFrom(compose, OLD.address);
    expect(compose.state.fromControl?.selected).toBe(GMAIL);
    expect(compose.state.error?.message).toContain('would not switch');
    expect(rememberFrom).not.toHaveBeenCalled();
  });

  it('follows a change Gmail makes itself while a Gmail entry is selected', async () => {
    const { compose } = await setup(gmailOffers([ME, OLD]));
    compose.state.gmailFromHandler?.(OLD.address);
    expect(compose.state.fromControl?.selected).toBe(OLD.address);
  });

  it("ignores Gmail's own change while an ehlo address is selected", async () => {
    const { compose } = await setup(gmailOffers([ME, OLD]));
    chooseFrom(compose, WORK.address);
    compose.state.gmailFromHandler?.(OLD.address);
    expect(compose.state.fromControl?.selected).toBe(WORK.address);
  });

  it('starts from the alias Gmail itself selected', async () => {
    const { compose } = await setup(gmailOffers([ME, OLD], OLD.address));
    expect(compose.state.fromControl?.selected).toBe(OLD.address);
    expect(compose.state.gmailFrom).toBe(OLD.address);
  });

  it('starts from the ehlo entry when Gmail selected an alias that ehlo also has', async () => {
    const { compose } = await setup(gmailOffers([ME, WORK_IN_GMAIL], WORK.address));
    expect(compose.state.fromControl?.selected).toBe(WORK.address);
    expect(pressSend(compose).cancel).toHaveBeenCalledTimes(1);
  });

  it('shows who the message is sent as for an ehlo address, and nothing for Gmail', async () => {
    const { compose } = await setup();
    chooseFrom(compose, WORK.address);
    expect(compose.state.sendingAs).toEqual({
      address: WORK.address,
      name: WORK.displayName,
      via: 'Resend',
      color: WORK.color,
    });
    chooseFrom(compose, GMAIL);
    expect(compose.state.sendingAs).toBeNull();
  });

  it("names Gmail's own From on the fallback button", async () => {
    const { compose } = await sendAsWork({
      prepare: (fake) => {
        fake.state.gmailAliases = [ME, WORK_IN_GMAIL];
        fake.state.readDraft = async () => {
          throw new DraftReadError('the message body');
        };
      },
    });
    expect(compose.state.error?.actions.map((action) => action.label)).toEqual([
      `Send through Gmail as ${WORK.address} instead`,
    ]);
  });

  it("never changes Gmail's From for an account with no ehlo address", async () => {
    const { compose } = await setup({
      config: { identities: [] },
      ...gmailOffers([ME, OLD], OLD.address),
    });
    expect(compose.state.fromControl).toBeNull();
    expect(compose.state.gmailFromRequests).toEqual([]);
    expect(compose.state.sendingAs).toBeNull();
  });

  it('asks to open the options for an alias the user wants to set up', async () => {
    const { compose, openSetup } = await setup(gmailOffers([ME, OLD]));
    compose.state.fromControl?.onSetup(OLD.address);
    expect(openSetup).toHaveBeenCalledWith({ address: OLD.address, name: 'Me Old' });
    expect(compose.state.fromControl?.selected).toBe(GMAIL);
  });
});
```

In `src/gmail/compose-handle.test.ts`:

1. Add to the imports `import type { FromEntry } from '../send/from-entries';` and `import type { GmailContact } from './compose-fields';`, and replace the `OPTIONS` constant with:

```ts
const ENTRIES: FromEntry[] = [
  { address: GMAIL, name: 'Me', route: 'gmail', color: null, marker: 'Gmail', offersSetup: false },
  {
    address: 'me@example.com',
    name: 'Me Example',
    route: 'ehlo',
    color: '#1a73e8',
    marker: 'ehlo · Resend',
    offersSetup: false,
  },
];
const NO_HANDLERS = { onChange: () => undefined, onSetup: () => undefined };
const RECIPIENT_TABLE =
  '<table class="GS"><tbody><tr class="bzf zm"><td class="ok az4"><label class="gO zl">From</label></td><td class="az3"><div role="button" aria-haspopup="true">me</div></td></tr><tr class="bzf"><td class="ok">To</td><td class="az3"></td></tr></tbody></table>';
const SEND_ROW =
  '<div class="IZ"><div class="Up"><div><div role="button">Send</div><div role="button" aria-haspopup="true">more</div></div></div></div>';
const GMAIL_CHOICES: GmailContact[] = [
  { emailAddress: GMAIL, name: 'Me' },
  { emailAddress: 'Old@Elsewhere.org', name: 'Me Old' },
];
```

2. Add to the `Parts` interface: `table?: boolean; sendRow?: boolean; gmailChoices?: GmailContact[] | 'throws';`

3. In `build`, after the line that fills `.chips`, add:

```ts
  if (parts.table) root.insertAdjacentHTML('afterbegin', RECIPIENT_TABLE);
  if (parts.sendRow) root.insertAdjacentHTML('beforeend', SEND_ROW);

  let gmailFromNow = GMAIL;
  const fromChanged: ((contact: GmailContact) => void)[] = [];
  const setFromEmail = vi.fn((email: string) => {
    const offered = parts.gmailChoices === 'throws' ? [] : (parts.gmailChoices ?? GMAIL_CHOICES);
    if (!offered.some((choice) => choice.emailAddress === email)) {
      throw new Error('Chosen email from choice was not found');
    }
    gmailFromNow = email;
  });
```

add to the `view` object:

```ts
    getFromContactChoices: () => {
      if (parts.gmailChoices === 'throws') throw new Error('no From menu');
      return parts.gmailChoices ?? GMAIL_CHOICES;
    },
    getFromContact: () => ({ emailAddress: gmailFromNow, name: 'Me' }),
    setFromEmail,
    onFromContactChanged: (handler) => {
      fromChanged.push(handler);
    },
```

and add to the returned object: `setFromEmail,` and `gmailChanges: (emailAddress: string) => fromChanged.forEach((handler) => handler({ emailAddress, name: 'Me' })),`.

4. Replace the test `adds one From row and updates it in place` with these, and append the `describe` after it:

```ts
  it("puts the From control in a row of Gmail's own table and marks the window as ehlo's", () => {
    const { handle, root, addRecipientRow } = build({ table: true });
    handle.showFromControl(ENTRIES, GMAIL, NO_HANDLERS);
    handle.showFromControl(ENTRIES, 'me@example.com', NO_HANDLERS);
    expect(root.querySelectorAll('.ehlo-from-row')).toHaveLength(1);
    expect(root.querySelector('.ehlo-from-row .ehlo-from-text')?.textContent).toBe(
      'Me Example <me@example.com>',
    );
    expect(root.classList.contains('ehlo-compose')).toBe(true);
    expect(addRecipientRow).not.toHaveBeenCalled();
  });

  it("falls back to InboxSDK's row when Gmail's table is not found", () => {
    const { handle, root, addRecipientRow } = build();
    handle.showFromControl(ENTRIES, GMAIL, NO_HANDLERS);
    expect(addRecipientRow).toHaveBeenCalledTimes(1);
    expect(addRecipientRow.mock.calls[0]?.[0].labelText).toBe('From');
    expect(root.querySelector('.ehlo-from-button')).not.toBeNull();
  });

  it('shows the chip beside Send, and takes it away', () => {
    const { handle, root } = build({ sendRow: true });
    handle.showSendingAs({ address: 'me@example.com', name: 'Me Example', via: 'Resend', color: '#1a73e8' });
    expect(root.querySelector('.ehlo-chip-text')?.textContent).toBe('as me@example.com');
    handle.showSendingAs(null);
    expect(root.querySelector('.ehlo-chip')).toBeNull();
  });

  it('closes an open From list when the compose window goes away', () => {
    const { handle, root, close } = build({ table: true });
    handle.onClosed(() => undefined);
    handle.showFromControl(ENTRIES, GMAIL, NO_HANDLERS);
    (root.querySelector('.ehlo-from-button') as HTMLButtonElement).click();
    expect(document.querySelector('.ehlo-from-list')).not.toBeNull();
    close();
    expect(document.querySelector('.ehlo-from-list')).toBeNull();
  });
```

```ts
describe("Gmail's own From", () => {
  it('lists the addresses Gmail offers', () => {
    expect(build().handle.gmailFromChoices()).toEqual([
      { address: GMAIL, name: 'Me' },
      { address: 'Old@Elsewhere.org', name: 'Me Old' },
    ]);
  });

  it('lists nothing when Gmail’s menu cannot be read', () => {
    expect(build({ gmailChoices: 'throws' }).handle.gmailFromChoices()).toEqual([]);
  });

  it('reports the address Gmail is set to', () => {
    expect(build().handle.gmailFrom()).toBe(GMAIL);
  });

  it('sets it, matching the address whatever its letter case', () => {
    const { handle, setFromEmail } = build();
    expect(handle.setGmailFrom('old@elsewhere.org')).toBe(true);
    expect(setFromEmail).toHaveBeenCalledWith('Old@Elsewhere.org');
    expect(handle.gmailFrom()).toBe('Old@Elsewhere.org');
  });

  it('does nothing when Gmail is already set to that address', () => {
    const { handle, setFromEmail } = build();
    expect(handle.setGmailFrom('ME@gmail.com')).toBe(true);
    expect(setFromEmail).not.toHaveBeenCalled();
  });

  it('says no when Gmail does not offer the address', () => {
    const { handle, setFromEmail } = build();
    expect(handle.setGmailFrom('gone@elsewhere.org')).toBe(false);
    expect(setFromEmail).not.toHaveBeenCalled();
  });

  it('passes on a change Gmail makes', () => {
    const { handle, gmailChanges } = build();
    const heard: string[] = [];
    handle.onGmailFromChanged((address) => heard.push(address));
    gmailChanges('Old@Elsewhere.org');
    expect(heard).toEqual(['Old@Elsewhere.org']);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/settings/setup-link.test.ts src/send/send-flow.test.ts src/gmail/compose-handle.test.ts src/background src/gmail/background-client.test.ts`
Expected: FAIL. `./setup-link` cannot be resolved, and the flow and handle tests fail on the new members.

- [ ] **Step 3: Implement the interface, the link and the messages**

In `src/send/compose-handle.ts`: change the first import to `import type { Draft, GmailAlias, ReplyContext } from '../types';`, add `import type { FromEntry } from './from-entries';`, delete the `FromOption` interface, and replace the `showFromControl` member of `ComposeHandle` with:

```ts
  showFromControl(entries: FromEntry[], selected: string, handlers: FromHandlers): void;
  gmailFromChoices(): GmailAlias[];
  gmailFrom(): string;
  // False when Gmail does not offer the address.
  setGmailFrom(address: string): boolean;
  onGmailFromChanged(handler: (address: string) => void): void;
  showSendingAs(cue: SendingAsCue | null): void;
```

`src/settings/setup-link.ts`:

```ts
import { isValidAddress } from './schema';

export interface SetupRequest {
  gmailAccount: string;
  address: string;
  name: string;
}

export function setupFragment(request: SetupRequest): string {
  const fields = new URLSearchParams({
    setup: '1',
    account: request.gmailAccount,
    address: request.address,
    name: request.name,
  });
  return `#${fields.toString()}`;
}

export function parseSetupFragment(fragment: string): SetupRequest | null {
  const fields = new URLSearchParams(fragment.replace(/^#/, ''));
  if (fields.get('setup') !== '1') return null;
  const gmailAccount = fields.get('account') ?? '';
  const address = fields.get('address') ?? '';
  if (!isValidAddress(gmailAccount) || !isValidAddress(address)) return null;
  return { gmailAccount, address, name: fields.get('name') ?? '' };
}
```

In `src/background/protocol.ts`, add `| { type: 'ehlo/open-setup'; gmailAccount: string; address: string; name: string }` to the union and `'ehlo/open-setup',` to the set.

In `src/background/router.ts`: add `import { setupFragment } from '../settings/setup-link';`, add `openOptions(fragment: string): Promise<void>;` to `RouterDeps`, and add the case:

```ts
      case 'ehlo/open-setup':
        return deps.openOptions(setupFragment(request));
```

In `src/background/index.ts`, add to the object given to `createRouter`:

```ts
  openOptions: async (fragment) => {
    await chrome.tabs.create({ url: chrome.runtime.getURL('options.html') + fragment });
  },
```

In `src/gmail/background-client.ts`: add `import type { SetupRequest } from '../settings/setup-link';`, add `openSetup(request: SetupRequest): Promise<void>;` to `BackgroundClient`, and add `openSetup: (request) => ask({ type: 'ehlo/open-setup', ...request }),` to the returned object.

- [ ] **Step 4: Rewrite the send flow**

Delete `src/send/pick-from.ts` and `src/send/pick-from.test.ts`:

```bash
git rm src/send/pick-from.ts src/send/pick-from.test.ts
```

`src/send/send-flow.ts`, the whole file:

```ts
import { validateDraft } from '../message/validate-draft';
import { sameAddress } from '../settings/schema';
import type {
  ComposeConfig,
  ComposeIdentity,
  Draft,
  ReplyContext,
  SendPayload,
  SendResult,
} from '../types';
import { DraftReadError } from './compose-handle';
import type { ComposeHandle, ErrorAction, SendRequest } from './compose-handle';
import type { Countdown } from './countdown';
import { describeFailure } from './failure-text';
import { buildFromEntries, findEntry, pickStartingAddress } from './from-entries';
import type { FromEntry } from './from-entries';

export interface SendFlowDeps {
  compose: ComposeHandle;
  gmailAccount: string;
  loadConfig(): Promise<ComposeConfig>;
  wasDraftSent(draftId: string): Promise<boolean>;
  send(payload: SendPayload): Promise<SendResult>;
  startCountdown(
    seconds: number,
    onTick: (remaining: number) => void,
    onDone: () => void,
  ): Countdown;
  newIdempotencyKey(): string;
  recallFrom(): Promise<string | null>;
  rememberFrom(address: string): void;
  // Reaches the user even after the compose window is gone.
  notify(notice: PageNotice): void;
  now(): number;
  openSetup(alias: { address: string; name: string }): void;
}

export interface PageNotice {
  kind: 'sent' | 'unsent';
  text: string;
}

const MAX_SHOWN_SUBJECT = 60;

function naming(subject: string | null): string {
  if (subject === null) return 'your message';
  const shown = subject.trim() === '' ? '(no subject)' : subject.slice(0, MAX_SHOWN_SUBJECT);
  return `"${shown}"`;
}

type FlowState = 'loading' | 'idle' | 'validating' | 'countdown' | 'sending' | 'sent';

interface SendOptions {
  confirmedResend: boolean;
  withoutThreading: boolean;
}

interface UncertainAttempt {
  fingerprint: string;
  idempotencyKey: string;
}

const NO_IDENTITIES: ComposeConfig = {
  identities: [],
  settings: { undoSeconds: 0, blindCopy: false },
};

function fingerprintOf(draft: Draft, identityId: string, reply: ReplyContext | null): string {
  return JSON.stringify({ draft, identityId, reply });
}

export function createSendFlow(deps: SendFlowDeps): { start(): Promise<void> } {
  const { compose, gmailAccount } = deps;
  let state: FlowState = 'loading';
  let config = NO_IDENTITIES;
  let entries: FromEntry[] = [];
  let originalRecipients: string[] = [];
  let recipientsKnown = false;
  let selected = gmailAccount;
  let gmailFromAtOpen = gmailAccount;
  let fromConfirmed = false;
  let closed = false;
  let attempt = 0;
  let countdown: Countdown | null = null;
  let uncertain: UncertainAttempt | null = null;
  let loadingNoticeShown = false;
  let pendingSubject: string | null = null;

  function selectedIdentity(): ComposeIdentity | undefined {
    return config.identities.find((identity) => sameAddress(identity.address, selected));
  }

  function addressedIdentity(): ComposeIdentity | undefined {
    return config.identities.find((identity) =>
      originalRecipients.some((recipient) => sameAddress(recipient, identity.address)),
    );
  }

  function fromNeedsChecking(): boolean {
    return compose.isReply() && config.identities.length > 0 && !recipientsKnown && !fromConfirmed;
  }

  function gmailOffers(address: string): boolean {
    return compose.gmailFromChoices().some((choice) => sameAddress(choice.address, address));
  }

  function applySelection(): void {
    if (config.identities.length === 0) return;
    const identity = selectedIdentity();
    if (!identity) {
      compose.showSendingAs(null);
      if (!sameAddress(compose.gmailFrom(), selected)) compose.setGmailFrom(selected);
      return;
    }
    compose.setGmailFrom(gmailOffers(identity.address) ? identity.address : gmailAccount);
    compose.showSendingAs({
      address: identity.address,
      name: identity.displayName,
      via: identity.providerLabel,
      color: identity.color,
    });
  }

  function chooseFrom(address: string): void {
    const entry = findEntry(entries, address);
    if (!entry) return;
    if (entry.route === 'gmail' && !compose.setGmailFrom(entry.address)) {
      renderFromControl();
      if (state === 'idle') {
        compose.showError(
          `Gmail would not switch to ${entry.address}, so From was left as it was.`,
          [],
        );
      }
      return;
    }
    selected = entry.address;
    fromConfirmed = true;
    deps.rememberFrom(entry.address);
    if (state === 'idle') compose.clearError();
    applySelection();
    renderFromControl();
  }

  function renderFromControl(): void {
    if (config.identities.length === 0) return;
    entries = buildFromEntries({
      gmailAccount,
      identities: config.identities,
      gmailAliases: compose.gmailFromChoices(),
      now: deps.now(),
    });
    compose.showFromControl(entries, selected, {
      onChange: chooseFrom,
      onSetup: (address) => {
        const entry = findEntry(entries, address);
        if (entry) deps.openSetup({ address: entry.address, name: entry.name });
      },
    });
  }

  function followGmail(address: string): void {
    if (closed || state === 'loading' || selectedIdentity()) return;
    const entry = findEntry(entries, address);
    if (!entry || entry.route !== 'gmail' || sameAddress(entry.address, selected)) return;
    selected = entry.address;
    renderFromControl();
  }

  function startingAddress(): string {
    return pickStartingAddress({
      entries,
      identities: config.identities,
      gmailAccount,
      originalRecipients,
      gmailFrom: gmailFromAtOpen,
    });
  }

  function isCurrent(mine: number): boolean {
    return mine === attempt && !closed;
  }

  function whenIdle(action: () => void): () => void {
    return () => {
      if (state === 'idle' && !closed) action();
    };
  }

  function sendFromGmail(): void {
    compose.clearError();
    compose.sendWithGmail();
  }

  function gmailInsteadLabel(): string {
    return `Send through Gmail as ${compose.gmailFrom()} instead`;
  }

  function gmailInstead(): ErrorAction {
    return { label: gmailInsteadLabel(), run: whenIdle(sendFromGmail) };
  }

  function stop(message: string, actions: ErrorAction[]): void {
    state = 'idle';
    if (closed) return;
    compose.showOverlay(null);
    compose.showError(message, actions);
  }

  function cancelAttempt(): void {
    if (state !== 'validating' && state !== 'countdown') return;
    attempt += 1;
    countdown?.cancel();
    countdown = null;
    state = 'idle';
    compose.showOverlay(null);
  }

  async function deliver(
    identity: ComposeIdentity,
    payload: SendPayload,
    options: SendOptions,
  ): Promise<void> {
    state = 'sending';
    if (!closed) {
      compose.clearError();
      compose.showOverlay({ text: `Sending as ${identity.address}…`, onCancel: null });
    }

    let result: SendResult;
    try {
      result = await deps.send(payload);
    } catch (error) {
      result = { ok: false, kind: 'network', detail: String(error) };
    }

    if (result.ok) {
      uncertain = null;
      state = 'sent';
      if (closed) {
        deps.notify({
          kind: 'sent',
          text: `Sent ${naming(payload.draft.subject)} as ${identity.address}. Its draft is still in Drafts and can be deleted.`,
        });
        return;
      }
      compose.showOverlay(null);
      compose.discardAndClose();
      deps.notify({
        kind: 'sent',
        text: `Sent as ${identity.address}. Gmail's "Draft discarded" notice is about the leftover draft, not your message.`,
      });
      return;
    }

    uncertain =
      result.kind === 'network'
        ? {
            fingerprint: fingerprintOf(payload.draft, payload.identityId, payload.reply),
            idempotencyKey: payload.idempotencyKey,
          }
        : null;

    if (closed) {
      state = 'idle';
      deps.notify({
        kind: 'unsent',
        text: `ehlo could not send ${naming(payload.draft.subject)}. ${describeFailure(result, identity)} It is still in Drafts.`,
      });
      return;
    }

    const actions: ErrorAction[] = [];
    if (result.kind === 'network') {
      actions.push({
        label: 'Retry',
        run: whenIdle(() => void beginCustomSend(identity, options)),
      });
    }
    if (result.kind === 'attachment_read') actions.push(gmailInstead());
    stop(describeFailure(result, identity), actions);
  }

  function startUndoWindow(
    identity: ComposeIdentity,
    payload: SendPayload,
    options: SendOptions,
  ): void {
    const seconds = config.settings.undoSeconds;
    if (seconds === 0) {
      void deliver(identity, payload, options);
      return;
    }

    state = 'countdown';
    const show = (remaining: number): void => {
      compose.showOverlay({
        text: `Sending as ${identity.address} in ${remaining}s`,
        onCancel: cancelAttempt,
      });
    };

    show(seconds);
    countdown = deps.startCountdown(seconds, show, () => {
      countdown = null;
      void deliver(identity, payload, options);
    });
  }

  async function prepare(
    identity: ComposeIdentity,
    options: SendOptions,
    mine: number,
  ): Promise<void> {
    try {
      const refreshed = await deps.loadConfig();
      if (!isCurrent(mine)) return;
      config = refreshed;
    } catch {
      if (!isCurrent(mine)) return;
    }

    let draft: Draft;
    try {
      draft = await compose.readDraft();
    } catch (error) {
      if (!isCurrent(mine)) return;
      const part = error instanceof DraftReadError ? error.part : 'the draft';
      stop(`ehlo could not read ${part}, so nothing was sent.`, [gmailInstead()]);
      return;
    }
    if (!isCurrent(mine)) return;
    pendingSubject = draft.subject;

    const alreadySent =
      !options.confirmedResend &&
      draft.draftId !== null &&
      (await deps.wasDraftSent(draft.draftId));
    if (!isCurrent(mine)) return;

    const problem = validateDraft(draft, {
      hasApiKey: config.identities.some((current) => current.id === identity.id && current.ready),
      alreadySent,
      blindCopy: config.settings.blindCopy,
    });
    if (problem) {
      const sendAgain: ErrorAction = {
        label: 'Send again',
        run: whenIdle(() => void beginCustomSend(identity, { ...options, confirmedResend: true })),
      };
      stop(problem.message, problem.kind === 'already_sent' ? [sendAgain] : []);
      return;
    }

    let reply: ReplyContext | null = null;
    if (compose.isReply() && !options.withoutThreading) {
      try {
        reply = await compose.replyContext();
      } catch {
        if (!isCurrent(mine)) return;
        const withoutThreading: ErrorAction = {
          label: 'Send without threading',
          run: whenIdle(
            () => void beginCustomSend(identity, { ...options, withoutThreading: true }),
          ),
        };
        stop(
          "ehlo could not read the original message's headers, so this reply would not thread.",
          [withoutThreading, gmailInstead()],
        );
        return;
      }
      if (!isCurrent(mine)) return;
    }

    const fingerprint = fingerprintOf(draft, identity.id, reply);
    const idempotencyKey =
      uncertain?.fingerprint === fingerprint ? uncertain.idempotencyKey : deps.newIdempotencyKey();

    startUndoWindow(
      identity,
      { draft, identityId: identity.id, gmailAccount, reply, idempotencyKey },
      options,
    );
  }

  async function beginCustomSend(identity: ComposeIdentity, options: SendOptions): Promise<void> {
    attempt += 1;
    const mine = attempt;
    pendingSubject = null;
    state = 'validating';
    compose.clearError();
    compose.showOverlay({
      text: `Preparing to send as ${identity.address}…`,
      onCancel: cancelAttempt,
    });
    try {
      await prepare(identity, options, mine);
    } catch (error) {
      if (!isCurrent(mine)) return;
      stop(`ehlo hit an unexpected problem, so nothing was sent. ${String(error)}`, [
        gmailInstead(),
      ]);
    }
  }

  function handleSendRequest(request: SendRequest): void {
    if (state === 'loading') {
      request.cancel();
      loadingNoticeShown = true;
      compose.showError('ehlo is still loading. Press Send again in a moment.', [
        {
          label: gmailInsteadLabel(),
          run: () => {
            if (state === 'loading' && !closed) sendFromGmail();
          },
        },
      ]);
      return;
    }
    if (state !== 'idle') {
      request.cancel();
      return;
    }

    if (fromNeedsChecking()) {
      request.cancel();
      fromConfirmed = true;
      compose.showError(
        'ehlo could not tell which address this conversation was sent to. Check the From address, then press Send again.',
        [],
      );
      return;
    }

    const identity = selectedIdentity();
    if (identity) {
      request.cancel();
      if (request.kind === 'schedule') {
        compose.showError(
          'Schedule send is not supported for custom addresses. Choose your Gmail address in From to schedule this message.',
          [],
        );
        return;
      }
      void beginCustomSend(identity, { confirmedResend: false, withoutThreading: false });
      return;
    }

    const intended = addressedIdentity();
    if (intended && request.kind === 'send') {
      request.cancel();
      compose.showError(
        `This conversation was sent to ${intended.address}. Send from Gmail anyway?`,
        [
          { label: 'Send from Gmail', run: whenIdle(sendFromGmail) },
          { label: 'Cancel', run: () => compose.clearError() },
        ],
      );
    }
  }

  async function start(): Promise<void> {
    compose.onSendRequested(handleSendRequest);
    compose.onGmailFromChanged(followGmail);
    compose.onClosed(() => {
      const interrupted = state === 'validating' || state === 'countdown';
      closed = true;
      countdown?.cancel();
      countdown = null;
      if (!interrupted) return;
      deps.notify({
        kind: 'unsent',
        text: `ehlo did not send ${naming(pendingSubject)} because its window was closed before sending started. It is still in Drafts.`,
      });
    });

    let loaded = true;
    let remembered: string | null = null;
    try {
      [config, remembered] = await Promise.all([
        deps.loadConfig(),
        deps.recallFrom().catch(() => null),
      ]);
    } catch {
      loaded = false;
    }

    state = 'idle';
    if (!loaded) {
      compose.showError(
        'ehlo could not load its settings. This window will send from your Gmail address.',
        [],
      );
    } else if (loadingNoticeShown) {
      compose.clearError();
    }

    if (config.identities.length === 0) return;

    gmailFromAtOpen = compose.gmailFrom();
    entries = buildFromEntries({
      gmailAccount,
      identities: config.identities,
      gmailAliases: compose.gmailFromChoices(),
      now: deps.now(),
    });
    const rememberedEntry = findEntry(entries, remembered);
    if (rememberedEntry) {
      selected = rememberedEntry.address;
      fromConfirmed = true;
    } else {
      selected = startingAddress();
    }
    applySelection();
    renderFromControl();

    compose.originalRecipients().then(
      (recipients) => {
        originalRecipients = recipients;
        recipientsKnown = true;
        if (fromConfirmed || closed) return;
        selected = startingAddress();
        applySelection();
        renderFromControl();
      },
      () => undefined,
    );
  }

  return { start };
}
```

- [ ] **Step 5: Run the flow tests**

Run: `npx vitest run src/send src/settings src/background src/gmail/background-client.test.ts`
Expected: PASS. If an older flow test now fails, read it against spec 3.3 and 3.4 before changing anything: the new behaviour is that Gmail's own From is set on a selection, and that a starting selection can come from Gmail's own pick.

- [ ] **Step 6: Implement the Gmail side**

Delete the old control:

```bash
git rm src/gmail/from-control.ts src/gmail/from-control.test.ts
```

In `src/gmail/compose-handle.ts`:

1. Replace the imports of `createFromControl` and `FromControl` with:

```ts
import { sameAddress } from '../settings/schema';
import type { GmailAlias } from '../types';
import { createFromMenu } from './from-menu';
import type { FromMenu } from './from-menu';
import { placeFromRow } from './from-row';
import { createSendingChip } from './sending-chip';
```

2. Add to `ComposeViewLike`:

```ts
  getFromContactChoices(): GmailContact[];
  getFromContact(): GmailContact;
  setFromEmail(email: string): void;
  onFromContactChanged(handler: (contact: GmailContact) => void): void;
```

3. In `createComposeHandle`, replace `let fromControl: FromControl | null = null;` with:

```ts
  const chip = createSendingChip(root);
  let fromMenu: FromMenu | null = null;
```

and add these three functions before `readDraftNow`:

```ts
  function gmailFromChoices(): GmailAlias[] {
    try {
      return view.getFromContactChoices().map((contact) => ({
        address: contact.emailAddress,
        name: contact.name ?? '',
      }));
    } catch {
      return [];
    }
  }

  function gmailFrom(): string {
    try {
      return view.getFromContact().emailAddress;
    } catch {
      return deps.gmailAccount;
    }
  }

  function setGmailFrom(address: string): boolean {
    if (sameAddress(gmailFrom(), address)) return true;
    const offered = gmailFromChoices().find((choice) => sameAddress(choice.address, address));
    if (!offered) return false;
    try {
      view.setFromEmail(offered.address);
      return true;
    } catch {
      return false;
    }
  }
```

4. Replace the `showFromControl` method and add the five new members after it:

```ts
    showFromControl(entries, selected, handlers) {
      if (fromMenu === null) {
        fromMenu = createFromMenu(root.ownerDocument);
        if (placeFromRow(root, fromMenu.element) === null) {
          view.addRecipientRow({ labelText: 'From', el: fromMenu.element });
        }
        root.classList.add('ehlo-compose');
      }
      fromMenu.update(entries, selected, handlers);
    },

    gmailFromChoices,
    gmailFrom,
    setGmailFrom,

    onGmailFromChanged(handler) {
      view.onFromContactChanged((contact) => handler(contact.emailAddress));
    },

    showSendingAs(cue) {
      if (cue === null) chip.hide();
      else chip.show(cue);
    },
```

5. In `onClosed`, add `fromMenu?.close();` and `chip.hide();` before `handler();`.

In `src/gmail/inboxsdk-adapter.ts`, add to the returned object:

```ts
    getFromContactChoices: () => view.getFromContactChoices(),
    getFromContact: () => view.getFromContact(),
    setFromEmail: (email) => view.setFromEmail(email),
    onFromContactChanged: (handler) => {
      view.on('fromContactChanged', (data) => handler(data.contact));
    },
```

In `src/gmail/content.ts`, add to the object given to `createSendFlow`:

```ts
          now: () => Date.now(),
          openSetup: (alias) => {
            client.openSetup({ gmailAccount, ...alias }).catch((error: unknown) => {
              console.warn('ehlo: could not open the options page', error);
            });
          },
```

- [ ] **Step 7: Run everything, build and commit**

```bash
npm run format
npm run check
npm run build
grep -c "api.resend.com" dist/content.js
grep -c "resendApiKey" dist/content.js
```

Expected: check and build pass, and both counts are `0`.

If `npm run typecheck` rejects the adapter because InboxSDK types `fromContactChanged` differently, map the event's data explicitly in the adapter. Do not cast the view.

```bash
git add src/send/compose-handle.ts src/send/send-flow.ts src/send/send-flow.test.ts src/settings/setup-link.ts src/settings/setup-link.test.ts src/gmail/compose-handle.ts src/gmail/compose-handle.test.ts src/gmail/inboxsdk-adapter.ts src/gmail/background-client.ts src/gmail/background-client.test.ts src/gmail/content.ts src/background/protocol.ts src/background/protocol.test.ts src/background/router.ts src/background/router.test.ts src/background/index.ts
git commit -m "Make ehlo's From control the only one

Every user has Gmail's own From row beside ehlo's until January. The
flow now lists Gmail's aliases with ehlo's addresses, sets Gmail's own
From to match the choice, and takes the send only for ehlo addresses.
While Gmail still has the alias, its From is kept on the same address,
so the fallback button, which now names the address Gmail would use,
does not expose the Gmail address. Gmail's row is hidden only in
windows ehlo owns, and an account with no ehlo address is left
entirely alone."
```

---

### Task 5: Learning Gmail's aliases, and the nudge

**Files:**
- Create: `src/send/alias-nudges.ts`
- Modify: `src/types.ts`, `src/settings/schema.ts`, `src/settings/store.ts`, `src/background/protocol.ts`, `src/background/router.ts`, `src/gmail/background-client.ts`, `src/gmail/page-banner.ts`, `src/gmail/content.ts`, `src/send/send-flow.ts` (one line), `src/options/options.html`, `src/options/options.ts`
- Test: `src/send/alias-nudges.test.ts` (new); `src/settings/schema.test.ts`, `src/settings/store.test.ts`, `src/background/protocol.test.ts`, `src/background/router.test.ts`, `src/gmail/background-client.test.ts`, `src/gmail/page-banner.test.ts`, `src/send/send-flow.test.ts` (modified)

**Interfaces:**
- Consumes: `aliasesAwaitingSetup`, `entryLabel` (Task 2); `parseSetupFragment`, `SetupRequest` (Task 4).
- Produces:
  - `ComposeConfig` gains `dismissedNudges: string[]`
  - `MAX_STORED_ALIASES = 50`, `cleanAliases(value: unknown): GmailAlias[]`
  - store: `getGmailAliases(): Promise<Record<string, GmailAlias[]>>`, `saveGmailAliases(gmailAccount: string, aliases: GmailAlias[]): Promise<void>`, `getDismissedNudges(): Promise<string[]>`, `dismissNudge(key: string): Promise<void>`
  - `BackgroundRequest` gains `{ type: 'ehlo/report-aliases'; gmailAccount: string; aliases: unknown }` and `{ type: 'ehlo/dismiss-nudge'; key: string }`
  - `BackgroundClient.reportAliases(gmailAccount: string, aliases: GmailAlias[]): Promise<void>`, `dismissNudge(key: string): Promise<void>`
  - `interface AliasNudge { key: string; alias: GmailAlias; text: string }`, `aliasNudges(input: { gmailAccount: string; addresses: string[]; gmailAliases: GmailAlias[]; dismissed: string[]; now: number }): AliasNudge[]`
  - `PageBanner.show(key: string, message: string, options?: { kind?: BannerKind; action?: { label: string; run(): void }; onDismiss?: () => void }): void`

- [ ] **Step 1: Write the failing tests**

`src/send/alias-nudges.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { GMAIL, WORK } from '../testing/fixtures';
import { aliasNudges } from './alias-nudges';
import { SEND_AS_CUTOFF } from './from-entries';

const BEFORE = Date.UTC(2026, 11, 12);
const OLD = { address: 'Old@Elsewhere.org', name: 'Me Old' };

function nudges(overrides: Partial<Parameters<typeof aliasNudges>[0]> = {}) {
  return aliasNudges({
    gmailAccount: GMAIL,
    addresses: [],
    gmailAliases: [{ address: GMAIL, name: 'Me' }, OLD],
    dismissed: [],
    now: BEFORE,
    ...overrides,
  });
}

describe('aliasNudges', () => {
  it('suggests moving an alias on another domain that ehlo does not have', () => {
    expect(nudges()).toEqual([
      {
        key: 'me@gmail.com|old@elsewhere.org',
        alias: OLD,
        text: 'Gmail may stop sending as Old@Elsewhere.org in January 2027. Set it up in ehlo to keep using it.',
      },
    ]);
  });

  it('says nothing about an address ehlo already has', () => {
    expect(nudges({ addresses: ['old@elsewhere.org'] })).toEqual([]);
    expect(
      nudges({ gmailAliases: [{ address: WORK.address, name: 'x' }], addresses: [WORK.address] }),
    ).toEqual([]);
  });

  it('says nothing once dismissed', () => {
    expect(nudges({ dismissed: ['me@gmail.com|old@elsewhere.org'] })).toEqual([]);
  });

  it('says nothing after the removal date', () => {
    expect(nudges({ now: SEND_AS_CUTOFF })).toEqual([]);
  });
});
```

In `src/settings/schema.test.ts`, add `cleanAliases` and `MAX_STORED_ALIASES` to the import and append:

```ts
describe('cleanAliases', () => {
  it('keeps well-formed aliases, trimming names', () => {
    expect(cleanAliases([{ address: 'a@example.com', name: '  Ann  ' }])).toEqual([
      { address: 'a@example.com', name: 'Ann' },
    ]);
  });

  it.each([null, 'text', 42, {}, [null], [{ address: 'not an address', name: 'x' }], [{ name: 'x' }]])(
    'keeps nothing of %j',
    (value) => {
      expect(cleanAliases(value)).toEqual([]);
    },
  );

  it('treats a missing or odd name as empty and cuts a very long one', () => {
    expect(cleanAliases([{ address: 'a@example.com', name: 7 }])[0]?.name).toBe('');
    expect(cleanAliases([{ address: 'a@example.com', name: 'x'.repeat(500) }])[0]?.name).toHaveLength(
      100,
    );
  });

  it('keeps a bounded number', () => {
    const many = Array.from({ length: 5000 }, (_, index) => ({
      address: `a${index}@example.com`,
      name: '',
    }));
    expect(cleanAliases(many)).toHaveLength(MAX_STORED_ALIASES);
  });
});
```

In `src/settings/store.test.ts`, append inside the outer `describe`:

```ts
  it('keeps the latest aliases seen for each Gmail account', async () => {
    const store = createStore(memoryArea());
    await store.saveGmailAliases('Me@gmail.com', [{ address: 'a@example.com', name: 'A' }]);
    await store.saveGmailAliases('other@gmail.com', [{ address: 'b@example.com', name: 'B' }]);
    await store.saveGmailAliases('me@gmail.com', [{ address: 'c@example.com', name: 'C' }]);
    expect(await store.getGmailAliases()).toEqual({
      'me@gmail.com': [{ address: 'c@example.com', name: 'C' }],
      'other@gmail.com': [{ address: 'b@example.com', name: 'B' }],
    });
  });

  it('remembers dismissed nudges once each', async () => {
    const store = createStore(memoryArea());
    expect(await store.getDismissedNudges()).toEqual([]);
    await store.dismissNudge('me@gmail.com|a@example.com');
    await store.dismissNudge('me@gmail.com|a@example.com');
    expect(await store.getDismissedNudges()).toEqual(['me@gmail.com|a@example.com']);
  });
```

In `src/background/protocol.test.ts`, add:

```ts
  it('accepts the requests about Gmail aliases', () => {
    expect(
      isBackgroundRequest({ type: 'ehlo/report-aliases', gmailAccount: 'me@gmail.com', aliases: [] }),
    ).toBe(true);
    expect(isBackgroundRequest({ type: 'ehlo/dismiss-nudge', key: 'k' })).toBe(true);
  });
```

In `src/background/router.test.ts`: add `dismissedNudges: [],` to the expected config of the first test, and add:

```ts
  it('stores the aliases a page reports, cleaned', async () => {
    const { store, route } = setup();
    await route({
      type: 'ehlo/report-aliases',
      gmailAccount: GMAIL,
      aliases: [{ address: 'a@example.com', name: 'A' }, { address: 'junk' }, 'junk'],
    });
    expect(await store.getGmailAliases()).toEqual({
      [GMAIL]: [{ address: 'a@example.com', name: 'A' }],
    });
  });

  it('ignores aliases reported for something that is not a Gmail account address', async () => {
    const { store, route } = setup();
    await route({
      type: 'ehlo/report-aliases',
      gmailAccount: 'not an address',
      aliases: [{ address: 'a@example.com', name: 'A' }],
    });
    expect(await store.getGmailAliases()).toEqual({});
  });

  it('records a dismissed nudge and reports it with the config', async () => {
    const { route } = setup();
    await route({ type: 'ehlo/dismiss-nudge', key: 'me@gmail.com|a@example.com' });
    const config = (await route({
      type: 'ehlo/get-compose-config',
      gmailAccount: GMAIL,
    })) as ComposeConfig;
    expect(config.dismissedNudges).toEqual(['me@gmail.com|a@example.com']);
  });
```

In `src/gmail/background-client.test.ts`: add `dismissedNudges: []` to the config object of the first test, and add:

```ts
  it('reports aliases and dismissed nudges', async () => {
    const { client, sendToBackground } = setup(async () => ({ status: 'ok', value: undefined }));
    await client.reportAliases('me@gmail.com', [{ address: 'a@example.com', name: 'A' }]);
    expect(sendToBackground).toHaveBeenLastCalledWith({
      type: 'ehlo/report-aliases',
      gmailAccount: 'me@gmail.com',
      aliases: [{ address: 'a@example.com', name: 'A' }],
    });
    await client.dismissNudge('k');
    expect(sendToBackground).toHaveBeenLastCalledWith({ type: 'ehlo/dismiss-nudge', key: 'k' });
  });
```

In `src/send/send-flow.test.ts`, add `dismissedNudges: [],` to `DEFAULT_CONFIG`.

In `src/gmail/page-banner.test.ts`: in the test `marks a confirmation differently from a problem`, change `banner.show('sent', 'Sent as me@example.com.', 'info');` to `banner.show('sent', 'Sent as me@example.com.', { kind: 'info' });`, and add:

```ts
  it('can carry an action', () => {
    const run = vi.fn();
    createPageBanner(document).show('nudge', 'Set it up?', { action: { label: 'Set up', run } });
    const buttons = [...(rows()[0]?.querySelectorAll('button') ?? [])];
    expect(buttons.map((button) => button.textContent)).toEqual(['Set up', 'Dismiss']);
    buttons[0]?.click();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('drops the action when the same row is shown again without one', () => {
    const banner = createPageBanner(document);
    banner.show('nudge', 'Set it up?', { action: { label: 'Set up', run: () => undefined } });
    banner.show('nudge', 'Never mind');
    expect(rows()[0]?.querySelectorAll('button')).toHaveLength(1);
  });

  it('tells its owner when the user dismisses it', () => {
    const onDismiss = vi.fn();
    createPageBanner(document).show('nudge', 'Set it up?', { onDismiss });
    dismiss(0);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
```

with `vi` added to that file's import from `vitest`. In `dismiss`, the Dismiss button is now the last button of a row: change its body to

```ts
  const buttons = rows()[index]?.querySelectorAll('button');
  (buttons?.[buttons.length - 1] as HTMLButtonElement).click();
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/send/alias-nudges.test.ts src/settings src/background src/gmail/background-client.test.ts src/gmail/page-banner.test.ts`
Expected: FAIL on every new test: missing module, missing exports, missing store methods, unknown request types.

- [ ] **Step 3: Implement the storage and the messages**

In `src/types.ts`, add `dismissedNudges: string[];` to `ComposeConfig`.

In `src/send/send-flow.ts`, add `dismissedNudges: [],` to `NO_IDENTITIES`.

In `src/settings/schema.ts`: add `GmailAlias` to the type import and append:

```ts
export const MAX_STORED_ALIASES = 50;
const MAX_ALIAS_NAME = 100;

export function cleanAliases(value: unknown): GmailAlias[] {
  if (!Array.isArray(value)) return [];
  const cleaned: GmailAlias[] = [];
  for (const item of value as unknown[]) {
    if (cleaned.length === MAX_STORED_ALIASES) break;
    if (typeof item !== 'object' || item === null) continue;
    const { address, name } = item as { address?: unknown; name?: unknown };
    if (typeof address !== 'string' || !isValidAddress(address)) continue;
    cleaned.push({
      address,
      name: typeof name === 'string' ? name.trim().slice(0, MAX_ALIAS_NAME) : '',
    });
  }
  return cleaned;
}
```

In `src/settings/store.ts`: add `GmailAlias` to the type import, add `export const MAX_DISMISSED_NUDGES = 200;` beside the other limits, and add these methods:

```ts
    async getGmailAliases(): Promise<Record<string, GmailAlias[]>> {
      const stored = await read('gmailAliases');
      return typeof stored === 'object' && stored !== null
        ? (stored as Record<string, GmailAlias[]>)
        : {};
    },

    async saveGmailAliases(gmailAccount: string, aliases: GmailAlias[]): Promise<void> {
      const stored = await read('gmailAliases');
      const byAccount =
        typeof stored === 'object' && stored !== null
          ? (stored as Record<string, GmailAlias[]>)
          : {};
      await area.set({ gmailAliases: { ...byAccount, [gmailAccount.toLowerCase()]: aliases } });
    },

    async getDismissedNudges(): Promise<string[]> {
      const stored = await read('dismissedNudges');
      return Array.isArray(stored) ? (stored as string[]) : [];
    },

    async dismissNudge(key: string): Promise<void> {
      const stored = await read('dismissedNudges');
      const others = (Array.isArray(stored) ? (stored as string[]) : []).filter(
        (entry) => entry !== key,
      );
      await area.set({ dismissedNudges: [...others, key].slice(-MAX_DISMISSED_NUDGES) });
    },
```

In `src/background/protocol.ts`, add to the union and to the set:

```ts
  | { type: 'ehlo/report-aliases'; gmailAccount: string; aliases: unknown }
  | { type: 'ehlo/dismiss-nudge'; key: string }
```

```ts
  'ehlo/report-aliases',
  'ehlo/dismiss-nudge',
```

In `src/background/router.ts`: change the schema import to `import { cleanAliases, isValidAddress, sameAddress } from '../settings/schema';`; in the config case load `deps.store.getDismissedNudges()` in the same `Promise.all` and add `dismissedNudges,` to `config`; add the cases:

```ts
      case 'ehlo/report-aliases':
        if (!isValidAddress(request.gmailAccount)) return undefined;
        return deps.store.saveGmailAliases(request.gmailAccount, cleanAliases(request.aliases));
      case 'ehlo/dismiss-nudge':
        return deps.store.dismissNudge(request.key);
```

In `src/gmail/background-client.ts`: add `GmailAlias` to the type import from `../types`, add to `BackgroundClient`:

```ts
  reportAliases(gmailAccount: string, aliases: GmailAlias[]): Promise<void>;
  dismissNudge(key: string): Promise<void>;
```

and to the returned object:

```ts
    reportAliases: (gmailAccount, aliases) =>
      ask({ type: 'ehlo/report-aliases', gmailAccount, aliases }),
    dismissNudge: (key) => ask({ type: 'ehlo/dismiss-nudge', key }),
```

- [ ] **Step 4: Implement the nudges and the banner action**

`src/send/alias-nudges.ts`:

```ts
import type { GmailAlias } from '../types';
import { aliasesAwaitingSetup } from './from-entries';

export interface AliasNudge {
  key: string;
  alias: GmailAlias;
  text: string;
}

export function aliasNudges(input: {
  gmailAccount: string;
  addresses: string[];
  gmailAliases: GmailAlias[];
  dismissed: string[];
  now: number;
}): AliasNudge[] {
  return aliasesAwaitingSetup(input)
    .map((alias) => ({
      key: `${input.gmailAccount.toLowerCase()}|${alias.address.toLowerCase()}`,
      alias,
      text: `Gmail may stop sending as ${alias.address} in January 2027. Set it up in ehlo to keep using it.`,
    }))
    .filter((nudge) => !input.dismissed.includes(nudge.key));
}
```

`src/gmail/page-banner.ts`, the whole file:

```ts
export type BannerKind = 'problem' | 'info';

export interface BannerOptions {
  kind?: BannerKind;
  action?: { label: string; run(): void };
  onDismiss?: () => void;
}

export interface PageBanner {
  show(key: string, message: string, options?: BannerOptions): void;
  hide(key: string): void;
}

interface Row {
  element: HTMLElement;
  text: HTMLElement;
  action: HTMLButtonElement;
  options: BannerOptions;
}

export function createPageBanner(doc: Document): PageBanner {
  const container = doc.createElement('div');
  container.className = 'ehlo-banners';
  const rows = new Map<string, Row>();
  const dismissed = new Map<string, string>();

  function button(label: string): HTMLButtonElement {
    const created = doc.createElement('button');
    created.type = 'button';
    created.className = 'ehlo-button';
    created.textContent = label;
    return created;
  }

  function remove(key: string): void {
    rows.get(key)?.element.remove();
    rows.delete(key);
    if (rows.size === 0) container.remove();
  }

  function addRow(key: string): Row {
    const element = doc.createElement('div');
    element.className = 'ehlo-banner';
    element.setAttribute('role', 'alert');

    const text = doc.createElement('span');
    const action = button('');
    const dismiss = button('Dismiss');
    const row: Row = { element, text, action, options: {} };

    action.addEventListener('click', () => row.options.action?.run());
    dismiss.addEventListener('click', () => {
      dismissed.set(key, text.textContent ?? '');
      const onDismiss = row.options.onDismiss;
      remove(key);
      onDismiss?.();
    });

    element.append(text, action, dismiss);
    container.append(element);
    if (!container.isConnected) doc.body.append(container);
    rows.set(key, row);
    return row;
  }

  return {
    show(key, message, options = {}) {
      if (dismissed.get(key) === message) return;
      const row = rows.get(key) ?? addRow(key);
      row.options = options;
      row.text.textContent = message;
      row.element.classList.toggle('ehlo-banner-info', options.kind === 'info');
      if (options.action) {
        row.action.textContent = options.action.label;
        if (!row.action.isConnected) row.text.after(row.action);
      } else {
        row.action.remove();
      }
    },
    hide(key) {
      dismissed.delete(key);
      remove(key);
    },
  };
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/send src/settings src/background src/gmail/background-client.test.ts src/gmail/page-banner.test.ts`
Expected: PASS.

- [ ] **Step 6: Wire the content script**

In `src/gmail/content.ts`:

1. Add the imports:

```ts
import { aliasNudges } from '../send/alias-nudges';
import type { ComposeConfig, GmailAlias } from '../types';
```

2. In `notify`, change `banner.show(key, notice.text, 'info');` to `banner.show(key, notice.text, { kind: 'info' });`.

3. Inside `start`, after `let noticesShown = 0;`, add:

```ts
  let pageConfig: ComposeConfig | null = null;
  let aliasesSeen: GmailAlias[] = [];
  let aliasesReported = '';

  function warn(what: string): (error: unknown) => void {
    return (error) => console.warn(`ehlo: could not ${what}`, error);
  }

  function showNudges(gmailAccount: string): void {
    if (pageConfig === null) return;
    const nudges = aliasNudges({
      gmailAccount,
      addresses: pageConfig.identities.map((identity) => identity.address),
      gmailAliases: aliasesSeen,
      dismissed: pageConfig.dismissedNudges,
      now: Date.now(),
    });
    for (const nudge of nudges) {
      banner.show(`nudge:${nudge.key}`, nudge.text, {
        kind: 'info',
        action: {
          label: 'Set up',
          run: () => {
            client.openSetup({ gmailAccount, ...nudge.alias }).catch(warn('open the options page'));
          },
        },
        onDismiss: () => {
          client.dismissNudge(nudge.key).catch(warn('remember the dismissed notice'));
        },
      });
    }
  }

  function noteAliases(gmailAccount: string, aliases: GmailAlias[]): void {
    const serialized = JSON.stringify(aliases);
    if (serialized === aliasesReported) return;
    aliasesReported = serialized;
    aliasesSeen = aliases;
    client.reportAliases(gmailAccount, aliases).catch(warn('report Gmail’s aliases'));
    showNudges(gmailAccount);
  }
```

4. In the `client.loadConfig(gmailAccount).then(` success callback, add after the `accountUsesEhlo` line:

```ts
          pageConfig = config;
          showNudges(gmailAccount);
```

5. In the compose view handler, after `claimed.add(element);`, add:

```ts
        noteAliases(gmailAccount, compose.gmailFromChoices());
```

6. Replace the two existing `.catch((error: unknown) => { console.warn(…) })` blocks in the flow's `rememberFrom` and `openSetup` with `.catch(warn('remember the From choice'))` and `.catch(warn('open the options page'))`.

- [ ] **Step 7: Offer the aliases in the options page**

In `src/options/options.html`, add directly above `<form id="identity-form">`:

```html
        <ul id="found-in-gmail"></ul>
```

In `src/options/options.ts`:

1. Add the imports:

```ts
import { aliasesAwaitingSetup, entryLabel } from '../send/from-entries';
import { parseSetupFragment } from '../settings/setup-link';
import type { SetupRequest } from '../settings/setup-link';
```

2. Add these functions before `addConnection`:

```ts
function fillAddressForm(request: SetupRequest): void {
  element<HTMLInputElement>('identity-gmail').value = request.gmailAccount;
  element<HTMLInputElement>('identity-address').value = request.address;
  element<HTMLInputElement>('identity-name').value = request.name;
  element('identity-error').textContent = '';
  element<HTMLSelectElement>('identity-connection').focus();
}

async function renderFoundInGmail(): Promise<void> {
  const [aliasesByAccount, identities] = await Promise.all([
    store.getGmailAliases(),
    store.getIdentities(),
  ]);
  const items = Object.entries(aliasesByAccount).flatMap(([gmailAccount, gmailAliases]) =>
    aliasesAwaitingSetup({
      gmailAccount,
      addresses: identities
        .filter((identity) => sameAddress(identity.gmailAccount, gmailAccount))
        .map((identity) => identity.address),
      gmailAliases,
      now: Date.now(),
    }).map((alias) => {
      const item = document.createElement('li');
      item.append(
        text(
          'span',
          `${entryLabel(alias)} · found in Gmail for ${gmailAccount} · Gmail may stop sending it in January 2027`,
        ),
        button('Set up', async () => fillAddressForm({ gmailAccount, ...alias })),
      );
      return item;
    }),
  );
  element('found-in-gmail').replaceChildren(...items);
}
```

3. Call `await renderFoundInGmail();` at the end of `addIdentity` and at the end of the Remove handler in `renderIdentities`.

4. Replace the last line of the file with:

```ts
void Promise.all([
  renderConnections(),
  renderIdentities(),
  renderSettings(),
  renderFoundInGmail(),
]).then(() => {
  const request = parseSetupFragment(location.hash);
  if (request) fillAddressForm(request);
});
```

- [ ] **Step 8: Format, check, build and commit**

```bash
npm run format
npm run check
npm run build
```

Expected: all pass.

```bash
git add src/types.ts src/send/send-flow.ts src/send/send-flow.test.ts src/send/alias-nudges.ts src/send/alias-nudges.test.ts src/settings/schema.ts src/settings/schema.test.ts src/settings/store.ts src/settings/store.test.ts src/background/protocol.ts src/background/protocol.test.ts src/background/router.ts src/background/router.test.ts src/gmail/background-client.ts src/gmail/background-client.test.ts src/gmail/page-banner.ts src/gmail/page-banner.test.ts src/gmail/content.ts src/options/options.html src/options/options.ts
git commit -m "Offer to move the aliases Gmail already has

ehlo can see the aliases in Gmail's own From menu. It stores the
latest list per account, shows a one-time notice for each alias that
may stop working in January, and lists them in the options with a
button that fills in the address form. What a page reports is cleaned
and bounded before it is stored, because the page is not trusted."
```

---

### Task 6: Guides, checklist and the first look in Gmail

**Files:**
- Modify: `docs/setup.md`, `docs/manual-test.md`

**Interfaces:**
- Consumes: the built extension.
- Produces: documents that match the new From control.

- [ ] **Step 1: Update `docs/setup.md`**

Replace section "## 4. Tell ehlo about your address" with:

```markdown
## 4. Tell ehlo about your address

1. On ehlo's card at `chrome://extensions`, open **Details → Extension options**.
2. Under **Connections**, paste the Resend key and press **Add connection**. Give it a label
   if you will have more than one, for example the domain it is limited to.
3. Under **Sending addresses**, add an address: the Gmail account it belongs to, the address
   on your domain, the name recipients should see, optionally a reply-to address, and the
   connection to send it through. If ehlo has already seen the address in Gmail's own "Send
   mail as" list, it is offered above the form: press **Set up** and the fields are filled in.
4. Press **Send test message**. A message from your address should arrive in Gmail within a
   few seconds.

A second domain needs its own key, because a key with "Sending access" is limited to one
domain. Add another connection for it and choose that connection for the addresses on that
domain.
```

In section "## 5. Use it", replace the first paragraph, its three-item list and the paragraph that begins "Until January 2027" with:

```markdown
Reload Gmail. Compose windows now have one **From** control. It lists your Gmail address, the
addresses you added to ehlo, and any other address Gmail itself can still send as. Each entry
says how it is sent:

- **Gmail**: Gmail sends the message itself, exactly as before.
- **ehlo · Resend**: ehlo sends the message through Resend. For a few seconds you can cancel.
  While such an address is selected, a small "as you@yourdomain.com" marker sits beside the
  Send button.
- **Gmail · may end Jan 2027**: an address Gmail still sends for you today but may stop
  sending in January. **Set up** next to it moves it to ehlo.

When you reply to a message that was sent to one of your own addresses, that address is
selected for you. An address that is in both Gmail and ehlo is listed once, and ehlo sends it.

A compose window that still shows Gmail's own plain From row, or none at all, is one ehlo is
not attached to. It sends through Gmail.
```

- [ ] **Step 2: Update `docs/manual-test.md`**

In "Before you start", replace the bullet about the options with:

```markdown
- In ehlo's options: a connection with a Resend key, one custom address for this Gmail account
  using it, undo set to 5 seconds, blind copy on.
- If you can, a Gmail account that still has the same address under Gmail's own "Send mail
  as". Items 37 to 44 need it; the others do not.
```

Append:

```markdown
## One From control

37. **One row.** Open a compose window in an account that has the address both in Gmail's
    "Send mail as" and in ehlo.
    Expected: a single From row, lined up with To. It shows your Gmail address or your custom
    address, with a coloured dot for the custom one.
38. **The list.** Open the control.
    Expected: the Gmail address marked "Gmail", the custom address once, marked
    "ehlo · Resend". Arrow keys move, Enter chooses, Escape closes.
39. **Who sends.** Send one message with the Gmail entry and one with the ehlo entry.
    Expected: the first is in Gmail's Sent folder. The second arrives from the custom address
    and is not in Sent, and its copy arrives in the inbox.
40. **The chip.** Select the ehlo entry.
    Expected: "as <address>" beside the Send button, level with it, not covering any button.
    It disappears when the Gmail entry is selected. Check a compose window, an inline reply,
    and a compose window narrowed as far as it goes.
41. **Nothing moves.** With the chip showing and an error showing (trigger item 12), check the
    bottom of the window.
    Expected: the Send button is fully in view.
42. **Collapsing.** Click into the message body.
    Expected: the address area collapses the way it does in plain Gmail, with no stray
    "Recipients" line beside an open To row.
43. **Reply.** Reply to a message that was sent to the custom address.
    Expected: the ehlo entry is selected without your doing anything.
44. **Fallback keeps your address.** With the ehlo entry selected, trigger item 11.
    Expected: the button reads "Send through Gmail as <custom address> instead". Pressing it
    sends through Gmail from the custom address, not from the Gmail address.
45. **An account without the alias.** Do 37 to 40 in an account where the address exists only
    in ehlo.
    Expected: the same single row. The fallback button names the Gmail address.
46. **A Gmail-only alias.** If the account has an alias ehlo does not have, open the control.
    Expected: it is listed last, marked "Gmail · may end Jan 2027", with "Set up". Choosing it
    sends through Gmail from that alias. "Set up" opens ehlo's options with the address filled
    in. A notice at the bottom of Gmail offers the same, once, and stays away after Dismiss.
47. **Two keys.** Add a second connection and an address on a second domain that uses it.
    Send from each address.
    Expected: both arrive. Remove the second connection's key in Resend and send again from
    that address: Resend's rejection is shown, and the first address still works.
48. **An install from before connections.** Only if you have one: after updating, open the
    options.
    Expected: one connection labelled "Resend", and every address listed as sending through
    it.
```

- [ ] **Step 3: Format, check and commit**

```bash
npm run format
npm run check
git add docs/setup.md docs/manual-test.md
git commit -m "Describe the single From control in the guides

The setup guide now explains connections and what each marker in the
From list means, and the checklist covers the transition case every
user is in until January."
```

- [ ] **Step 4: First look in Gmail (done by the person signed in to Gmail)**

```bash
npm run build
```

1. At `chrome://extensions`, reload ehlo, with the spike switched off. Reload Gmail.
2. Open ehlo's options. Expected: your old key appears as one connection labelled "Resend", and `you@yourdomain.com` sends through it.
3. Run checklist items 37 to 44.

For each item that fails: reproduce it, write a failing unit test where a unit test can capture the cause, fix it under superpowers:systematic-debugging, and re-run the item. Three of these were left open by the probe and are the likeliest to need a fix: item 40 (where the chip sits in a narrow window), item 41 (whether an error notice pushes the Send row) and item 42 (whether the address area collapses with ehlo's row in it). Commit each fix on its own with the item number in the message body.

---

## After this plan

The second build: the redesigned options page as address cards, per-address signatures, the domain check, the Gmail filter file, and changing an address's colour. Its plan is written once this build has run in real Gmail. The manual checklist of the Gmail plan (items 1 to 36) is still to be run in full, and is best run after this build, since items about the From row change with it.
