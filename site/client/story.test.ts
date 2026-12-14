// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { passed, startStory, travel, travelerY } from './story';

describe('travel', () => {
  it('goes from nothing to everything as the page is scrolled to its end', () => {
    expect(travel(0, 2000)).toBe(0);
    expect(travel(500, 2000)).toBe(0.25);
    expect(travel(2000, 2000)).toBe(1);
  });

  it('stays within its bounds when a browser overshoots at either end', () => {
    expect(travel(-40, 2000)).toBe(0);
    expect(travel(2040, 2000)).toBe(1);
  });

  it('has nowhere to go on a page that does not scroll', () => {
    expect(travel(0, 0)).toBe(0);
  });
});

describe('travelerY', () => {
  it('keeps the envelope in the middle band of the window', () => {
    expect(travelerY(0, 1000)).toBe(200);
    expect(travelerY(1, 1000)).toBe(750);
  });
});

describe('passed', () => {
  it('counts a section as passed once its top is at or above the envelope', () => {
    expect(passed([-300, 120, 121, 900], 120)).toEqual([true, true, false, false]);
  });
});

describe('startStory', () => {
  beforeEach(() => {
    document.documentElement.className = '';
    document.body.innerHTML = `<main>
      <section id="top"></section>
      <section id="how"></section>
      <section id="install"></section>
    </main>`;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe(): void {}
        disconnect(): void {}
      },
    );
  });

  it('gives every section but the hero a postmark, hidden from screen readers', () => {
    startStory(document, { alive: true });
    const marks = [...document.querySelectorAll('.postmark')];
    expect(marks.map((mark) => mark.parentElement?.id)).toEqual(['how', 'install']);
    expect(marks.map((mark) => mark.textContent)).toEqual(['ehlohow it works', 'ehlodelivered']);
    for (const mark of marks) expect(mark.getAttribute('aria-hidden')).toBe('true');
  });

  it('stamps nothing and shows no envelope until the message is underway', () => {
    const story = startStory(document, { alive: true });
    expect(document.querySelectorAll('.stamped')).toHaveLength(0);
    expect(document.documentElement.classList.contains('underway')).toBe(false);
    story.depart(null);
    expect(document.documentElement.classList.contains('underway')).toBe(true);
    expect(document.querySelector('.rail')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows everything at rest for a visitor who asked for less motion', () => {
    startStory(document, { alive: false });
    expect(document.querySelectorAll('.stamped')).toHaveLength(2);
    expect(document.querySelector('#install')?.classList.contains('arrived')).toBe(true);
    expect(document.querySelector('.rail')).toBeNull();
  });
});
