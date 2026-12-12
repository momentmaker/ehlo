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
    control.update(
      [{ address: 'x@example.com', label: '<b>x</b>' }],
      'x@example.com',
      () => undefined,
    );
    expect(control.element.querySelector('b')).toBeNull();
  });
});
