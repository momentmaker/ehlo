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

  it('tells a screen reader which address is selected', () => {
    const { button } = setup(WORK_ENTRY.address);
    expect(button.getAttribute('aria-label')).toBe('Send from: Me Example <me@example.com>');
  });

  it('names the list and ties it to the button', () => {
    const { button } = setup();
    button.click();
    expect(list()?.getAttribute('aria-label')).toBe('Send from');
    expect(button.getAttribute('aria-controls')).toBe(list()?.id);
    expect(list()?.id).not.toBe('');
  });

  it('reaches Set up from the keyboard', () => {
    const { button, onChange } = setup();
    button.click();
    press(list() as HTMLElement, 'End');
    press(list() as HTMLElement, 'Tab');
    const setUp = options()[2]?.querySelector('.ehlo-setup') as HTMLButtonElement;
    expect(document.activeElement).toBe(setUp);
    expect(list()).not.toBeNull();
    press(setUp, 'Enter');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('closes on Tab when the entry has nothing more to reach', () => {
    const { button } = setup();
    button.click();
    press(list() as HTMLElement, 'Tab');
    expect(list()).toBeNull();
  });
});
