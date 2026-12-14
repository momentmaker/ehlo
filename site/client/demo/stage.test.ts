// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Clock } from './autoplay';
import type { DemoEvent } from './model';
import { stageDemo } from './stage';
import type { Demo } from './view';

let seen: ((visible: boolean) => void) | null;
let waiting: (() => void) | null;
let played: DemoEvent[];

const clock: Clock = {
  set(run) {
    waiting = run;
    return 1;
  },
  clear() {
    waiting = null;
  },
};

let leave: () => void;

function stage(alive: boolean): HTMLElement {
  document.body.innerHTML =
    '<figure class="compose"><div class="compose-window"><button id="inside">From</button></div><figcaption>A demo. Nothing is sent.</figcaption></figure>';
  const figure = document.querySelector<HTMLElement>('figure') ?? document.body;
  const demo: Demo = {
    dispatch: (event, by) => {
      if (by === 'play') played.push(event);
    },
    rest: () => undefined,
    setDomain: () => undefined,
    state: () => ({ selected: 1, phase: 'writing', remaining: 0, sends: 0 }),
  };
  leave = stageDemo(figure, demo, { alive, clock });
  return figure;
}

const control = () => document.querySelector<HTMLButtonElement>('.demo-pause');

beforeEach(() => {
  seen = null;
  waiting = null;
  played = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        seen = (visible) => callback([{ isIntersecting: visible }]);
      }
      observe(): void {}
      disconnect(): void {}
    },
  );
});

describe('stageDemo', () => {
  it('plays only while the window is on screen', () => {
    stage(true);
    expect(waiting).toBeNull();
    seen?.(true);
    expect(waiting).not.toBeNull();
    seen?.(false);
    expect(waiting).toBeNull();
  });

  it('acts through the demo, as the demo and not as a visitor', () => {
    stage(true);
    seen?.(true);
    waiting?.();
    expect(played).toHaveLength(1);
  });

  it('has a control that pauses and plays, and keeps a pause the visitor asked for', () => {
    stage(true);
    seen?.(true);
    expect(control()?.textContent).toBe('Pause the demo');
    control()?.click();
    expect(waiting).toBeNull();
    expect(control()?.textContent).toBe('Play the demo');
    seen?.(false);
    seen?.(true);
    expect(waiting).toBeNull();
    control()?.click();
    expect(waiting).not.toBeNull();
  });

  it.each([
    ['a press', new Event('pointerdown', { bubbles: true })],
    ['a key', new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })],
    ['the keyboard’s focus', new FocusEvent('focusin', { bubbles: true })],
  ])('stops for good at %s inside the window, and takes the control away', (_what, event) => {
    stage(true);
    seen?.(true);
    document.querySelector('#inside')?.dispatchEvent(event);
    expect(waiting).toBeNull();
    expect(control()).toBeNull();
    seen?.(false);
    seen?.(true);
    expect(waiting).toBeNull();
  });

  it('stops for good when told a visitor has used the demo from outside its window', () => {
    stage(true);
    seen?.(true);
    leave();
    expect(waiting).toBeNull();
    expect(control()).toBeNull();
  });

  it("cancels a countdown of its own at the visitor's first touch, so no key is held back", () => {
    stage(true);
    seen?.(true);
    document
      .querySelector('#inside')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(played).toContainEqual({ type: 'cancel' });
  });

  it('does not play at all for a visitor who asked for less motion', () => {
    stage(false);
    seen?.(true);
    expect(waiting).toBeNull();
    expect(control()).toBeNull();
  });
});
