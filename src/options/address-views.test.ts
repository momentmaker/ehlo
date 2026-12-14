// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { Health } from '../status/health';
import type { Identity } from '../types';
import { accountSection, addressCard, foundRow } from './address-views';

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
  detail: 'test passed · 2 days ago',
  needsAttention: false,
};
const NO_ACTIONS = { onTest: () => undefined, onEdit: () => undefined, onRemove: () => undefined };

function click(root: HTMLElement, label: string): void {
  const found = [...root.querySelectorAll('button')].find((b) => b.textContent === label);
  if (!found) throw new Error(`no "${label}" button`);
  found.click();
}

describe('addressCard', () => {
  it('shows who the address is, that it is the default, and its health', () => {
    const card = addressCard(
      { identity: IDENTITY, health: READY, note: null, testing: false },
      NO_ACTIONS,
    );
    expect(card.textContent).toContain('Me One');
    expect(card.textContent).toContain('me@one.example');
    expect([...card.querySelectorAll('.chip')].map((chip) => chip.textContent)).toEqual([
      'default',
      'test passed · 2 days ago',
    ]);
    expect(card.querySelector('.chip.ok')?.textContent).toBe('test passed · 2 days ago');
    expect((card.querySelector('.dot') as HTMLElement).style.backgroundColor).toBe(
      'rgb(26, 115, 232)',
    );
  });

  it('leaves out the default chip and the note when there is neither', () => {
    const card = addressCard(
      { identity: { ...IDENTITY, isDefault: false }, health: READY, note: null, testing: false },
      NO_ACTIONS,
    );
    expect(card.querySelectorAll('.chip')).toHaveLength(1);
    expect(card.querySelector('.note')).toBeNull();
  });

  it('shows a note, such as what the last test said', () => {
    const card = addressCard(
      { identity: IDENTITY, health: READY, note: 'Resend rejected the API key.', testing: false },
      NO_ACTIONS,
    );
    expect(card.querySelector('.note')?.textContent).toBe('Resend rejected the API key.');
  });

  it('runs each action from its button', () => {
    const actions = { onTest: vi.fn(), onEdit: vi.fn(), onRemove: vi.fn() };
    const card = addressCard(
      { identity: IDENTITY, health: READY, note: null, testing: false },
      actions,
    );
    click(card, 'Send test');
    click(card, 'Edit');
    click(card, 'Remove');
    expect(actions.onTest).toHaveBeenCalledTimes(1);
    expect(actions.onEdit).toHaveBeenCalledTimes(1);
    expect(actions.onRemove).toHaveBeenCalledTimes(1);
  });

  it('cannot start a second test while one is running, yet keeps its button focusable', () => {
    const onTest = vi.fn();
    const card = addressCard(
      { identity: IDENTITY, health: READY, note: null, testing: true },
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
      { identity: IDENTITY, health: READY, note: null, testing: false },
      NO_ACTIONS,
    );
    expect([...card.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))).toEqual([
      'Send test for me@one.example',
      'Edit me@one.example',
      'Remove me@one.example',
    ]);
  });

  it('marks the card and its buttons so focus can be put back after a redraw', () => {
    const card = addressCard(
      { identity: IDENTITY, health: READY, note: null, testing: false },
      NO_ACTIONS,
    );
    expect(card.getAttribute('data-id')).toBe('i1');
    expect([...card.querySelectorAll('button')].map((b) => b.getAttribute('data-action'))).toEqual([
      'test',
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
      },
      NO_ACTIONS,
    );
    expect(card.querySelector('img')).toBeNull();
    expect(card.textContent).toContain('<img src=x>');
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
