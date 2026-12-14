import { describe, expect, it } from 'vitest';
import { settingsFromForm } from './settings-form';

describe('settingsFromForm', () => {
  it('takes the seconds and the blind copy as entered', () => {
    expect(settingsFromForm('12', false)).toEqual({ undoSeconds: 12, blindCopy: false });
  });

  it('keeps an explicit 0, which means no time to cancel', () => {
    expect(settingsFromForm('0', true).undoSeconds).toBe(0);
  });

  it.each(['', '   ', 'abc'])('falls back to the usual 5 seconds for "%s"', (entered) => {
    expect(settingsFromForm(entered, true).undoSeconds).toBe(5);
  });

  it('keeps the seconds within the allowed range', () => {
    expect(settingsFromForm('99', true).undoSeconds).toBe(30);
    expect(settingsFromForm('-3', true).undoSeconds).toBe(0);
  });
});
