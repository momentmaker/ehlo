// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { createDomainStore, type DomainStore } from './domain';
import { connectYours } from './yours';

let store: DomainStore;

function type(text: string): void {
  const box = document.querySelector<HTMLInputElement>('#your-domain');
  if (box === null) throw new Error('no box');
  box.value = text;
  box.dispatchEvent(new Event('input', { bubbles: true }));
}

const shown = () =>
  [...document.querySelectorAll('[data-with-domain]')].map((el) => el.textContent);
const note = () => document.querySelector('.yours-note')?.textContent;

beforeEach(() => {
  document.body.innerHTML = `
    <p class="yours" hidden>
      <label for="your-domain">Make it yours</label>
      <input id="your-domain">
      <span class="yours-note" role="status"></span>
    </p>
    <code data-with-domain="you@%">you@yourdomain.com</code>
    <span data-with-domain="%">yourdomain.com</span>`;
  store = createDomainStore();
  connectYours(document.body, store, { animate: false });
});

describe('connectYours', () => {
  it('shows the box, which is of no use without scripts', () => {
    expect(document.querySelector<HTMLElement>('.yours')?.hidden).toBe(false);
  });

  it('writes a typed domain into every example address', () => {
    type('example.org');
    expect(shown()).toEqual(['you@example.org', 'example.org']);
    expect(note()).toBe('Showing example.org. It stays in this page.');
  });

  it('goes back to the example when the box is emptied, without complaint', () => {
    type('example.org');
    type('');
    expect(shown()).toEqual(['you@yourdomain.com', 'yourdomain.com']);
    expect(note()).toBe('');
  });

  it('keeps the example and says so when the text is not a domain', () => {
    type('<b>nope</b>');
    expect(shown()).toEqual(['you@yourdomain.com', 'yourdomain.com']);
    expect(note()).toBe('That does not look like a domain.');
    expect(document.querySelector('b')).toBeNull();
  });

  it.each(['e', 'example', 'example.', 'my-site'])(
    'does not complain while a name is still being typed: %j',
    (typed) => {
      type(typed);
      expect(note()).toBe('');
    },
  );

  it('follows a change made elsewhere, such as in the checker', () => {
    store.set('example.org');
    expect(shown()).toEqual(['you@example.org', 'example.org']);
  });
});
