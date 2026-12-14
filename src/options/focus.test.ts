// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { markFocus, restoreFocus } from './focus';

function cards(): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML =
    '<article data-id="i1"><button data-action="test">Send test</button><button data-action="edit">Edit</button></article>' +
    '<article data-id="i2"><button data-action="test">Send test</button></article>';
  return root;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('focus across a redraw', () => {
  it('goes back to the same button of the same card', () => {
    const before = cards();
    document.body.append(before);
    (before.querySelector('[data-id="i2"] button') as HTMLElement).focus();
    const mark = markFocus(document);

    const after = cards();
    before.replaceWith(after);
    restoreFocus(after, mark);
    expect(document.activeElement).toBe(after.querySelector('[data-id="i2"] [data-action="test"]'));
  });

  it('remembers nothing when focus is somewhere else', () => {
    document.body.append(cards());
    expect(markFocus(document)).toBeNull();
  });

  it('does nothing when the card is gone', () => {
    const before = cards();
    document.body.append(before);
    (before.querySelector('[data-id="i1"] [data-action="edit"]') as HTMLElement).focus();
    const mark = markFocus(document);
    const after = document.createElement('div');
    before.replaceWith(after);
    restoreFocus(after, mark);
    expect(document.activeElement).toBe(document.body);
  });
});
