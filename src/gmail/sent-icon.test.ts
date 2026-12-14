// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSentIcon } from './sent-icon';

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('the "Sent with ehlo" icon', () => {
  it("is the ehlo letter drawn as a line, so it takes the color of Gmail's own icons", () => {
    const icon = createSentIcon(document);
    const letter = icon.querySelector('path');
    expect(icon.className).toBe('ehlo-nav-icon');
    expect(letter?.getAttribute('stroke')).toBe('currentColor');
    expect(letter?.getAttribute('fill')).toBe('none');
  });

  it('ends in the orange dot of the logo', () => {
    expect(createSentIcon(document).querySelector('circle')?.getAttribute('fill')).toBe('#ff5a36');
  });

  it("is decoration: the item's name already says what it is", () => {
    expect(createSentIcon(document).querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it("takes the color of the item's name once Gmail has drawn it, since Gmail gives icons none", () => {
    vi.useFakeTimers();
    const icon = createSentIcon(document);
    vi.advanceTimersByTime(600);
    expect(icon.style.color).toBe('');

    const item = document.createElement('div');
    item.className = 'inboxsdk__navItem';
    const name = document.createElement('span');
    name.className = 'inboxsdk__navItem_name';
    name.style.color = 'rgb(227, 227, 227)';
    item.append(icon, name);
    document.body.append(item);
    vi.advanceTimersByTime(300);
    expect(icon.style.color).toBe('rgb(227, 227, 227)');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('follows a change of theme the next time the pointer reaches the item', () => {
    vi.useFakeTimers();
    const item = document.createElement('div');
    item.className = 'inboxsdk__navItem';
    const name = document.createElement('span');
    name.className = 'inboxsdk__navItem_name';
    name.style.color = 'rgb(227, 227, 227)';
    const icon = createSentIcon(document);
    item.append(icon, name);
    document.body.append(item);
    vi.advanceTimersByTime(300);

    name.style.color = 'rgb(31, 31, 31)';
    item.dispatchEvent(new Event('mouseenter'));
    expect(icon.style.color).toBe('rgb(31, 31, 31)');
  });

  it('stops looking after a while when it is never given a place', () => {
    vi.useFakeTimers();
    const icon = createSentIcon(document);
    vi.advanceTimersByTime(60_000);
    expect(icon.style.color).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });
});
