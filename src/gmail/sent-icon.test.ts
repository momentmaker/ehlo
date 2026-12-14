// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createSentIcon } from './sent-icon';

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
});
