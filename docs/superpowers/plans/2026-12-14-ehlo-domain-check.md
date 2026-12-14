# Domain Check and Getting Started Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a new user get from "I have a domain" to a working address without leaving ehlo guessing: a "Check domain" button that shows which DNS records the outside world can see, four getting-started steps on the first-run card, and guides for any DNS provider and for Cloudflare.

**Architecture:** Reading a DNS answer, the rules for what to look up, and the check itself are pure functions tested without a network. One small wrapper asks Google's public DNS service. The options page gains a panel and a chip on each address card; the toolbar panel shows the most serious thing about each address. Nothing changes inside Gmail.

**Tech Stack:** TypeScript 6, esbuild, Vitest 5 (jsdom per file with `// @vitest-environment jsdom`), Chrome MV3. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-12-ehlo-unified-from-design.md`, sections 3.10, 3.11, 3.13, 3.15, 3.18, 4.2, 5. Signatures (3.7) are the next plan and are **not** part of this one.

**Branch:** create `domain-check` from `main` before Task 1.

## Global Constraints

- American spelling in every string, comment, test name, doc and commit message.
- The product name is always lowercase `ehlo`.
- No new dependencies. No new permissions or host permissions in `manifest.json`: `https://dns.google/resolve` answers any page, so none is needed.
- The DNS service is asked only when the user presses "Check domain". Never on page load, never after adding an address, never from the service worker or the content script.
- Only a domain name is ever sent to the DNS service. Never an address, a key or anything about a message.
- A check that could not reach the DNS service stores nothing and leaves the previous result in place.
- A missing DNS record never raises the toolbar badge. It shows on the card and in the toolbar panel.
- Record values returned by DNS are never shown. Names, states and ehlo's own advice are, through `textContent` only.
- Resend's record names, exactly: DKIM is a TXT record at `resend._domainkey.<domain>`; SPF is a TXT record at `send.<domain>` starting `v=spf1`; DMARC is a TXT record at `_dmarc.<domain>` starting `v=DMARC1`.
- Links, exactly: `https://resend.com/domains`, `https://resend.com/api-keys`, `https://github.com/momentmaker/ehlo/blob/main/docs/setup.md`, `https://github.com/momentmaker/ehlo/blob/main/docs/dns-cloudflare.md`.
- Comments say why, never what. No commented-out code.
- Stage files by name. Never `git add -A` or `git add .`. Never `--no-verify`.
- Every commit message ends with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. An address on a subdomain (`me@mail.example.co.uk`): DMARC is looked for at the subdomain and then at each parent, and a record at a parent counts as found. Test in Task 1.
2. DNS answers in their real shapes: a TXT value wrapped in quotes, a long value split into several quoted strings, and an alias (CNAME) entry ahead of the TXT entry, as on a domain using Resend's newer setup. Test in Task 1.
3. The DNS service unreachable, answering with an error status, or answering with something that is not the expected JSON: the user is told the check could not run, nothing is stored, and an earlier result stays. Test in Task 2.
4. An address whose letters differ in case, or that is changed after a check: the domain is lowercased before lookup, and a stored check is forgotten with the address or when it changes. Test in Tasks 1 and 2.
5. "Check domain" pressed twice quickly: one check runs. Test in Task 3.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/domain/dns-answer.ts` (new) | Turning the DNS service's JSON into TXT strings |
| `src/domain/domain-check.ts` (new) | The rule shape, the DMARC rule, and running rules against a lookup |
| `src/domain/dns-google.ts` (new) | Asking Google's public DNS service for TXT records |
| `src/providers/resend-dns.ts` (new) | The records Resend needs |
| `src/status/health.ts` (changed) | Domain health, the one chip for the toolbar panel, the next step for a card |
| `src/options/actions.ts` (changed) | The "Check domain" action |
| `src/options/address-views.ts` (changed) | The button, the chip and the panel on the card |
| `src/options/getting-started.ts` (new) | The four steps and the new-domain hint |
| `docs/setup.md`, `docs/dns-cloudflare.md` (new) | The guides |

---

### Task 1: Reading DNS answers and checking a domain

**Files:**
- Create: `src/domain/dns-answer.ts`, `src/domain/dns-answer.test.ts`
- Create: `src/domain/domain-check.ts`, `src/domain/domain-check.test.ts`
- Create: `src/domain/dns-google.ts`, `src/domain/dns-google.test.ts`
- Create: `src/providers/resend-dns.ts`, `src/providers/resend-dns.test.ts`
- Modify: `src/providers/registry.ts`, `src/providers/registry.test.ts`

**Interfaces:**
- Produces:
  - `src/domain/dns-answer.ts`: `readTxtAnswer(body: unknown): string[] | null` (null: the service had no usable answer).
  - `src/domain/domain-check.ts`: `type CheckKey = 'dkim' | 'spf' | 'dmarc'`; `type CheckState = 'found' | 'missing' | 'unclear'`; `interface DnsRule { key: CheckKey; label: string; names(domain: string): string[]; matches(record: string): boolean; whenAbsent: 'missing' | 'unclear'; advice(domain: string): string }`; `interface CheckLine { key: CheckKey; label: string; state: CheckState; name: string; advice: string | null }`; `interface DomainCheck { at: number; domain: string; lines: CheckLine[] }`; `type TxtLookup = (name: string) => Promise<string[] | null>`; `domainOf(address: string): string`; `DMARC_RULE: DnsRule`; `checkDomain(domain: string, rules: DnsRule[], lookup: TxtLookup, now: number): Promise<DomainCheck>`.
  - `src/domain/dns-google.ts`: `createTxtLookup(fetchFn: typeof fetch): TxtLookup` (rejects when the service cannot be reached or answers with an error status).
  - `src/providers/resend-dns.ts`: `RESEND_DNS_RULES: DnsRule[]`.
  - `ProviderEntry.dnsRules: DnsRule[]` in `src/providers/registry.ts`.

- [ ] **Step 1: Write the failing tests**

Create `src/domain/dns-answer.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { readTxtAnswer } from './dns-answer';

const TXT = 16;
const CNAME = 5;

describe('readTxtAnswer', () => {
  it('returns the TXT records of an answer', () => {
    const body = {
      Status: 0,
      Answer: [{ name: '_dmarc.example.com.', type: TXT, TTL: 300, data: 'v=DMARC1; p=none;' }],
    };
    expect(readTxtAnswer(body)).toEqual(['v=DMARC1; p=none;']);
  });

  it('removes the quotes some answers come in', () => {
    const body = { Status: 0, Answer: [{ type: TXT, data: '"v=DMARC1; p=none;"' }] };
    expect(readTxtAnswer(body)).toEqual(['v=DMARC1; p=none;']);
  });

  it('joins a record that was split into several strings', () => {
    const body = { Status: 0, Answer: [{ type: TXT, data: '"p=MIGfMA0G" "CSqGSIb3"' }] };
    expect(readTxtAnswer(body)).toEqual(['p=MIGfMA0GCSqGSIb3']);
  });

  it('reads through an alias to the TXT record at its end', () => {
    const body = {
      Status: 0,
      Answer: [
        { name: 'send.example.com.', type: CNAME, data: 'send.forge.rmta.net.' },
        { name: 'send.forge.rmta.net.', type: TXT, data: '"v=spf1 ip4:192.0.2.1 ~all"' },
      ],
    };
    expect(readTxtAnswer(body)).toEqual(['v=spf1 ip4:192.0.2.1 ~all']);
  });

  it('is empty when the name does not exist', () => {
    expect(readTxtAnswer({ Status: 3 })).toEqual([]);
  });

  it('is empty when the name exists without TXT records', () => {
    expect(readTxtAnswer({ Status: 0 })).toEqual([]);
  });

  it.each([{ Status: 2 }, { Status: 5 }, {}, { Answer: [] }, null, 'text'])(
    'has no answer for %j',
    (body) => {
      expect(readTxtAnswer(body)).toBeNull();
    },
  );

  it('skips entries it cannot read', () => {
    const body = {
      Status: 0,
      Answer: [null, { type: TXT }, { type: TXT, data: 5 }, { type: TXT, data: 'kept' }],
    };
    expect(readTxtAnswer(body)).toEqual(['kept']);
  });
});
```

Create `src/domain/domain-check.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { checkDomain, DMARC_RULE, domainOf } from './domain-check';
import type { DnsRule, TxtLookup } from './domain-check';

const NOW = Date.UTC(2026, 11, 14);

const SIGNING: DnsRule = {
  key: 'dkim',
  label: 'DKIM',
  names: (domain) => [`key._domainkey.${domain}`],
  matches: (record) => record.startsWith('p='),
  whenAbsent: 'missing',
  advice: (domain) => `Add the signing record for ${domain}.`,
};
const BOUNCES: DnsRule = {
  key: 'spf',
  label: 'SPF',
  names: (domain) => [`send.${domain}`],
  matches: (record) => record.startsWith('v=spf1'),
  whenAbsent: 'unclear',
  advice: () => 'It may be under another name.',
};

function lookupIn(zone: Record<string, string[] | null>) {
  return vi.fn<TxtLookup>(async (name) => (name in zone ? (zone[name] ?? null) : []));
}

describe('domainOf', () => {
  it('is the part after the @, in lower case', () => {
    expect(domainOf(' Me@Mail.Example.COM ')).toBe('mail.example.com');
  });
});

describe('checkDomain', () => {
  it('finds a record at the name the rule gives', async () => {
    const lookup = lookupIn({ 'key._domainkey.example.com': ['p=MIGf'] });
    const check = await checkDomain('example.com', [SIGNING], lookup, NOW);
    expect(check.lines).toEqual([
      { key: 'dkim', label: 'DKIM', state: 'found', name: 'key._domainkey.example.com', advice: null },
    ]);
  });

  it('reports a missing record, with what to do about it', async () => {
    const check = await checkDomain('example.com', [SIGNING], lookupIn({}), NOW);
    expect(check.lines[0]).toEqual({
      key: 'dkim',
      label: 'DKIM',
      state: 'missing',
      name: 'key._domainkey.example.com',
      advice: 'Add the signing record for example.com.',
    });
  });

  it('does not count a record of another kind at the same name', async () => {
    const lookup = lookupIn({ 'key._domainkey.example.com': ['v=spf1 ~all'] });
    const check = await checkDomain('example.com', [SIGNING], lookup, NOW);
    expect(check.lines[0]?.state).toBe('missing');
  });

  it('says unclear, not missing, when a rule says absence proves nothing', async () => {
    const check = await checkDomain('example.com', [BOUNCES], lookupIn({}), NOW);
    expect(check.lines[0]?.state).toBe('unclear');
    expect(check.lines[0]?.advice).toBe('It may be under another name.');
  });

  it('says unclear when the DNS service had no answer for the name', async () => {
    const lookup = lookupIn({ 'key._domainkey.example.com': null });
    const check = await checkDomain('example.com', [SIGNING], lookup, NOW);
    expect(check.lines[0]?.state).toBe('unclear');
  });

  it('looks for DMARC at each parent domain and stops at the first one found', async () => {
    const lookup = lookupIn({ '_dmarc.example.co.uk': ['v=DMARC1; p=none;'] });
    const check = await checkDomain('mail.example.co.uk', [DMARC_RULE], lookup, NOW);
    expect(check.lines[0]).toMatchObject({ state: 'found', name: '_dmarc.example.co.uk' });
    expect(lookup.mock.calls.map(([name]) => name)).toEqual([
      '_dmarc.mail.example.co.uk',
      '_dmarc.example.co.uk',
    ]);
  });

  it('reports DMARC as missing after trying every parent, naming the domain itself', async () => {
    const lookup = lookupIn({ '_dmarc.example.com': ['some other text'] });
    const check = await checkDomain('mail.example.com', [DMARC_RULE], lookup, NOW);
    expect(check.lines[0]).toMatchObject({
      state: 'missing',
      name: '_dmarc.mail.example.com',
      advice: 'Add a TXT record at _dmarc.mail.example.com with the value v=DMARC1; p=none;',
    });
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it('keeps the order of the rules, and records when and what was checked', async () => {
    const check = await checkDomain('example.com', [SIGNING, BOUNCES, DMARC_RULE], lookupIn({}), NOW);
    expect(check.at).toBe(NOW);
    expect(check.domain).toBe('example.com');
    expect(check.lines.map((line) => line.key)).toEqual(['dkim', 'spf', 'dmarc']);
  });

  it('lets a failure to reach the DNS service reach the caller', async () => {
    const lookup: TxtLookup = async () => {
      throw new Error('offline');
    };
    await expect(checkDomain('example.com', [SIGNING], lookup, NOW)).rejects.toThrow('offline');
  });
});
```

Create `src/domain/dns-google.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { createTxtLookup } from './dns-google';

function answering(status: number, body: unknown) {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
}

describe('createTxtLookup', () => {
  it('asks the DNS service for the TXT records of a name', async () => {
    const fetchFn = answering(200, { Status: 0, Answer: [{ type: 16, data: 'v=DMARC1; p=none;' }] });
    expect(await createTxtLookup(fetchFn)('_dmarc.example.com')).toEqual(['v=DMARC1; p=none;']);
    expect(String(fetchFn.mock.calls[0]?.[0])).toBe(
      'https://dns.google/resolve?name=_dmarc.example.com&type=TXT',
    );
  });

  it('sends nothing but the name', async () => {
    const fetchFn = answering(200, { Status: 3 });
    await createTxtLookup(fetchFn)('send.example.com');
    const init = fetchFn.mock.calls[0]?.[1];
    expect(init?.method ?? 'GET').toBe('GET');
    expect(init?.body).toBeUndefined();
    expect(init?.headers).toBeUndefined();
  });

  it('has no answer when the service replies with something else', async () => {
    expect(await createTxtLookup(answering(200, { hello: 'world' }))('x.example.com')).toBeNull();
  });

  it('fails when the service answers with an error status', async () => {
    await expect(createTxtLookup(answering(503, {}))('x.example.com')).rejects.toThrow('503');
  });

  it('fails when the service cannot be reached', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(createTxtLookup(fetchFn)('x.example.com')).rejects.toThrow('Failed to fetch');
  });

  it('fails when the reply is not JSON', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => new Response('<html>', { status: 200 }));
    await expect(createTxtLookup(fetchFn)('x.example.com')).rejects.toThrow();
  });
});
```

Create `src/providers/resend-dns.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { RESEND_DNS_RULES } from './resend-dns';

const [dkim, spf] = RESEND_DNS_RULES;

describe('the records Resend needs', () => {
  it('are the signing record and the bounce record, in that order', () => {
    expect(RESEND_DNS_RULES.map((rule) => rule.key)).toEqual(['dkim', 'spf']);
  });

  it('looks for the signing record where Resend puts it', () => {
    expect(dkim?.names('example.com')).toEqual(['resend._domainkey.example.com']);
    expect(dkim?.matches('p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCB')).toBe(true);
    expect(dkim?.matches('v=DKIM1; k=rsa; p=MIGfMA0GCSqGSIb3')).toBe(true);
    expect(dkim?.matches('v=spf1 include:amazonses.com ~all')).toBe(false);
    expect(dkim?.whenAbsent).toBe('missing');
  });

  it('looks for the bounce record under send, and treats its absence as unclear', () => {
    expect(spf?.names('example.com')).toEqual(['send.example.com']);
    expect(spf?.matches('v=spf1 include:amazonses.com ~all')).toBe(true);
    expect(spf?.matches('V=SPF1 ip4:192.0.2.1 ~all')).toBe(true);
    expect(spf?.matches('p=MIGfMA0G')).toBe(false);
    expect(spf?.whenAbsent).toBe('unclear');
  });

  it('names the domain in its advice', () => {
    expect(dkim?.advice('example.com')).toContain('example.com');
    expect(spf?.advice('example.com')).toContain('send.example.com');
  });
});
```

In `src/providers/registry.test.ts`, add `import { RESEND_DNS_RULES } from './resend-dns';` and append inside the `describe`:

```ts
  it('knows which DNS records each provider needs', () => {
    expect(PROVIDERS.resend.dnsRules).toBe(RESEND_DNS_RULES);
  });
```

(If that file does not import `PROVIDERS` yet, add it to its import from `./registry`.)

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/domain src/providers`
Expected: FAIL. `./dns-answer`, `./domain-check`, `./dns-google` and `./resend-dns` cannot be resolved.

- [ ] **Step 3: Implement**

Create `src/domain/dns-answer.ts`:

```ts
const NO_ERROR = 0;
const NO_SUCH_NAME = 3;
const TXT = 16;

// A long TXT value travels as several quoted strings that belong together.
function unquoted(data: string): string {
  if (!data.startsWith('"')) return data;
  const parts = data.match(/"((?:[^"\\]|\\.)*)"/g) ?? [];
  return parts.map((part) => part.slice(1, -1).replace(/\\(.)/g, '$1')).join('');
}

// Reads the JSON that https://dns.google/resolve returns. Null means the service gave no usable
// answer, which is different from an answer that holds no records.
export function readTxtAnswer(body: unknown): string[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const { Status, Answer } = body as { Status?: unknown; Answer?: unknown };
  if (Status === NO_SUCH_NAME) return [];
  if (Status !== NO_ERROR) return null;
  if (!Array.isArray(Answer)) return [];

  const records: string[] = [];
  for (const entry of Answer as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { type, data } = entry as { type?: unknown; data?: unknown };
    if (type === TXT && typeof data === 'string') records.push(unquoted(data));
  }
  return records;
}
```

Create `src/domain/domain-check.ts`:

```ts
export type CheckKey = 'dkim' | 'spf' | 'dmarc';
export type CheckState = 'found' | 'missing' | 'unclear';

export interface DnsRule {
  key: CheckKey;
  label: string;
  // The names to try, in order. The first that holds a matching record wins.
  names(domain: string): string[];
  matches(record: string): boolean;
  // 'unclear' is for a record a provider lets the user put elsewhere.
  whenAbsent: 'missing' | 'unclear';
  advice(domain: string): string;
}

export interface CheckLine {
  key: CheckKey;
  label: string;
  state: CheckState;
  // Where the record was found, or the first place it was looked for.
  name: string;
  advice: string | null;
}

export interface DomainCheck {
  at: number;
  domain: string;
  lines: CheckLine[];
}

// Resolves to the TXT records at a name, or null when the DNS service had no usable answer.
// Rejects when the service could not be reached.
export type TxtLookup = (name: string) => Promise<string[] | null>;

export function domainOf(address: string): string {
  return address
    .slice(address.lastIndexOf('@') + 1)
    .trim()
    .toLowerCase();
}

function withParents(domain: string): string[] {
  const labels = domain.split('.');
  const domains: string[] = [];
  for (let from = 0; labels.length - from >= 2; from += 1) domains.push(labels.slice(from).join('.'));
  return domains;
}

// A subdomain without a record of its own takes its parent's, so each parent is tried in turn.
export const DMARC_RULE: DnsRule = {
  key: 'dmarc',
  label: 'DMARC',
  names: (domain) => withParents(domain).map((parent) => `_dmarc.${parent}`),
  matches: (record) => /^v=DMARC1\b/i.test(record.trim()),
  whenAbsent: 'missing',
  advice: (domain) => `Add a TXT record at _dmarc.${domain} with the value v=DMARC1; p=none;`,
};

async function checkRule(rule: DnsRule, domain: string, lookup: TxtLookup): Promise<CheckLine> {
  const names = rule.names(domain);
  let unanswered = false;
  for (const name of names) {
    const records = await lookup(name);
    if (records === null) {
      unanswered = true;
      continue;
    }
    if (records.some((record) => rule.matches(record))) {
      return { key: rule.key, label: rule.label, state: 'found', name, advice: null };
    }
  }
  return {
    key: rule.key,
    label: rule.label,
    state: unanswered ? 'unclear' : rule.whenAbsent,
    name: names[0] ?? domain,
    advice: rule.advice(domain),
  };
}

export async function checkDomain(
  domain: string,
  rules: DnsRule[],
  lookup: TxtLookup,
  now: number,
): Promise<DomainCheck> {
  const lines: CheckLine[] = [];
  for (const rule of rules) lines.push(await checkRule(rule, domain, lookup));
  return { at: now, domain, lines };
}
```

Create `src/domain/dns-google.ts`:

```ts
import { readTxtAnswer } from './dns-answer';
import type { TxtLookup } from './domain-check';

const ENDPOINT = 'https://dns.google/resolve';
const ANSWER_WITHIN_MS = 10_000;

// Google's public DNS service answers requests from any page, so ehlo needs no permission for
// it. The request carries a domain name and nothing else.
export function createTxtLookup(fetchFn: typeof fetch): TxtLookup {
  return async (name) => {
    const response = await fetchFn(`${ENDPOINT}?name=${encodeURIComponent(name)}&type=TXT`, {
      signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
    });
    if (!response.ok) throw new Error(`The DNS service answered with status ${response.status}.`);
    return readTxtAnswer(await response.json());
  };
}
```

Create `src/providers/resend-dns.ts`:

```ts
import type { DnsRule } from '../domain/domain-check';

// From Resend's documentation, read on 2026-12-13. Resend lets the "send" name be changed, so a
// record that is not there may simply live elsewhere.
export const RESEND_DNS_RULES: DnsRule[] = [
  {
    key: 'dkim',
    label: 'DKIM',
    names: (domain) => [`resend._domainkey.${domain}`],
    matches: (record) => /(^|;)\s*p=[A-Za-z0-9+/]/.test(record),
    whenAbsent: 'missing',
    advice: (domain) =>
      `Resend's Domains page lists a TXT record named resend._domainkey for ${domain}. Add it where the domain's DNS is managed.`,
  },
  {
    key: 'spf',
    label: 'SPF',
    names: (domain) => [`send.${domain}`],
    matches: (record) => /^v=spf1\b/i.test(record.trim()),
    whenAbsent: 'unclear',
    advice: (domain) =>
      `No SPF record was found at send.${domain}. That is fine if Resend's Domains page shows another name for it. Otherwise add the records listed there.`,
  },
];
```

In `src/providers/registry.ts`, add the two imports, the field and its value:

```ts
import type { DnsRule } from '../domain/domain-check';
import type { ProviderName } from '../types';
import type { Provider } from './provider';
import { createResendProvider } from './resend';
import { RESEND_DNS_RULES } from './resend-dns';

export interface ProviderEntry {
  label: string;
  create(fetchFn: typeof fetch): Provider;
  // The DNS records this provider needs before it can send for a domain.
  dnsRules: DnsRule[];
}

export const PROVIDERS: Record<ProviderName, ProviderEntry> = {
  resend: { label: 'Resend', create: createResendProvider, dnsRules: RESEND_DNS_RULES },
};
```

(`providerLabel` below it is unchanged.)

- [ ] **Step 4: Run them to see them pass**

Run: `npx vitest run src/domain src/providers && npm run typecheck`
Expected: PASS: 13 answer tests, 10 check tests, 6 lookup tests, 4 Resend rule tests, and the registry test. No type errors. In the lookup test "sends nothing but the name", `init.signal` is present and that is fine: it is not sent anywhere.

- [ ] **Step 5: Ask the real service once**

Run: `curl -s 'https://dns.google/resolve?name=_dmarc.gmail.com&type=TXT' | head -c 300`
Expected: JSON with `"Status":0` and an `Answer` whose `data` starts with `v=DMARC1`. This confirms the shape `readTxtAnswer` was written for. If the shape differs, stop and record what came back in the ledger before going on.

- [ ] **Step 6: Run the whole check and commit**

Run: `npx prettier --write src/domain src/providers && npm run check`
Expected: PASS.

```bash
git add src/domain/dns-answer.ts src/domain/dns-answer.test.ts src/domain/domain-check.ts src/domain/domain-check.test.ts src/domain/dns-google.ts src/domain/dns-google.test.ts src/providers/resend-dns.ts src/providers/resend-dns.test.ts src/providers/registry.ts src/providers/registry.test.ts
git commit -m "Check a domain's mail records against what DNS really serves

A message from a new address was delivered and filed as spam because its
domain had no DMARC record, and nothing in ehlo could have said so. This
adds the reading of DNS answers, the records Resend needs, the DMARC rule
with its parent lookups, and one function that runs them.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 2: Keeping a check, its health, and the action

**Files:**
- Modify: `src/settings/store.ts`, `src/settings/store.test.ts`
- Modify: `src/status/health.ts`, `src/status/health.test.ts`
- Modify: `src/options/actions.ts`, `src/options/actions.test.ts`

**Interfaces:**
- Consumes: `DomainCheck`, `TxtLookup`, `checkDomain`, `domainOf`, `DMARC_RULE` (Task 1); `PROVIDERS[...].dnsRules` (Task 1).
- Produces:
  - Store: `getDomainChecks(): Promise<Record<string, DomainCheck>>`, `saveDomainCheck(identityId: string, check: DomainCheck): Promise<void>`; `forgetAddress` also removes the address's check.
  - `src/status/health.ts`: `interface DomainHealth { level: 'ok' | 'warn' | 'bad' | 'none'; label: string }`; `domainHealth(check: DomainCheck | undefined): DomainHealth`; `summaryChip(health: Health, domain: DomainHealth): { label: string; level: 'ok' | 'warn' | 'bad' | 'none' }`; `nextStepFor(lastTest: TestOutcome | undefined, check: DomainCheck | undefined): 'test' | 'domain' | null`.
  - `ActionDeps.lookupTxt: TxtLookup`; `Actions.checkDomain(id: string): Promise<DomainCheck | string>` (a string is why the check could not run).

- [ ] **Step 1: Write the failing tests**

Append to `src/settings/store.test.ts`:

```ts
describe('domain checks', () => {
  const CHECK = { at: 1, domain: 'example.com', lines: [] };

  it('starts with none', async () => {
    expect(await createStore(memoryArea()).getDomainChecks()).toEqual({});
  });

  it('keeps the latest check per address', async () => {
    const store = createStore(memoryArea());
    await store.saveDomainCheck('a', CHECK);
    await store.saveDomainCheck('a', { ...CHECK, at: 2 });
    await store.saveDomainCheck('b', CHECK);
    expect(await store.getDomainChecks()).toEqual({ a: { ...CHECK, at: 2 }, b: CHECK });
  });

  it('is forgotten together with the test result of a removed address', async () => {
    const store = createStore(memoryArea());
    await store.saveDomainCheck('a', CHECK);
    await store.saveDomainCheck('b', CHECK);
    await store.saveLastTest('a', { at: 1, ok: true, text: 'Sent' });
    await store.forgetAddress('a');
    expect(Object.keys(await store.getDomainChecks())).toEqual(['b']);
    expect(await store.getLastTests()).toEqual({});
  });
});
```

Append to `src/status/health.test.ts` (add `domainHealth, nextStepFor, summaryChip` to its import from `./health`, and `import type { CheckLine, DomainCheck } from '../domain/domain-check';`):

```ts
function line(key: CheckLine['key'], state: CheckLine['state']): CheckLine {
  return { key, label: key.toUpperCase(), state, name: `${key}.example.com`, advice: null };
}

function checkWith(...lines: CheckLine[]): DomainCheck {
  return { at: NOW, domain: 'example.com', lines };
}

describe('domainHealth', () => {
  it('says nothing before any check', () => {
    expect(domainHealth(undefined)).toEqual({ level: 'none', label: 'domain not checked' });
  });

  it('is fine when every record was found', () => {
    const check = checkWith(line('dkim', 'found'), line('spf', 'found'), line('dmarc', 'found'));
    expect(domainHealth(check)).toEqual({ level: 'ok', label: 'domain ok' });
  });

  it('is still fine when a record is only unclear', () => {
    const check = checkWith(line('dkim', 'found'), line('spf', 'unclear'), line('dmarc', 'found'));
    expect(domainHealth(check)).toEqual({ level: 'ok', label: 'domain ok' });
  });

  it('warns about a missing DMARC record', () => {
    const check = checkWith(line('dkim', 'found'), line('spf', 'found'), line('dmarc', 'missing'));
    expect(domainHealth(check)).toEqual({ level: 'warn', label: 'no DMARC' });
  });

  it('treats a missing signing record as the serious one', () => {
    const check = checkWith(line('dkim', 'missing'), line('spf', 'found'), line('dmarc', 'missing'));
    expect(domainHealth(check)).toEqual({ level: 'bad', label: 'no DKIM' });
  });
});

describe('summaryChip', () => {
  const ready = addressHealth({
    connection: CONNECTION,
    lastTest: { at: NOW, ok: true, text: 'Sent' },
    now: NOW,
  });
  const noKey = addressHealth({ connection: undefined, lastTest: undefined, now: NOW });
  const noDmarc = { level: 'warn' as const, label: 'no DMARC' };

  it('shows the address health when the domain is fine or unchecked', () => {
    expect(summaryChip(ready, { level: 'ok', label: 'domain ok' })).toEqual({
      label: 'ready',
      level: 'ok',
    });
    expect(summaryChip(ready, domainHealth(undefined))).toEqual({ label: 'ready', level: 'ok' });
  });

  it('shows a missing record ahead of "ready"', () => {
    expect(summaryChip(ready, noDmarc)).toEqual({ label: 'no DMARC', level: 'warn' });
  });

  it('shows a missing key or failed test ahead of a missing record', () => {
    expect(summaryChip(noKey, noDmarc)).toEqual({ label: 'no key', level: 'bad' });
  });
});

describe('nextStepFor', () => {
  const passed = { at: NOW, ok: true, text: 'Sent' };
  const failed = { at: NOW, ok: false, text: 'Rejected' };
  const checked = checkWith(line('dkim', 'found'));

  it('is the test until a test was sent', () => {
    expect(nextStepFor(undefined, undefined)).toBe('test');
    expect(nextStepFor(failed, checked)).toBe('test');
  });

  it('is the domain check once a test was sent', () => {
    expect(nextStepFor(passed, undefined)).toBe('domain');
  });

  it('is nothing once both are done', () => {
    expect(nextStepFor(passed, checked)).toBeNull();
  });
});
```

In `src/options/actions.test.ts`:

Add `import type { TxtLookup } from '../domain/domain-check';`. In `setup()`, add before `let minted = 0;`:

```ts
  const lookupTxt = vi.fn<TxtLookup>(async (name) =>
    name === 'resend._domainkey.one.example' ? ['p=MIGfMA0G'] : [],
  );
```

add `lookupTxt,` to the object passed to `createActions`, and change the `return` to `return { store, actions, sendTestMessage, lookupTxt };`. Then append:

```ts
describe('checkDomain', () => {
  it('looks up the provider records and DMARC for the address domain, and keeps the result', async () => {
    const { store, actions, lookupTxt } = setup();
    const check = await actions.checkDomain('i1');
    if (typeof check === 'string') throw new Error(check);
    expect(lookupTxt.mock.calls.map(([name]) => name)).toEqual([
      'resend._domainkey.one.example',
      'send.one.example',
      '_dmarc.one.example',
    ]);
    expect(check).toMatchObject({ at: NOW, domain: 'one.example' });
    expect(check.lines.map((line) => [line.key, line.state])).toEqual([
      ['dkim', 'found'],
      ['spf', 'unclear'],
      ['dmarc', 'missing'],
    ]);
    expect((await store.getDomainChecks()).i1).toEqual(check);
  });

  it('lowercases the domain before asking', async () => {
    const { actions, lookupTxt } = setup({
      identities: [{ ...FIRST, address: 'Me@ONE.Example' }],
      connections: [KEY],
    });
    await actions.checkDomain('i1');
    expect(lookupTxt.mock.calls[0]?.[0]).toBe('resend._domainkey.one.example');
  });

  it('says why and keeps the earlier result when the DNS service cannot be reached', async () => {
    const { store, actions, lookupTxt } = setup();
    const earlier = await actions.checkDomain('i1');
    lookupTxt.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const outcome = await actions.checkDomain('i1');
    expect(outcome).toBe(
      'ehlo could not reach the DNS service, so nothing was checked. TypeError: Failed to fetch',
    );
    expect((await store.getDomainChecks()).i1).toEqual(earlier);
  });

  it('stores nothing for an address that is gone', async () => {
    const { store, actions, lookupTxt } = setup();
    expect(await actions.checkDomain('gone')).toBe('This address was removed.');
    expect(lookupTxt).not.toHaveBeenCalled();
    expect(await store.getDomainChecks()).toEqual({});
  });

  it('still checks an address whose key is missing', async () => {
    const { actions } = setup({ identities: [FIRST], connections: [] });
    const check = await actions.checkDomain('i1');
    expect(typeof check).toBe('object');
  });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/settings/store.test.ts src/status/health.test.ts src/options/actions.test.ts`
Expected: FAIL. `getDomainChecks`, `domainHealth`, `summaryChip`, `nextStepFor` and `actions.checkDomain` do not exist.

- [ ] **Step 3: Implement the store part**

In `src/settings/store.ts`, add `import type { DomainCheck } from '../domain/domain-check';` and replace `forgetAddress` with these three methods:

```ts
    getDomainChecks(): Promise<Record<string, DomainCheck>> {
      return readRecord<DomainCheck>('domainChecks');
    },

    async saveDomainCheck(identityId: string, check: DomainCheck): Promise<void> {
      const all = await readRecord<DomainCheck>('domainChecks');
      await area.set({ domainChecks: { ...all, [identityId]: check } });
    },

    async forgetAddress(identityId: string): Promise<void> {
      const [tests, checks] = await Promise.all([
        readRecord<TestOutcome>('lastTests'),
        readRecord<DomainCheck>('domainChecks'),
      ]);
      const without = <T>(all: Record<string, T>): Record<string, T> =>
        Object.fromEntries(Object.entries(all).filter(([id]) => id !== identityId));
      await area.set({ lastTests: without(tests), domainChecks: without(checks) });
    },
```

- [ ] **Step 4: Implement the health part**

In `src/status/health.ts`, add `import type { DomainCheck } from '../domain/domain-check';` and append:

```ts
export interface DomainHealth {
  level: 'ok' | 'warn' | 'bad' | 'none';
  label: string;
}

// An unclear record does not count against a domain: for some records absence proves nothing.
export function domainHealth(check: DomainCheck | undefined): DomainHealth {
  if (!check) return { level: 'none', label: 'domain not checked' };
  const missing = check.lines.filter((line) => line.state === 'missing');
  const first = missing.find((line) => line.key === 'dkim') ?? missing[0];
  if (!first) return { level: 'ok', label: 'domain ok' };
  return { level: first.key === 'dkim' ? 'bad' : 'warn', label: `no ${first.label}` };
}

// The one chip the toolbar panel has room for: the most serious thing about an address.
export function summaryChip(
  health: Health,
  domain: DomainHealth,
): { label: string; level: 'ok' | 'warn' | 'bad' | 'none' } {
  if (health.level === 'bad') return { label: health.label, level: 'bad' };
  if (domain.level === 'bad' || domain.level === 'warn') return domain;
  return { label: health.label, level: health.level };
}

export function nextStepFor(
  lastTest: TestOutcome | undefined,
  check: DomainCheck | undefined,
): 'test' | 'domain' | null {
  if (!lastTest?.ok) return 'test';
  return check ? null : 'domain';
}
```

- [ ] **Step 5: Implement the action**

In `src/options/actions.ts`:

Add these imports in their alphabetical places:

```ts
import { checkDomain, DMARC_RULE, domainOf } from '../domain/domain-check';
import type { DomainCheck, TxtLookup } from '../domain/domain-check';
import { PROVIDERS } from '../providers/registry';
```

Add to `ActionDeps`:

```ts
  lookupTxt: TxtLookup;
```

Add this method after `sendTest` in the returned object:

```ts
    // A string is why the check could not run. Nothing is stored then, so an earlier result stays.
    async checkDomain(id: string): Promise<DomainCheck | string> {
      const { identities, connections } = await stored();
      const identity = identities.find((candidate) => candidate.id === id);
      if (!identity) return 'This address was removed.';

      const connection = connections.find((candidate) => candidate.id === identity.connectionId);
      const rules = [...PROVIDERS[connection?.provider ?? 'resend'].dnsRules, DMARC_RULE];
      let check: DomainCheck;
      try {
        check = await checkDomain(domainOf(identity.address), rules, deps.lookupTxt, deps.now());
      } catch (error) {
        return `ehlo could not reach the DNS service, so nothing was checked. ${String(error)}`;
      }
      await store.saveDomainCheck(id, check);
      return check;
    },
```

- [ ] **Step 6: Run them to see them pass, then the whole check**

Run: `npx prettier --write src/settings src/status src/options && npx vitest run src/settings/store.test.ts src/status/health.test.ts src/options/actions.test.ts && npm run typecheck`
Expected: the three test files pass. The type check reports exactly one error, in `src/options/options.ts`: `createActions` is called without `lookupTxt`. Fix it there by adding the import `import { createTxtLookup } from '../domain/dns-google';` and this line to the object passed to `createActions`:

```ts
  lookupTxt: createTxtLookup((input, init) => fetch(input, init)),
```

Run: `npm run check`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/settings/store.ts src/settings/store.test.ts src/status/health.ts src/status/health.test.ts src/options/actions.ts src/options/actions.test.ts src/options/options.ts
git commit -m "Keep a domain check with its address, and say what it means

The check is stored per address and forgotten with it. Its result becomes
a chip: fine, no DMARC, or no DKIM. A check that cannot reach the DNS
service says so and leaves the earlier result alone.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---
### Task 3: "Check domain" on the card, and the chip in the toolbar panel

**Files:**
- Create: `src/options/busy.ts`, `src/options/busy.test.ts`
- Modify: `src/options/address-views.ts`, `src/options/address-views.test.ts`
- Modify: `src/options/options.ts`, `src/options/options.css`
- Modify: `src/popup/panel-model.ts`, `src/popup/panel-model.test.ts`, `src/popup/panel-view.ts`, `src/popup/panel-view.test.ts`, `src/popup/popup.ts`

**Interfaces:**
- Consumes: `DomainCheck`, `CheckLine` (Task 1); `DomainHealth`, `domainHealth`, `summaryChip`, `nextStepFor`, `ago`, the store's `getDomainChecks`, `Actions.checkDomain` (Task 2).
- Produces:
  - `src/options/busy.ts`: `createBusy(): { has(id: string): boolean; run(id: string, work: () => Promise<void>): Promise<void> }`.
  - `src/options/address-views.ts`: `interface DomainView { health: DomainHealth; check: DomainCheck | undefined; when: string; open: boolean; checking: boolean; note: string | null }`; `CardModel` gains `domain: DomainView` and `nextStep: 'test' | 'domain' | null`; `CardActions` gains `onCheckDomain(): void`.
  - `src/popup/panel-model.ts`: `PanelInput` gains `domainChecks: Record<string, DomainCheck>`; `PanelRow` becomes `{ identity: Identity; chip: { label: string; level: 'ok' | 'warn' | 'bad' | 'none' } }`.

- [ ] **Step 1: Write the failing test for doing one thing at a time**

Create `src/options/busy.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { createBusy } from './busy';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((resolver) => {
    resolve = resolver;
  });
  return { promise, resolve };
}

describe('createBusy', () => {
  it('runs the work and is busy only while it runs', async () => {
    const busy = createBusy();
    const gate = deferred();
    const running = busy.run('a', () => gate.promise);
    expect(busy.has('a')).toBe(true);
    gate.resolve();
    await running;
    expect(busy.has('a')).toBe(false);
  });

  it('ignores a second request for the same thing while the first runs', async () => {
    const busy = createBusy();
    const gate = deferred();
    const work = vi.fn(() => gate.promise);
    const first = busy.run('a', work);
    const second = busy.run('a', work);
    gate.resolve();
    await Promise.all([first, second]);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('lets different things run side by side', async () => {
    const busy = createBusy();
    const work = vi.fn(async () => undefined);
    await Promise.all([busy.run('a', work), busy.run('b', work)]);
    expect(work).toHaveBeenCalledTimes(2);
  });

  it('is free again after the work fails, and passes the failure on', async () => {
    const busy = createBusy();
    await expect(
      busy.run('a', async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(busy.has('a')).toBe(false);
  });
});
```

- [ ] **Step 2: Run it to see it fail, then implement**

Run: `npx vitest run src/options/busy.test.ts`
Expected: FAIL, cannot resolve `./busy`.

Create `src/options/busy.ts`:

```ts
// Keeps a button's work from being started twice when it is pressed again before the page has
// been redrawn to show that it is running.
export function createBusy() {
  const running = new Set<string>();
  return {
    has: (id: string): boolean => running.has(id),
    async run(id: string, work: () => Promise<void>): Promise<void> {
      if (running.has(id)) return;
      running.add(id);
      try {
        await work();
      } finally {
        running.delete(id);
      }
    },
  };
}
```

Run: `npx vitest run src/options/busy.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 3: Update the card's tests and add the new ones**

In `src/options/address-views.test.ts`:

Add `import type { DomainCheck } from '../domain/domain-check';` and change the type import from `./address-views` line to also bring in the type: `import type { DomainView } from './address-views';`.

Below the `READY` constant add:

```ts
const DOMAIN_IDLE: DomainView = {
  health: { level: 'none', label: 'domain not checked' },
  check: undefined,
  when: '',
  open: false,
  checking: false,
  note: null,
};
const CHECK: DomainCheck = {
  at: 0,
  domain: 'one.example',
  lines: [
    { key: 'dkim', label: 'DKIM', state: 'found', name: 'resend._domainkey.one.example', advice: null },
    { key: 'spf', label: 'SPF', state: 'unclear', name: 'send.one.example', advice: 'It may be elsewhere.' },
    { key: 'dmarc', label: 'DMARC', state: 'missing', name: '_dmarc.one.example', advice: 'Add <b>it</b>.' },
  ],
};
const DOMAIN_CHECKED: DomainView = {
  health: { level: 'warn', label: 'no DMARC' },
  check: CHECK,
  when: '2 minutes ago',
  open: true,
  checking: false,
  note: null,
};
```

Replace the `NO_ACTIONS` constant with:

```ts
const NO_ACTIONS = {
  onTest: () => undefined,
  onCheckDomain: () => undefined,
  onEdit: () => undefined,
  onRemove: () => undefined,
};
```

In every model passed to `addressCard`, add `domain: DOMAIN_IDLE, nextStep: null` after the `testing:` property (eight places: each `testing: false` and the one `testing: true`).

In the test `runs each action from its button`, add `onCheckDomain: vi.fn(),` to its `actions` object, add `click(card, 'Check domain');` after `click(card, 'Send test');`, and add `expect(actions.onCheckDomain).toHaveBeenCalledTimes(1);`.

In the test about names for people who hear the page, the expected list becomes:

```ts
      'Send test for me@one.example',
      'Check domain for me@one.example',
      'Edit me@one.example',
      'Remove me@one.example',
```

In the test about marks for putting focus back, the expected list becomes `'test', 'domain', 'edit', 'remove'`.

Append inside `describe('addressCard', …)`:

```ts
  it('shows the domain chip once the domain was checked', () => {
    const card = addressCard(
      { identity: IDENTITY, health: READY, note: null, testing: false, domain: { ...DOMAIN_CHECKED, open: false }, nextStep: null },
      NO_ACTIONS,
    );
    expect(card.querySelector('.chip.warn')?.textContent).toBe('no DMARC');
    expect(card.querySelector('.checks')).toBeNull();
  });

  it('lists each record with its state, where it was looked for, and what to do', () => {
    const card = addressCard(
      { identity: IDENTITY, health: READY, note: null, testing: false, domain: DOMAIN_CHECKED, nextStep: null },
      NO_ACTIONS,
    );
    expect(card.textContent).toContain('Domain check · one.example · checked 2 minutes ago');
    const lines = [...card.querySelectorAll('.checks li')].map((item) => [
      item.querySelector('.chip')?.textContent,
      item.querySelector('.chip')?.className,
      item.querySelector('b')?.textContent,
      item.querySelector('.muted')?.textContent,
      item.querySelector('.advice')?.textContent ?? null,
    ]);
    expect(lines).toEqual([
      ['found', 'chip ok', 'DKIM', 'resend._domainkey.one.example', null],
      ['unclear', 'chip plain', 'SPF', 'send.one.example', 'It may be elsewhere.'],
      ['missing', 'chip warn', 'DMARC', '_dmarc.one.example', 'Add <b>it</b>.'],
    ]);
    expect(card.querySelector('.advice b')).toBeNull();
  });

  it('marks a missing signing record as the serious one', () => {
    const dkimMissing: DomainCheck = {
      ...CHECK,
      lines: [{ key: 'dkim', label: 'DKIM', state: 'missing', name: 'n', advice: 'Add it.' }],
    };
    const card = addressCard(
      { identity: IDENTITY, health: READY, note: null, testing: false, domain: { ...DOMAIN_CHECKED, check: dkimMissing }, nextStep: null },
      NO_ACTIONS,
    );
    expect(card.querySelector('.checks .chip')?.className).toBe('chip bad');
  });

  it('says why a check could not run, above the earlier result', () => {
    const card = addressCard(
      { identity: IDENTITY, health: READY, note: null, testing: false, domain: { ...DOMAIN_CHECKED, note: 'ehlo could not reach the DNS service.' }, nextStep: null },
      NO_ACTIONS,
    );
    const panel = card.querySelector('.sub') as HTMLElement;
    expect(panel.firstElementChild?.textContent).toBe('ehlo could not reach the DNS service.');
    expect(panel.querySelector('.checks')).not.toBeNull();
  });

  it('cannot start a second check while one is running', () => {
    const onCheckDomain = vi.fn();
    const card = addressCard(
      { identity: IDENTITY, health: READY, note: null, testing: false, domain: { ...DOMAIN_IDLE, checking: true }, nextStep: null },
      { ...NO_ACTIONS, onCheckDomain },
    );
    const check = card.querySelector('[data-action="domain"]') as HTMLButtonElement;
    expect(check.textContent).toBe('Checking…');
    expect(check.getAttribute('aria-disabled')).toBe('true');
    check.click();
    check.click();
    expect(onCheckDomain).not.toHaveBeenCalled();
  });

  it('makes the next step of a new address its main button', () => {
    const mainButtons = (nextStep: 'test' | 'domain' | null) =>
      [
        ...addressCard(
          { identity: IDENTITY, health: READY, note: null, testing: false, domain: DOMAIN_IDLE, nextStep },
          NO_ACTIONS,
        ).querySelectorAll('button.primary'),
      ].map((b) => b.textContent);
    expect(mainButtons('test')).toEqual(['Send test']);
    expect(mainButtons('domain')).toEqual(['Check domain']);
    expect(mainButtons(null)).toEqual([]);
  });
```

- [ ] **Step 4: Run it to see it fail**

Run: `npx vitest run src/options/address-views.test.ts`
Expected: FAIL. The six new tests fail and the three changed expectations fail: there is no "Check domain" button, chip or panel yet. (`npm run typecheck` also rejects `domain`, `nextStep` and `onCheckDomain`.)

- [ ] **Step 5: Implement the card**

In `src/options/address-views.ts`, replace the imports and everything from `export interface CardModel` up to (not including) `export function foundRow` with:

```ts
import type { CheckLine, DomainCheck } from '../domain/domain-check';
import { blindCopyAddress } from '../message/blind-copy';
import type { DomainHealth, Health } from '../status/health';
import type { GmailAlias, Identity } from '../types';
import { button, chip, dot, el } from '../ui/dom';
import type { ChipLevel } from '../ui/dom';

export interface DomainView {
  health: DomainHealth;
  check: DomainCheck | undefined;
  // When the check ran, in words: "just now", "2 days ago".
  when: string;
  open: boolean;
  checking: boolean;
  // Why the last attempt could not run, when it could not.
  note: string | null;
}

export interface CardModel {
  identity: Identity;
  health: Health;
  // What the last test said, when that is worth showing.
  note: string | null;
  testing: boolean;
  domain: DomainView;
  // The button a new address should press next. It is drawn as the main one.
  nextStep: 'test' | 'domain' | null;
}

export interface CardActions {
  onTest(): void;
  onCheckDomain(): void;
  onEdit(): void;
  onRemove(): void;
}

export interface AccountModel {
  gmailAccount: string;
  // 'none' is an account that has no ehlo address yet.
  copies: 'kept' | 'off' | 'none';
}

// While its work runs the button stays focusable, so a redraw can put focus back on it.
function workButton(
  labels: { idle: string; busy: string },
  state: { working: boolean; main: boolean },
  onPress: () => void,
): HTMLButtonElement {
  const created = button(
    state.working ? labels.busy : labels.idle,
    () => {
      if (!state.working) onPress();
    },
    state.main ? 'primary' : 'plain',
  );
  if (state.working) created.setAttribute('aria-disabled', 'true');
  return created;
}

function lineLevel(line: CheckLine): ChipLevel {
  if (line.state === 'found') return 'ok';
  if (line.state === 'unclear') return 'plain';
  return line.key === 'dkim' ? 'bad' : 'warn';
}

function domainPanel(view: DomainView): HTMLElement {
  const panel = el('div', { class: 'sub' });
  if (view.note !== null) panel.append(el('p', { class: 'note small', text: view.note }));
  if (view.check) {
    panel.append(
      el('div', {
        class: 'label',
        text: `Domain check · ${view.check.domain} · checked ${view.when}`,
      }),
      el(
        'ul',
        { class: 'checks' },
        view.check.lines.map((line) =>
          el('li', {}, [
            chip(line.state, lineLevel(line)),
            el('b', { text: line.label }),
            el('span', { class: 'muted', text: line.name }),
            ...(line.advice === null ? [] : [el('span', { class: 'advice small', text: line.advice })]),
          ]),
        ),
      ),
    );
  }
  return panel;
}

export function addressCard(model: CardModel, actions: CardActions): HTMLElement {
  const { identity, health, domain } = model;
  const test = workButton(
    { idle: 'Send test', busy: 'Sending…' },
    { working: model.testing, main: model.nextStep === 'test' },
    actions.onTest,
  );
  const check = workButton(
    { idle: 'Check domain', busy: 'Checking…' },
    { working: domain.checking, main: model.nextStep === 'domain' },
    actions.onCheckDomain,
  );
  const edit = button('Edit', actions.onEdit, 'quiet');
  const remove = button('Remove', actions.onRemove, 'quiet');
  test.setAttribute(
    'aria-label',
    `${model.testing ? 'Sending test' : 'Send test'} for ${identity.address}`,
  );
  check.setAttribute(
    'aria-label',
    `${domain.checking ? 'Checking domain' : 'Check domain'} for ${identity.address}`,
  );
  edit.setAttribute('aria-label', `Edit ${identity.address}`);
  remove.setAttribute('aria-label', `Remove ${identity.address}`);
  test.dataset.action = 'test';
  check.dataset.action = 'domain';
  edit.dataset.action = 'edit';
  remove.dataset.action = 'remove';

  const card = el('article', { class: 'box card', attrs: { 'data-id': identity.id } }, [
    el('div', { class: 'row' }, [
      dot(identity.color),
      el('b', { text: identity.displayName }),
      el('span', { class: 'muted', text: identity.address }),
      ...(identity.isDefault ? [chip('default', 'plain')] : []),
      el('span', { class: 'grow' }),
      chip(health.detail, health.level),
      ...(domain.health.level === 'none' ? [] : [chip(domain.health.label, domain.health.level)]),
    ]),
  ]);
  if (model.note !== null) {
    card.append(el('p', { class: 'note small', text: model.note }));
  }
  card.append(
    el('div', { class: 'row actions' }, [test, check, el('span', { class: 'grow' }), edit, remove]),
  );
  if (domain.open) card.append(domainPanel(domain));
  return card;
}

```

- [ ] **Step 6: Run it to see it pass**

Run: `npx prettier --write src/options && npx vitest run src/options/address-views.test.ts`
Expected: PASS, every test including the six new ones.

- [ ] **Step 7: Wire the page**

In `src/options/options.ts`:

Add these imports in their alphabetical places, extending the existing `../status/health` import:

```ts
import { addressHealth, ago, domainHealth, nextStepFor } from '../status/health';
import { createBusy } from './busy';
```

Replace the line `const testing = new Set<string>();` with:

```ts
const testing = createBusy();
const checking = createBusy();
const domainOpen = new Set<string>();
const domainNotes = new Map<string, string>();
```

Replace the whole `runTest` function with:

```ts
async function runTest(identity: Identity): Promise<void> {
  const { id } = identity;
  try {
    await testing.run(id, async () => {
      notes.delete(id);
      await renderAddresses();
      const outcome = await actions.sendTest(id);
      notes.set(id, outcome.text);
      region('announcer').textContent = `${identity.address}: ${outcome.text}`;
    });
  } finally {
    await renderAddresses();
  }
}

async function runDomainCheck(identity: Identity): Promise<void> {
  const { id } = identity;
  try {
    await checking.run(id, async () => {
      domainOpen.add(id);
      domainNotes.delete(id);
      await renderAddresses();
      const outcome = await actions.checkDomain(id);
      if (typeof outcome === 'string') domainNotes.set(id, outcome);
      const said =
        typeof outcome === 'string' ? outcome : `Domain checked: ${domainHealth(outcome).label}.`;
      region('announcer').textContent = `${identity.address}: ${said}`;
    });
  } finally {
    await renderAddresses();
  }
}
```

In `removeAddress`, after `notes.delete(identity.id);` add:

```ts
  domainOpen.delete(identity.id);
  domainNotes.delete(identity.id);
```

In `renderAddresses`, add `store.getDomainChecks(),` as the last entry of the `Promise.all` and `domainChecks` as the last name in its destructuring. Then replace the statement that starts `const cards = group.identities.map((identity) => {` (through its closing `});`) with:

```ts
    const cards = group.identities.map((identity) => {
      const lastTest = lastTests[identity.id];
      const check = domainChecks[identity.id];
      const health = addressHealth({
        connection: connections.find((connection) => connection.id === identity.connectionId),
        lastTest,
        now,
      });
      const failedBefore = lastTest !== undefined && !lastTest.ok ? lastTest.text : null;
      return addressCard(
        {
          identity,
          health,
          note: notes.get(identity.id) ?? failedBefore,
          testing: testing.has(identity.id),
          domain: {
            health: domainHealth(check),
            check,
            when: check ? ago(check.at, now) : '',
            open: domainOpen.has(identity.id),
            checking: checking.has(identity.id),
            note: domainNotes.get(identity.id) ?? null,
          },
          nextStep: nextStepFor(lastTest, check),
        },
        {
          onTest: () => run('send the test', () => runTest(identity)),
          onCheckDomain: () => run('check the domain', () => runDomainCheck(identity)),
          onEdit: () => openForm(identity.id, {}),
          onRemove: () => run('remove the address', () => removeAddress(identity)),
        },
      );
    });
```

In `src/options/options.css`, add after the `.note` rule:

```css
.sub {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}

.checks {
  display: grid;
  gap: 8px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.checks li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
}

.advice {
  flex-basis: 100%;
  color: var(--quiet);
}
```

- [ ] **Step 8: Change the toolbar panel's tests**

In `src/popup/panel-model.test.ts`:

- In `input()`, add `domainChecks: {},` after `lastTests: {},`.
- In the first test, change `row.health.label` to `row.chip.label`.
- Append inside the `describe`:

```ts
  it('shows a missing DNS record ahead of "ready"', () => {
    const panel = buildPanel(
      input({
        lastTests: { i1: { at: NOW, ok: true, text: 'Sent' } },
        domainChecks: {
          i1: {
            at: NOW,
            domain: 'one.example',
            lines: [{ key: 'dmarc', label: 'DMARC', state: 'missing', name: 'n', advice: 'a' }],
          },
        },
      }),
    );
    expect(panel.groups[0]?.rows[0]?.chip).toEqual({ label: 'no DMARC', level: 'warn' });
  });
```

In `src/popup/panel-view.test.ts`, remove the `READY` constant, and in `model()` change the row to `{ identity: MINE, chip: { label: 'ready', level: 'ok' } }`. Append inside the `describe`:

```ts
  it('shows a warning chip as a warning', () => {
    const groups = [
      {
        gmailAccount: 'me@gmail.com',
        rows: [{ identity: MINE, chip: { label: 'no DMARC', level: 'warn' as const } }],
        awaiting: [],
      },
    ];
    const root = render(model({ groups }), actions());
    expect(root.querySelector('.chip.warn')?.textContent).toBe('no DMARC');
  });
```

- [ ] **Step 9: Run them to see them fail**

Run: `npx vitest run src/popup`
Expected: FAIL. Rows still carry `health`, so `row.chip` is undefined.

- [ ] **Step 10: Implement the panel's chip**

In `src/popup/panel-model.ts`:

- Add `import type { DomainCheck } from '../domain/domain-check';` and change the health import to `import { addressHealth, domainHealth, summaryChip } from '../status/health';` (drop the `Health` type import).
- Add `domainChecks: Record<string, DomainCheck>;` to `PanelInput` after `lastTests`.
- Replace `PanelRow` with:

```ts
export interface PanelRow {
  identity: Identity;
  // The most serious thing about the address.
  chip: { label: string; level: 'ok' | 'warn' | 'bad' | 'none' };
}
```

- In `buildPanel`, add `domainChecks` to the destructuring of `input`, and replace the `rows:` property with:

```ts
      rows: group.identities.map((identity) => ({
        identity,
        chip: summaryChip(
          addressHealth({
            connection: connections.find((connection) => connection.id === identity.connectionId),
            lastTest: lastTests[identity.id],
            now,
          }),
          domainHealth(domainChecks[identity.id]),
        ),
      })),
```

In `src/popup/panel-view.ts`, change `group.rows.map(({ identity, health }) =>` to `group.rows.map(({ identity, chip: summary }) =>` and `chip(health.label, health.level),` to `chip(summary.label, summary.level),`.

In `src/popup/popup.ts`, add `store.getDomainChecks(),` as the last entry of the `Promise.all` in `render`, `domainChecks` as the last destructured name, and `domainChecks` to the object passed to `buildPanel`.

- [ ] **Step 11: Run the whole check and build**

Run: `npx prettier --write src && npm run check && npm run build`
Expected: PASS, and the build succeeds.

- [ ] **Step 12: Look at the card**

Render the options page from `dist/` with sample data in a headless browser, as the look plan's Task 7 Step 14 did, adding to the sample data a `domainChecks` entry for one address with DKIM found, SPF unclear and DMARC missing. The panel only shows after a press, so for this look temporarily start `domainOpen` with that address's id in the scratch copy of `options.js`, or accept seeing the chip alone.
Expected: the card shows a "no DMARC" chip beside the test chip and a "Check domain" button beside "Send test". Fix any layout problem (a chip row that overflows, a button row that wraps badly) before committing.

- [ ] **Step 13: Commit**

```bash
git add src/options/busy.ts src/options/busy.test.ts src/options/address-views.ts src/options/address-views.test.ts src/options/options.ts src/options/options.css src/popup/panel-model.ts src/popup/panel-model.test.ts src/popup/panel-view.ts src/popup/panel-view.test.ts src/popup/popup.ts
git commit -m "Put the domain check on the address card

Each card gets a Check domain button, a chip for the result, and a panel
that lists every record with where it was looked for and what to do. A
new address shows its next step as its main button. The toolbar panel
shows a missing record ahead of \"ready\".

Pressing a button twice no longer starts its work twice.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 4: Getting started on the options page

**Files:**
- Modify: `src/ui/links.ts`
- Create: `src/options/getting-started.ts`, `src/options/getting-started.test.ts`
- Modify: `src/options/address-form.ts`, `src/options/address-form.test.ts`
- Modify: `src/options/options.ts`, `src/options/options.css`

**Interfaces:**
- Produces:
  - `src/ui/links.ts`: `GUIDE_URL`, `GUIDE_DNS_URL`, `GUIDE_CLOUDFLARE_URL`, `RESEND_DOMAINS_URL`, `RESEND_KEYS_URL`.
  - `src/options/getting-started.ts`: `gettingStarted(): HTMLElement` (the four steps); `newDomainHint(): HTMLElement` (one line for the address form).

- [ ] **Step 1: Write the failing tests**

Create `src/options/getting-started.test.ts`:

```ts
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { gettingStarted, newDomainHint } from './getting-started';

function links(root: HTMLElement): Record<string, string | null> {
  return Object.fromEntries(
    [...root.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href')]),
  );
}

describe('gettingStarted', () => {
  it('walks through four steps, in order', () => {
    const steps = [...gettingStarted().querySelectorAll('li')].map(
      (step) => step.querySelector('b')?.textContent,
    );
    expect(steps).toEqual([
      'Add your domain in Resend.',
      'Create a key that can only send.',
      'Add your address.',
      'Send a test and check the domain.',
    ]);
  });

  it('links to the right pages of Resend and of the guide', () => {
    expect(links(gettingStarted())).toEqual({
      'Add your domain in Resend.': 'https://resend.com/domains',
      'using Cloudflare': 'https://github.com/momentmaker/ehlo/blob/main/docs/dns-cloudflare.md',
      'any other provider':
        'https://github.com/momentmaker/ehlo/blob/main/docs/setup.md#1-verify-your-domain-in-resend',
      'Create a key that can only send.': 'https://resend.com/api-keys',
    });
  });

  it('says which two choices to make for the key', () => {
    const second = gettingStarted().querySelectorAll('li')[1];
    expect(second?.textContent).toContain('Sending access');
    expect(second?.textContent).toContain('that domain');
  });

  it('opens every link in a new tab without handing over the page', () => {
    for (const link of gettingStarted().querySelectorAll('a')) {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener');
    }
  });
});

describe('newDomainHint', () => {
  it('points at the same two Resend pages', () => {
    const hint = newDomainHint();
    expect(hint.textContent).toBe(
      'New domain? Add it in Resend first, then create a key for it.',
    );
    expect(links(hint)).toEqual({
      'Add it in Resend': 'https://resend.com/domains',
      'create a key for it': 'https://resend.com/api-keys',
    });
  });
});
```

In `src/options/address-form.test.ts`, append inside the `describe`:

```ts
  it('offers help with a new domain when a new key is chosen for a later address', () => {
    const form = addressForm(model(), { onSubmit: async () => null, onCancel: () => undefined });
    const hint = form.querySelector('.new-domain-hint') as HTMLElement;
    const select = field(form, 'Send through').querySelector('select') as HTMLSelectElement;
    expect(hint.hidden).toBe(true);
    select.value = NEW_KEY;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    expect(hint.hidden).toBe(false);
    expect(hint.textContent).toContain('New domain?');
  });

  it('leaves that help out on the first address, where the steps above already say it', () => {
    const form = addressForm(model({ connections: [], values: { ...VALUES, connectionId: NEW_KEY } }), {
      onSubmit: async () => null,
      onCancel: () => undefined,
    });
    expect((form.querySelector('.new-domain-hint') as HTMLElement).hidden).toBe(true);
  });
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/options/getting-started.test.ts src/options/address-form.test.ts`
Expected: FAIL. `./getting-started` cannot be resolved, and the form has no `.new-domain-hint`.

- [ ] **Step 3: Implement**

Replace `src/ui/links.ts` with:

```ts
// Change this one line if the repository is published somewhere else.
const DOCS = 'https://github.com/momentmaker/ehlo/blob/main/docs';

export const GUIDE_URL = `${DOCS}/setup.md`;
export const GUIDE_DNS_URL = `${DOCS}/setup.md#1-verify-your-domain-in-resend`;
export const GUIDE_CLOUDFLARE_URL = `${DOCS}/dns-cloudflare.md`;

export const RESEND_DOMAINS_URL = 'https://resend.com/domains';
export const RESEND_KEYS_URL = 'https://resend.com/api-keys';
```

Create `src/options/getting-started.ts`:

```ts
import { el } from '../ui/dom';
import {
  GUIDE_CLOUDFLARE_URL,
  GUIDE_DNS_URL,
  RESEND_DOMAINS_URL,
  RESEND_KEYS_URL,
} from '../ui/links';

function link(text: string, href: string): HTMLAnchorElement {
  return el('a', { text, attrs: { href, target: '_blank', rel: 'noopener' } });
}

// The part of setting up that happens outside ehlo, in the order it has to happen.
export function gettingStarted(): HTMLElement {
  return el('ol', { class: 'steps' }, [
    el('li', {}, [
      el('b', {}, [link('Add your domain in Resend.', RESEND_DOMAINS_URL)]),
      ' Resend lists a few DNS records to add where your domain is managed. Help: ',
      link('using Cloudflare', GUIDE_CLOUDFLARE_URL),
      ' or ',
      link('any other provider', GUIDE_DNS_URL),
      '.',
    ]),
    el('li', {}, [
      el('b', {}, [link('Create a key that can only send.', RESEND_KEYS_URL)]),
      ' Choose the permission "Sending access" and limit it to that domain.',
    ]),
    el('li', {}, [
      el('b', { text: 'Add your address.' }),
      ' Fill in the form below and paste the key.',
    ]),
    el('li', {}, [
      el('b', { text: 'Send a test and check the domain.' }),
      ' Both are buttons on the card that appears.',
    ]),
  ]);
}

export function newDomainHint(): HTMLElement {
  return el('p', { class: 'new-domain-hint muted small' }, [
    'New domain? ',
    link('Add it in Resend', RESEND_DOMAINS_URL),
    ' first, then ',
    link('create a key for it', RESEND_KEYS_URL),
    '.',
  ]);
}
```

In `src/options/address-form.ts`:

- Add `import { newDomainHint } from './getting-started';` (after the `./address-form-model` imports).
- After the line `const newKeyField = field('Resend API key', newKey);` add:

```ts
  const hint = newDomainHint();
```

- In `sync()`, after the line that sets `newKeyField.hidden`, add:

```ts
    hint.hidden = newKeyField.hidden || model.connections.length === 0;
```

- In the form's children, add `hint,` directly after the `el('div', { class: 'grid' }, [ … ]),` entry.

In `src/options/options.ts`, add `import { gettingStarted } from './getting-started';`, and in `renderForm` change the statement that puts the form on the page so that the steps come first on a first run. Replace `target.replaceChildren(` … `);` (the call whose argument is `addressForm(…)`) with:

```ts
  const form = addressForm(
```

keeping the two arguments exactly as they are, closing it with `);`, and following it with:

```ts
  target.replaceChildren(...(firstRun && !editing ? [gettingStarted(), form] : [form]));
```

In `src/options/options.css`, add at the end, before the `@media` block:

```css
.steps {
  display: grid;
  gap: 8px;
  margin: 10px 0 0;
  padding: 14px 16px 14px 36px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
}

.steps a,
.new-domain-hint a {
  color: inherit;
}

.new-domain-hint {
  margin: 0 0 12px;
}
```

- [ ] **Step 4: Run them to see them pass, then the whole check and build**

Run: `npx prettier --write src && npx vitest run src/options && npm run check && npm run build`
Expected: PASS: 5 getting-started tests, the two new form tests, and everything else.

- [ ] **Step 5: Look at the first run**

Render `dist/options.html` in a headless browser with sample data that has no identities and no connections.
Expected: the four numbered steps in a card, then the "Add your first address" form with the key field showing. Fix any layout problem now.

- [ ] **Step 6: Commit**

```bash
git add src/ui/links.ts src/options/getting-started.ts src/options/getting-started.test.ts src/options/address-form.ts src/options/address-form.test.ts src/options/options.ts src/options/options.css
git commit -m "Walk a new user through the part that happens in Resend

The first-run card now opens with four steps: add the domain in Resend,
create a sending-only key, add the address, then test and check. Each of
the first two links to the right Resend page. A later address on a new
domain gets the same two links in one line.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 5: The guides, the checklist and the package

**Files:**
- Modify: `docs/setup.md`, `docs/manual-test.md`, `README.md`
- Create: `docs/dns-cloudflare.md`

**Interfaces:**
- Consumes: the heading `## 1. Verify your domain in Resend` must keep exactly that text, because `GUIDE_DNS_URL` (Task 4) links to its anchor.

- [ ] **Step 1: Rewrite the guide's first section**

In `docs/setup.md`, replace everything from the heading `## 1. Verify your domain in Resend` up to (not including) the heading `## 2. Create a key that can only send` with:

```markdown
## 1. Verify your domain in Resend

Resend will only send for a domain once you have shown that it is yours. You show it by adding
a few DNS records where the domain's DNS is managed (your registrar, Cloudflare, or whoever
runs its name servers).

1. Create a Resend account and open [Domains](https://resend.com/domains) → **Add Domain**.
2. Enter your domain. Resend lists the records to add.
3. Add each one at your DNS provider, with the name, type and value exactly as Resend shows
   them. Using Cloudflare? Follow [Resend's records in Cloudflare](dns-cloudflare.md), where
   one button can add them for you. For other providers, Resend's documentation has a page per
   provider, such as <https://resend.com/docs/guides/dns/cloudflare>.
4. Press **Verify** in Resend and wait until the domain shows as verified. This can take a few
   minutes, sometimes longer.

What the records are for:

| Record | Name | What it does |
| --- | --- | --- |
| TXT | `resend._domainkey` | DKIM. Lets a receiver check that Resend may sign mail for your domain |
| TXT and MX | `send` | SPF, and the address bounces return to |
| TXT | `_dmarc` | DMARC. Tells receivers your domain has a policy. Resend does not list this one |

Two things trip people up:

- **Names.** Many providers add the domain by themselves. If Resend shows
  `resend._domainkey.yourdomain.com`, you may have to type only `resend._domainkey`.
- **DMARC.** If your domain has no DMARC record, add one yourself: a TXT record named `_dmarc`
  with the value `v=DMARC1; p=none;`. Without it, receivers are more likely to file your mail
  as spam, most of all from an address they have not seen before.

Once your address is in ehlo (step 4), **Check domain** on its card shows which of these
records the outside world can actually see.

```

- [ ] **Step 2: Add the section on receiving, and the domain check to "What leaves your browser"**

In `docs/setup.md`, insert before the heading `## What ehlo does not do`:

```markdown
## Receiving and sending, side by side

ehlo and Resend only send. Mail *to* your domain reaches Gmail through whatever forwards it
there: ImprovMX, Cloudflare Email Routing, your registrar's forwarding, or similar.

The two do not get in each other's way, because they use different records:

| | Records |
| --- | --- |
| Your forwarder (receiving) | MX records at the domain itself, and usually an SPF record (TXT) at the domain itself |
| Resend (sending) | Records under `send` and `resend._domainkey` |
| Both | One DMARC record at `_dmarc` |

So leave your forwarder's records as they are. Do not merge Resend's SPF value into the SPF
record at the domain itself: Resend's lives under `send` on purpose.

```

In the section `## What leaves your browser`, add this paragraph at its end:

```markdown
When you press **Check domain**, ehlo asks Google's public DNS service (`dns.google`) for your
domain's mail records. That request carries the domain name and nothing else: no address, no
key, nothing about any message. ehlo never makes it unless you press the button.
```

In the table under `## If something goes wrong`, add this row after the row about "test sent" (then let Prettier re-align the table):

```markdown
| The card shows "no DMARC" or "no DKIM" | Open **Check domain** on the card: it names the missing record and what to add. Step 1 explains each record |
```

- [ ] **Step 3: Write the Cloudflare guide**

Create `docs/dns-cloudflare.md`:

```markdown
# Resend's records in Cloudflare

This is step 1 of [Setting up ehlo](setup.md), worked through for a domain whose DNS is at
Cloudflare. If your DNS is elsewhere, the same records apply: follow step 1 of the main guide.

## The quick way: let Resend add them

1. In Resend, open [Domains](https://resend.com/domains) and add your domain.
2. Press **Sign in to Cloudflare**.
3. Approve the request Cloudflare shows. Resend adds its records by itself.
4. Wait a few minutes until Resend shows the domain as verified.

Then add the DMARC record below, which Resend does not add.

## By hand

In Cloudflare, open your domain, then **DNS → Records → Add record**. Add each record Resend
lists. Copy every value from Resend's page: the values differ from one account to the next.

| Resend shows | In Cloudflare |
| --- | --- |
| A TXT record named `resend._domainkey` | Type **TXT**, Name `resend._domainkey`, Content: the value from Resend |
| A TXT record named `send` | Type **TXT**, Name `send`, Content: the value from Resend |
| An MX record named `send` | Type **MX**, Name `send`, Mail server: the value from Resend, Priority `10` |

Type the name without your domain: `send`, not `send.yourdomain.com`. Cloudflare adds the
domain by itself.

If Resend lists a CNAME record instead of the two `send` records, add it with Proxy status set
to **DNS only** (the gray cloud). A proxied record never verifies.

## The DMARC record

**Add record** once more:

- Type **TXT**
- Name `_dmarc`
- Content `v=DMARC1; p=none;`

If a `_dmarc` record already exists, leave it as it is.

## If you receive mail through Cloudflare Email Routing

Nothing to change. Email Routing keeps its MX records and its SPF record at the domain itself,
and Resend's records live under `send` and `resend._domainkey`, so they do not collide.

## Check it

Press **Verify** in Resend. Once your address is in ehlo, **Check domain** on its card shows
which records the outside world can see. A record you have just added can take a few minutes
to appear.
```

- [ ] **Step 4: Update the README and the checklist**

In `README.md`, under `## What leaves your browser`, add this item after the item that begins `- The message, to` (re-wrapped to the file's width):

```markdown
- Your domain name, to Google's public DNS service, only when you press **Check domain** in
  the options. No address, key or message goes with it.
```

Append to `docs/manual-test.md`:

```markdown

## The domain check and getting started

72. **A healthy domain.** On an address whose domain is verified in Resend and has a DMARC
    record, press **Check domain**.
    Expected: a panel listing DKIM, SPF and DMARC, each "found" (SPF may say "unclear"), with
    the name each was looked for at and when it was checked. The card shows "domain ok".
73. **A gap.** Add an address on a subdomain you have never set up, such as
    `x@nothing.yourdomain.com`, and press **Check domain**.
    Expected: DKIM "missing" with what to add, and DMARC "found" at your main domain. The card
    shows "no DKIM". Remove the address afterward.
74. **No network.** In the options page's DevTools, switch Network to Offline and press
    **Check domain** on an address that was checked before.
    Expected: a line saying ehlo could not reach the DNS service. The earlier result is still
    listed below it, and the chip has not changed.
75. **What is asked, and when.** With DevTools → Network open on the options page, reload the
    page, then press **Check domain**.
    Expected: no request to `dns.google` until the press. After it, only requests to
    `dns.google/resolve`, each carrying a name under your domain and nothing else.
76. **The next step.** Add a new address.
    Expected: its **Send test** button is the dark one. After a test was sent, **Check
    domain** is. After the check, neither.
77. **In the toolbar panel.** With an address showing "no DMARC" or "no DKIM", click ehlo's
    icon on a Gmail tab.
    Expected: that address's chip says the same. The icon shows no "!" for it.
78. **Getting started.** In a fresh Chrome profile with ehlo loaded, open the options.
    Expected: four numbered steps above the form. The two Resend links open Resend's Domains
    and API Keys pages, and the two help links open the guide. After a first address exists,
    adding another with **A new Resend key** shows one line starting "New domain?".
```

- [ ] **Step 5: Check the words, the formatting and the links**

Run: `npx prettier --write docs README.md && grep -rnoiE "\b(colou?red|colours?|behaviours?|cancell(ed|ing)|labell(ed|ing)|grey|recognis\w+|organis\w+|customis\w+)\b" src docs/setup.md docs/dns-cloudflare.md docs/manual-test.md README.md manifest.json | grep -vi ":colored$"; grep -c '^## 1. Verify your domain in Resend$' docs/setup.md; npm run check`
Expected: the first `grep` prints nothing, the second prints `1` (the heading the in-app link points at is intact), and the check passes.

- [ ] **Step 6: Build the package and confirm nothing new is asked of Chrome**

Run: `npm run package && git diff main -- manifest.json | wc -l`
Expected: the package builds, and the diff of `manifest.json` against `main` is `0` lines: no permission, no host.

- [ ] **Step 7: Commit**

```bash
git add docs/setup.md docs/dns-cloudflare.md docs/manual-test.md README.md
git commit -m "Explain the DNS records, for any provider and for Cloudflare

The guide used to say \"add each record exactly as shown\" and stop. It now
says what each record is for, what trips people up, how receiving and
sending sit side by side, and that DMARC has to be added by hand. A
second page works the whole step through for Cloudflare.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

- [ ] **Step 8: Hand over for the checks in real Gmail**

Tell the owner to reload ehlo from `dist/` at `chrome://extensions` and run items 72 to 78 of `docs/manual-test.md`. Anything that fails is fixed test-first on this branch before the branch is finished.
