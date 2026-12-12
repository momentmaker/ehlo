// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { findGmailFromRow, placeFromRow } from './from-row';

const GMAIL_FROM_ROW =
  '<tr class="bzf zm"><td class="ok az4"><label class="gO zl">From</label></td><td class="az3"><div class="J-JN-M-I J-J5-Ji az2 az4 L3" role="button" tabindex="1" aria-haspopup="true" aria-expanded="false"><div class="J-J5-Ji J-JN-M-I-Jm"><span dir="ltr">ada lovelace &lt;ada@gmail.com&gt;</span></div><div class="J-J5-Ji J-JN-M-I-JG"></div></div><div class="ow"></div></td></tr>';
const TO_ROW =
  '<tr class="bzf"><td class="ok"><span class="gO">To</span></td><td class="az3"><input role="combobox"></td></tr>';
const CC_ROW = '<tr class="bzf"><td class="ok"><span class="gO">Cc</span></td><td></td></tr>';

function compose(rows: string | null): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML =
    rows === null ? '<div>no table</div>' : `<table class="GS"><tbody>${rows}</tbody></table>`;
  return root;
}

function content(): HTMLElement {
  const element = document.createElement('div');
  element.className = 'content';
  return element;
}

function rowClasses(root: HTMLElement): string[] {
  return [...root.querySelectorAll('tr')].map((row) => row.className);
}

describe('findGmailFromRow', () => {
  it("finds Gmail's own From row", () => {
    const root = compose(GMAIL_FROM_ROW + TO_ROW + CC_ROW);
    expect(findGmailFromRow(root)?.className).toBe('bzf zm');
  });

  it('finds nothing when Gmail shows no From row', () => {
    expect(findGmailFromRow(compose(TO_ROW + CC_ROW))).toBeNull();
  });
});

describe('placeFromRow', () => {
  it("puts ehlo's row where Gmail's From row is", () => {
    const root = compose(GMAIL_FROM_ROW + TO_ROW + CC_ROW);
    placeFromRow(root, content());
    expect(rowClasses(root)).toEqual(['bzf ehlo-from-row', 'bzf zm', 'bzf', 'bzf']);
  });

  it('puts it first when Gmail has no From row', () => {
    const root = compose(TO_ROW + CC_ROW);
    placeFromRow(root, content());
    expect(rowClasses(root)).toEqual(['bzf ehlo-from-row', 'bzf', 'bzf']);
  });

  it("builds the row in the shape of Gmail's own, so it lines up", () => {
    const root = compose(TO_ROW);
    placeFromRow(root, content());
    const row = root.querySelector('.ehlo-from-row') as HTMLElement;
    expect(row.querySelector('td.ok.az4 > .gO.zl')?.textContent).toBe('From');
    expect(row.querySelector('td.az3 > .content')).not.toBeNull();
  });

  it("is not mistaken for Gmail's From row afterwards", () => {
    const root = compose(TO_ROW);
    placeFromRow(root, content());
    expect(findGmailFromRow(root)).toBeNull();
  });

  it('returns a way to take the row out again', () => {
    const root = compose(TO_ROW);
    const remove = placeFromRow(root, content());
    remove?.();
    expect(root.querySelector('.ehlo-from-row')).toBeNull();
  });

  it("returns null when Gmail's recipient table is not there", () => {
    const root = compose(null);
    expect(placeFromRow(root, content())).toBeNull();
    expect(root.querySelector('.ehlo-from-row')).toBeNull();
  });

  it("goes beside Gmail's From row even when that row sits in another part of the table", () => {
    const root = document.createElement('div');
    root.innerHTML = `<table class="GS"><tbody>${TO_ROW}</tbody><tbody>${GMAIL_FROM_ROW}</tbody></table>`;
    expect(placeFromRow(root, content())).not.toBeNull();
    expect(root.querySelector('.ehlo-from-row')?.nextElementSibling?.className).toBe('bzf zm');
  });
});
