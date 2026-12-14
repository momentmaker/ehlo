import { beforeEach, describe, expect, it } from 'vitest';
import { createSecret } from './secret';

let found: number;
let key: (key: string, typing: boolean) => void;

const type = (text: string, typing = false) => [...text].forEach((letter) => key(letter, typing));

beforeEach(() => {
  found = 0;
  key = createSecret('ehlo', () => (found += 1));
});

describe('createSecret', () => {
  it('answers when the word is typed', () => {
    type('ehlo');
    expect(found).toBe(1);
  });

  it('answers whatever came before, and in capitals too', () => {
    type('hello EHLO');
    expect(found).toBe(1);
  });

  it('answers again when it is typed again', () => {
    type('ehloehlo');
    expect(found).toBe(2);
  });

  it('does not listen to what is typed into a field', () => {
    type('ehlo', true);
    expect(found).toBe(0);
  });

  it('starts over when a key that is not a letter comes between', () => {
    type('eh');
    key('Shift', false);
    type('lo');
    expect(found).toBe(0);
  });
});
