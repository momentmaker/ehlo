import { describe, expect, it } from 'vitest';
import { SEND_AS_CUTOFF } from '../src/send/from-entries';
import { dateState, daysLine, JANUARY_START, onOwnCalendar } from './dates';

const TOKYO = -540;
const LOS_ANGELES = 480;

describe('onOwnCalendar', () => {
  it('begins January at midnight where the visitor is, east of Greenwich', () => {
    const midnightInTokyo = Date.UTC(2026, 11, 31, 15);
    expect(dateState(onOwnCalendar(midnightInTokyo - 1, TOKYO))).toBe('before');
    expect(dateState(onOwnCalendar(midnightInTokyo, TOKYO))).toBe('during');
  });

  it('begins January at midnight where the visitor is, west of Greenwich', () => {
    const afternoonInLosAngeles = Date.UTC(2027, 0, 1);
    expect(dateState(onOwnCalendar(afternoonInLosAngeles, LOS_ANGELES))).toBe('before');
    expect(daysLine(onOwnCalendar(afternoonInLosAngeles, LOS_ANGELES))).toBe(
      '1 day until January 2027',
    );
    expect(dateState(onOwnCalendar(Date.UTC(2027, 0, 1, 8), LOS_ANGELES))).toBe('during');
  });

  it('changes nothing for a clock on Greenwich time, which is what the build uses', () => {
    expect(onOwnCalendar(JANUARY_START, 0)).toBe(JANUARY_START);
  });
});

describe('dateState', () => {
  it.each([
    ['the middle of December 2026', Date.UTC(2026, 11, 14), 'before'],
    ['the last moment of 2026', JANUARY_START - 1, 'before'],
    ['the first moment of January 2027', JANUARY_START, 'during'],
    ['the last moment of January 2027', SEND_AS_CUTOFF - 1, 'during'],
    ['the first moment of February 2027', SEND_AS_CUTOFF, 'after'],
    ['a year later', Date.UTC(2028, 1, 1), 'after'],
  ])('%s', (_moment, now, state) => {
    expect(dateState(now)).toBe(state);
  });

  it('begins January 2027 at the start of its first day', () => {
    expect(JANUARY_START).toBe(Date.UTC(2027, 0, 1));
  });
});

describe('daysLine', () => {
  it('counts the days still to come', () => {
    expect(daysLine(Date.UTC(2026, 11, 14))).toBe('18 days until January 2027');
  });

  it('counts a day that has begun as a whole day', () => {
    expect(daysLine(Date.UTC(2026, 11, 14, 15, 30))).toBe('18 days until January 2027');
  });

  it('says "1 day" throughout the last day of December', () => {
    expect(daysLine(Date.UTC(2026, 11, 31))).toBe('1 day until January 2027');
    expect(daysLine(JANUARY_START - 1)).toBe('1 day until January 2027');
  });
});
