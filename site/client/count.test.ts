// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { countPresses } from './count';

let counted: string[];

function press(selector: string): MouseEvent {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  document.querySelector(selector)?.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  counted = [];
  // A new root for every test: a listener left on the body by one test would count in the next.
  document.body.innerHTML = `<div id="root">
    <a id="install" href="#install" data-count="install pressed"><span id="inside">Install</span></a>
    <a id="plain" href="#plain">Privacy</a>
  </div>`;
  const root = document.querySelector<HTMLElement>('#root');
  if (root === null) throw new Error('the test page has no root');
  countPresses(root, (name) => counted.push(name));
});

describe('countPresses', () => {
  it('counts a press on a link that asks to be counted, by its name', () => {
    press('#install');
    expect(counted).toEqual(['install pressed']);
  });

  it('counts a press that lands on something inside the link', () => {
    press('#inside');
    expect(counted).toEqual(['install pressed']);
  });

  it('counts nothing for any other link', () => {
    press('#plain');
    expect(counted).toEqual([]);
  });

  it('never holds the link up', () => {
    expect(press('#install').defaultPrevented).toBe(false);
  });
});
