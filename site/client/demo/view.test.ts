// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { startCountdown } from '../../../src/send/countdown';
import { UNDO_SECONDS } from './model';
import { createDemo, type Demo } from './view';

let demo: Demo;
let mount: HTMLElement;
let used: number;
let sent: number;
let running: { tick(): void; canceled: boolean } | null;

const countdown: typeof startCountdown = (seconds, onTick, onDone) => {
  let remaining = seconds;
  const mine = {
    canceled: false,
    tick() {
      remaining -= 1;
      if (remaining > 0) onTick(remaining);
      else onDone();
    },
  };
  running = mine;
  return {
    cancel() {
      mine.canceled = true;
    },
  };
};

const text = (selector: string) => document.querySelector(selector)?.textContent ?? null;
const press = (selector: string) => document.querySelector<HTMLElement>(selector)?.click();
const finishCountdown = () => {
  for (let second = 0; second < UNDO_SECONDS; second += 1) running?.tick();
};

beforeEach(() => {
  document.body.innerHTML =
    '<button id="elsewhere">Elsewhere</button><div class="compose-window" role="img" aria-label="A picture">still</div>';
  mount = document.querySelector<HTMLElement>('.compose-window') ?? document.body;
  used = 0;
  sent = 0;
  running = null;
  demo = createDemo(mount, 'example.org', {
    now: () => Date.UTC(2026, 11, 14),
    countdown,
    onUsed: () => (used += 1),
    onSent: () => (sent += 1),
  });
});

describe('createDemo', () => {
  it('takes the place of the picture, as something that can be used', () => {
    expect(mount.textContent).not.toContain('still');
    expect(mount.getAttribute('role')).toBe('group');
    expect(mount.getAttribute('aria-label')).toBe('A compose window you can try');
  });

  it('offers three addresses in From, two of them on the visitor’s domain', () => {
    press('.ehlo-from-button');
    expect(
      [...document.querySelectorAll('.ehlo-from-option')].map((option) => option.textContent),
    ).toEqual([
      'Ada Lovelace <you@gmail.com>Gmail',
      'Ada Lovelace <ada@example.org>ehlo · Resend',
      'Analytical Engines <hello@example.org>ehlo · Resend',
    ]);
  });

  it('opens on the first of your own addresses, marked beside Send', () => {
    expect(text('.ehlo-from-text')).toBe('Ada Lovelace <ada@example.org>');
    expect(text('.ehlo-chip-text')).toBe('as ada@example.org');
    expect(text('.demo-body')).toContain('Ada Lovelace');
  });

  it('swaps the signature with the address, and puts Gmail’s back for the Gmail address', () => {
    demo.dispatch({ type: 'choose', index: 2 }, 'visitor');
    expect(text('.demo-body')).toContain('Numbers, woven.');
    expect(text('.demo-body')).not.toContain('Sent from Gmail');
    demo.dispatch({ type: 'choose', index: 0 }, 'visitor');
    expect(text('.demo-body')).toContain('Sent from Gmail');
    expect(text('.demo-body')).not.toContain('Numbers, woven.');
    expect(document.querySelector('.ehlo-chip')).toBeNull();
  });

  it('follows a choice made in the real From list', () => {
    press('.ehlo-from-button');
    document.querySelectorAll<HTMLElement>('.ehlo-from-option')[2]?.click();
    expect(demo.state().selected).toBe(2);
    expect(text('.ehlo-chip-text')).toBe('as hello@example.org');
  });

  it('counts down after Send, and Cancel goes back to the message', () => {
    press('.compose-send');
    expect(text('.ehlo-overlay-text')).toBe(`Sending as ada@example.org in ${UNDO_SECONDS}s`);
    running?.tick();
    expect(text('.ehlo-overlay-text')).toBe(`Sending as ada@example.org in ${UNDO_SECONDS - 1}s`);
    press('.ehlo-overlay .ehlo-button-primary');
    expect(document.querySelector('.ehlo-overlay')).toBeNull();
    expect(running?.canceled).toBe(true);
    expect(sent).toBe(0);
  });

  it('cancels with the Escape key too', () => {
    press('.compose-send');
    mount.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    expect(document.querySelector('.ehlo-overlay')).toBeNull();
    expect(demo.state().phase).toBe('writing');
  });

  it('says the message has gone, once, and offers to send again', () => {
    press('.compose-send');
    finishCountdown();
    expect(text('.ehlo-banner-text')).toBe('Sent as ada@example.org.');
    expect(sent).toBe(1);
    const again = [...document.querySelectorAll<HTMLElement>('.ehlo-banner button')].find(
      (button) => button.textContent === 'Send again',
    );
    again?.click();
    expect(document.querySelector('.ehlo-banner')).toBeNull();
    expect(demo.state().phase).toBe('writing');
  });

  it('says Gmail sent it when the Gmail address was chosen', () => {
    demo.dispatch({ type: 'choose', index: 0 }, 'visitor');
    press('.compose-send');
    expect(text('.ehlo-banner-text')).toBe('Gmail sent this one itself, as before.');
  });

  it('tells the page the first time a visitor uses it, and not when it plays itself', () => {
    demo.dispatch({ type: 'choose', index: 2 }, 'play');
    expect(used).toBe(0);
    press('.compose-send');
    press('.ehlo-overlay .ehlo-button-primary');
    expect(used).toBe(1);
  });

  it('leaves the keyboard where it was while it plays itself', () => {
    const elsewhere = document.querySelector<HTMLElement>('#elsewhere');
    elsewhere?.focus();
    demo.dispatch({ type: 'send' }, 'play');
    expect(document.activeElement).toBe(elsewhere);
  });

  it('takes no focus for itself when nothing had it, while it plays itself', () => {
    (document.activeElement as HTMLElement | null)?.blur();
    demo.dispatch({ type: 'send' }, 'play');
    expect(document.activeElement).toBe(document.body);
  });

  it('puts the page back where it was if taking focus scrolled it, while it plays itself', () => {
    // A browser scrolls a focused element into view. Here that is played by hand.
    const focus = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(() => {
      Object.defineProperty(window, 'scrollY', { value: 700, configurable: true });
    });
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    Object.defineProperty(window, 'scrollY', { value: 1500, configurable: true });
    demo.dispatch({ type: 'send' }, 'play');
    expect(scrollTo).toHaveBeenCalledWith(0, 1500);
    focus.mockRestore();
    scrollTo.mockRestore();
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
  });

  it("leaves the page and the keyboard alone when a visitor's countdown ends while they are elsewhere", () => {
    press('.compose-send');
    const elsewhere = document.querySelector<HTMLElement>('#elsewhere');
    elsewhere?.focus();
    finishCountdown();
    expect(document.activeElement).toBe(elsewhere);
  });

  it('gives the keyboard back to Send when a visitor cancels from inside the window', () => {
    press('.compose-send');
    press('.ehlo-overlay .ehlo-button-primary');
    expect(document.activeElement).toBe(document.querySelector('.compose-send'));
  });

  it('cannot be focused while it draws itself, and can be again afterwards', () => {
    const inertAtFocus: boolean[] = [];
    const focus = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(() => {
      inertAtFocus.push(mount.hasAttribute('inert'));
    });
    demo.dispatch({ type: 'send' }, 'play');
    focus.mockRestore();
    expect(inertAtFocus).toContain(true);
    expect(inertAtFocus).not.toContain(false);
    expect(mount.hasAttribute('inert')).toBe(false);
  });

  it('does not have its own countdown and notice read out while it plays itself', () => {
    demo.dispatch({ type: 'send' }, 'play');
    expect(document.querySelector('.ehlo-overlay')?.getAttribute('aria-live')).toBe('off');
    finishCountdown();
    expect(document.querySelector('.ehlo-banner')?.getAttribute('aria-live')).toBe('off');
  });

  it("lets a visitor's own countdown and notice be read out", () => {
    press('.compose-send');
    expect(document.querySelector('.ehlo-overlay')?.hasAttribute('aria-live')).toBe(false);
    finishCountdown();
    expect(document.querySelector('.ehlo-banner')?.hasAttribute('aria-live')).toBe(false);
  });

  it('goes on from a sent message when another address is chosen', () => {
    press('.compose-send');
    finishCountdown();
    demo.dispatch({ type: 'choose', index: 0 }, 'visitor');
    expect(document.querySelector('.ehlo-banner')).toBeNull();
    expect(demo.state()).toMatchObject({ selected: 0, phase: 'writing' });
  });

  it('closes the From list when the page is scrolled, instead of leaving it afloat', () => {
    press('.ehlo-from-button');
    expect(document.querySelector('.ehlo-from-list')).not.toBeNull();
    window.dispatchEvent(new Event('scroll'));
    expect(document.querySelector('.ehlo-from-list')).toBeNull();
  });

  it('starts over when its window leaves the screen in the middle of a countdown', () => {
    press('.compose-send');
    demo.rest();
    expect(document.querySelector('.ehlo-overlay')).toBeNull();
    expect(running?.canceled).toBe(true);
    expect(demo.state().phase).toBe('writing');
    expect(sent).toBe(0);
  });

  it('starts over when its window leaves the screen after a send, taking the notice with it', () => {
    press('.compose-send');
    finishCountdown();
    demo.rest();
    expect(document.querySelector('.ehlo-banner')).toBeNull();
    expect(demo.state().phase).toBe('writing');
  });

  it('takes a new domain: same choice, new addresses, and no countdown left running', () => {
    demo.dispatch({ type: 'choose', index: 2 }, 'visitor');
    press('.compose-send');
    demo.setDomain('example.net');
    expect(document.querySelector('.ehlo-overlay')).toBeNull();
    expect(running?.canceled).toBe(true);
    expect(demo.state()).toMatchObject({ selected: 2, phase: 'writing' });
    expect(text('.ehlo-chip-text')).toBe('as hello@example.net');
    expect(text('.demo-body')).toContain('hello@example.net');
  });
});
