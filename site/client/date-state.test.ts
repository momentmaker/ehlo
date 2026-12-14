// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { SEND_AS_CUTOFF } from '../../src/send/from-entries';
import { JANUARY_START } from '../dates';
import { showDateState } from './date-state';

function page(): Document {
  document.body.innerHTML = `
    <h1>
      <span data-when="before">dropping</span>
      <span data-when="during" hidden>dropping this month</span>
      <span data-when="after" hidden>dropped</span>
    </h1>
    <p>
      <span data-when="before"><span data-days>Starting in January 2027</span></span>
      <span data-when="during" hidden>Happening this month</span>
      <span data-when="after" hidden>Gone since January 2027.</span>
    </p>`;
  return document;
}

function shown(doc: Document): (string | undefined)[] {
  return [...doc.querySelectorAll<HTMLElement>('[data-when]')]
    .filter((element) => !element.hidden)
    .map((element) => element.dataset.when);
}

describe('showDateState', () => {
  it.each([
    ['before January', Date.UTC(2026, 11, 14), 'before'],
    ['during January', JANUARY_START, 'during'],
    ['from February', SEND_AS_CUTOFF, 'after'],
  ])('shows only what belongs to the moment, %s', (_moment, now, state) => {
    const doc = page();
    showDateState(doc, now);
    expect(shown(doc)).toEqual([state, state]);
  });

  it('writes the number of days that are left', () => {
    const doc = page();
    showDateState(doc, Date.UTC(2026, 11, 14));
    expect(doc.querySelector('[data-days]')?.textContent).toBe('18 days until January 2027');
  });

  it('leaves the days line alone once January has begun', () => {
    const doc = page();
    showDateState(doc, JANUARY_START);
    expect(doc.querySelector('[data-days]')?.textContent).toBe('Starting in January 2027');
  });
});
