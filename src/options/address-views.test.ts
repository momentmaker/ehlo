// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { DomainCheck } from '../domain/domain-check';
import type { Health } from '../status/health';
import type { Identity } from '../types';
import { accountSection, addressCard, foundRow } from './address-views';
import type { DomainView } from './address-views';

const IDENTITY: Identity = {
  id: 'i1',
  gmailAccount: 'me@gmail.com',
  address: 'me@one.example',
  displayName: 'Me One',
  replyTo: null,
  isDefault: true,
  connectionId: 'c1',
  color: '#1a73e8',
};
const READY: Health = {
  level: 'ok',
  label: 'ready',
  detail: 'test sent · 2 days ago',
  needsAttention: false,
};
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
    {
      key: 'dkim',
      label: 'DKIM',
      state: 'found',
      name: 'resend._domainkey.one.example',
      advice: null,
      answered: true,
    },
    {
      key: 'spf',
      label: 'SPF',
      state: 'unclear',
      name: 'send.one.example',
      advice: 'It may be elsewhere.',
      answered: true,
    },
    {
      key: 'dmarc',
      label: 'DMARC',
      state: 'missing',
      name: '_dmarc.one.example',
      advice: 'Add <b>it</b>.',
      answered: true,
    },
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
const NO_ACTIONS = {
  onTest: () => undefined,
  onSignature: () => undefined,
  onCheckDomain: () => undefined,
  onEdit: () => undefined,
  onRemove: () => undefined,
};

function click(root: HTMLElement, label: string): void {
  const found = [...root.querySelectorAll('button')].find((b) => b.textContent === label);
  if (!found) throw new Error(`no "${label}" button`);
  found.click();
}

describe('addressCard', () => {
  it('shows who the address is, that it is the default, and its health', () => {
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: false,
        domain: DOMAIN_IDLE,
        nextStep: null,
      },
      NO_ACTIONS,
    );
    expect(card.textContent).toContain('Me One');
    expect(card.textContent).toContain('me@one.example');
    expect([...card.querySelectorAll('.chip')].map((chip) => chip.textContent)).toEqual([
      'default',
      'test sent · 2 days ago',
    ]);
    expect(card.querySelector('.chip.ok')?.textContent).toBe('test sent · 2 days ago');
    expect((card.querySelector('.dot') as HTMLElement).style.backgroundColor).toBe(
      'rgb(26, 115, 232)',
    );
  });

  it('leaves out the default chip and the note when there is neither', () => {
    const card = addressCard(
      {
        identity: { ...IDENTITY, isDefault: false },
        health: READY,
        note: null,
        testing: false,
        domain: DOMAIN_IDLE,
        nextStep: null,
      },
      NO_ACTIONS,
    );
    expect(card.querySelectorAll('.chip')).toHaveLength(1);
    expect(card.querySelector('.note')).toBeNull();
  });

  it('shows a note, such as what the last test said', () => {
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: 'Resend rejected the API key.',
        testing: false,
        domain: DOMAIN_IDLE,
        nextStep: null,
      },
      NO_ACTIONS,
    );
    expect(card.querySelector('.note')?.textContent).toBe('Resend rejected the API key.');
  });

  it('runs each action from its button', () => {
    const actions = {
      onTest: vi.fn(),
      onSignature: vi.fn(),
      onCheckDomain: vi.fn(),
      onEdit: vi.fn(),
      onRemove: vi.fn(),
    };
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: false,
        domain: DOMAIN_IDLE,
        nextStep: null,
      },
      actions,
    );
    click(card, 'Send test');
    click(card, 'Add signature');
    click(card, 'Check domain');
    click(card, 'Edit');
    click(card, 'Remove');
    expect(actions.onTest).toHaveBeenCalledTimes(1);
    expect(actions.onSignature).toHaveBeenCalledTimes(1);
    expect(actions.onCheckDomain).toHaveBeenCalledTimes(1);
    expect(actions.onEdit).toHaveBeenCalledTimes(1);
    expect(actions.onRemove).toHaveBeenCalledTimes(1);
  });

  it('cannot start a second test while one is running, yet keeps its button focusable', () => {
    const onTest = vi.fn();
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: true,
        domain: DOMAIN_IDLE,
        nextStep: null,
      },
      { ...NO_ACTIONS, onTest },
    );
    const test = card.querySelector('button') as HTMLButtonElement;
    expect(test.textContent).toBe('Sending…');
    expect(test.getAttribute('aria-disabled')).toBe('true');
    expect(test.disabled).toBe(false);
    test.click();
    expect(onTest).not.toHaveBeenCalled();
  });

  it('names each button with its address, for people who hear the page', () => {
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: false,
        domain: DOMAIN_IDLE,
        nextStep: null,
      },
      NO_ACTIONS,
    );
    expect([...card.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))).toEqual([
      'Send test for me@one.example',
      'Add signature for me@one.example',
      'Check domain for me@one.example',
      'Edit me@one.example',
      'Remove me@one.example',
    ]);
  });

  it('marks the card and its buttons so focus can be put back after a redraw', () => {
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: false,
        domain: DOMAIN_IDLE,
        nextStep: null,
      },
      NO_ACTIONS,
    );
    expect(card.getAttribute('data-id')).toBe('i1');
    expect([...card.querySelectorAll('button')].map((b) => b.getAttribute('data-action'))).toEqual([
      'test',
      'signature',
      'domain',
      'edit',
      'remove',
    ]);
  });

  it('shows markup in a name as text', () => {
    const card = addressCard(
      {
        identity: { ...IDENTITY, displayName: '<img src=x>' },
        health: READY,
        note: null,
        testing: false,
        domain: DOMAIN_IDLE,
        nextStep: null,
      },
      NO_ACTIONS,
    );
    expect(card.querySelector('img')).toBeNull();
    expect(card.textContent).toContain('<img src=x>');
  });

  it('shows the domain chip once the domain was checked', () => {
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: false,
        domain: {
          ...DOMAIN_CHECKED,
          health: { level: 'ok', label: 'domain ok' },
          open: false,
        },
        nextStep: null,
      },
      NO_ACTIONS,
    );
    expect(card.querySelector('.chip.ok:last-of-type')?.textContent).toBe('domain ok');
    expect(card.querySelector('.checks')).toBeNull();
  });

  it.each([
    ['a missing record', { level: 'warn', label: 'no DMARC' }],
    ['a missing signing record', { level: 'bad', label: 'no DKIM' }],
    ['an answer that never came', { level: 'plain', label: 'domain unclear' }],
  ] as const)('shows a stored result with %s without being asked', (_what, health) => {
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: false,
        domain: { ...DOMAIN_CHECKED, health, open: false },
        nextStep: null,
      },
      NO_ACTIONS,
    );
    expect(card.querySelectorAll('.checks li')).toHaveLength(3);
  });

  it('names the result as a group, for people who hear the page', () => {
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: false,
        domain: DOMAIN_CHECKED,
        nextStep: null,
      },
      NO_ACTIONS,
    );
    const panel = card.querySelector('.sub');
    expect(panel?.getAttribute('role')).toBe('group');
    expect(panel?.getAttribute('aria-label')).toBe('Domain check for me@one.example');
  });

  it('lists each record with its state, where it was looked for, and what to do', () => {
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: false,
        domain: DOMAIN_CHECKED,
        nextStep: null,
      },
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
      lines: [
        {
          key: 'dkim',
          label: 'DKIM',
          state: 'missing',
          name: 'n',
          advice: 'Add it.',
          answered: true,
        },
      ],
    };
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: false,
        domain: { ...DOMAIN_CHECKED, check: dkimMissing },
        nextStep: null,
      },
      NO_ACTIONS,
    );
    expect(card.querySelector('.checks .chip')?.className).toBe('chip bad');
  });

  it('says why a check could not run, above the earlier result', () => {
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: false,
        domain: { ...DOMAIN_CHECKED, note: 'ehlo could not reach the DNS service.' },
        nextStep: null,
      },
      NO_ACTIONS,
    );
    const panel = card.querySelector('.sub') as HTMLElement;
    expect(panel.firstElementChild?.textContent).toBe('ehlo could not reach the DNS service.');
    expect(panel.querySelector('.checks')).not.toBeNull();
  });

  it('cannot start a second check while one is running', () => {
    const onCheckDomain = vi.fn();
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: false,
        domain: { ...DOMAIN_IDLE, checking: true },
        nextStep: null,
      },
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
          {
            identity: IDENTITY,
            health: READY,
            note: null,
            testing: false,
            domain: DOMAIN_IDLE,
            nextStep,
          },
          NO_ACTIONS,
        ).querySelectorAll('button.primary'),
      ].map((b) => b.textContent);
    expect(mainButtons('test')).toEqual(['Send test']);
    expect(mainButtons('domain')).toEqual(['Check domain']);
    expect(mainButtons(null)).toEqual([]);
  });

  it('opens no panel while there is nothing to put in it', () => {
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: false,
        domain: { ...DOMAIN_IDLE, open: true, checking: true },
        nextStep: null,
      },
      NO_ACTIONS,
    );
    expect(card.querySelector('.sub')).toBeNull();
  });

  it('shows the chip for a domain that is only unclear', () => {
    const card = addressCard(
      {
        identity: IDENTITY,
        health: READY,
        note: null,
        testing: false,
        domain: { ...DOMAIN_IDLE, health: { level: 'plain', label: 'domain unclear' } },
        nextStep: null,
      },
      NO_ACTIONS,
    );
    expect(card.querySelector('.chip.plain:last-of-type')?.textContent).toBe('domain unclear');
  });
});

describe('the signature button of a card', () => {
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
});

describe('foundRow', () => {
  it('offers to set up an alias Gmail still sends', () => {
    const onSetUp = vi.fn();
    const row = foundRow({ address: 'old@two.example', name: 'Old' }, onSetUp);
    expect(row.textContent).toContain('old@two.example');
    expect(row.textContent).toContain('January 2027');
    click(row, 'Set up');
    expect(onSetUp).toHaveBeenCalledTimes(1);
  });
});

describe('accountSection', () => {
  it('names the account, where copies arrive, and offers the filter', () => {
    const onFilter = vi.fn();
    const child = document.createElement('article');
    const section = accountSection({ gmailAccount: 'me@gmail.com', copies: 'kept' }, onFilter, [
      child,
    ]);
    expect(section.querySelector('h2')?.textContent).toBe('me@gmail.com');
    expect(section.textContent).toContain('me+ehlo@gmail.com');
    expect(section.textContent).toContain('Import filters');
    expect(section.lastElementChild).toBe(child);
    click(section, 'Gmail filter ↓');
    expect(onFilter).toHaveBeenCalledTimes(1);
  });

  it('says so when the blind copy is off, and offers no filter', () => {
    const section = accountSection(
      { gmailAccount: 'me@gmail.com', copies: 'off' },
      () => undefined,
      [],
    );
    expect(section.textContent).toContain('blind copy is off');
    expect(section.querySelector('button')).toBeNull();
  });

  it('says nothing about copies for an account with no address yet', () => {
    const section = accountSection(
      { gmailAccount: 'me@gmail.com', copies: 'none' },
      () => undefined,
      [],
    );
    expect(section.textContent).toBe('me@gmail.com');
  });
});
