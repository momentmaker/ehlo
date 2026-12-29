import { describe, expect, it } from 'vitest';
import { reasonOf } from './reason';

describe('reasonOf', () => {
  it('gives the words of an error without its type in front', () => {
    // #given
    const error = new Error('Chrome was not allowed to connect ehlo.');

    // #when
    const reason = reasonOf(error);

    // #then
    expect(reason).toBe('Chrome was not allowed to connect ehlo.');
  });

  it('gives whatever else was thrown as text', () => {
    // #given
    const thrown = 'plain words';

    // #when
    const reason = reasonOf(thrown);

    // #then
    expect(reason).toBe('plain words');
  });
});
