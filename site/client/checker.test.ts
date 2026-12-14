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

const from =
  (records: Record<string, string[]>): TxtLookup =>
  (name) =>
    Promise.resolve(records[name] ?? []);

async function check(typed: string): Promise<void> {
  const box = document.querySelector<HTMLInputElement>('#check-domain');
  if (box) box.value = typed;
  document
    .querySelector('form')
    ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((done) => setTimeout(done, 0));
}

const chips = () =>
  [...document.querySelectorAll('.records .chip')].map((chip) => chip.textContent);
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
    expect(asked).toEqual([
      'resend._domainkey.example.org',
      'send.example.org',
      '_dmarc.example.org',
    ]);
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

  it('takes the last result away when a new check starts, so a failure never sits under found rows', async () => {
    let fail = false;
    connect((name) => (fail ? Promise.reject(new Error('offline')) : from(ALL_THERE)(name)));
    await check('example.org');
    expect(chips()).toEqual(['found', 'found', 'found']);
    fail = true;
    await check('example.org');
    expect(chips()).toEqual([]);
    expect(document.querySelectorAll('.records li')).toHaveLength(3);
    expect(result()).toContain('nothing was checked');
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
