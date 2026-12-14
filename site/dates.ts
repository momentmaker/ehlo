import { SEND_AS_CUTOFF } from '../src/send/from-entries';

export type DateState = 'before' | 'during' | 'after';

export const DATE_STATES: DateState[] = ['before', 'during', 'after'];

// Google has said "January 2027" and no day. The month begins here and ends at the moment the
// extension itself stops offering Gmail's own addresses.
export const JANUARY_START = Date.UTC(2027, 0, 1);

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

// January begins at midnight where the visitor is, not at midnight in Greenwich: otherwise the
// page would still count down to January through the morning of January 1 in Tokyo. The offset
// is what Date.getTimezoneOffset() gives: minutes behind Greenwich. The build passes no
// offset, so the page as written shows the state of the Greenwich calendar.
export function onOwnCalendar(now: number, minutesBehindGreenwich: number): number {
  return now - minutesBehindGreenwich * MINUTE_MS;
}

export function dateState(now: number): DateState {
  if (now < JANUARY_START) return 'before';
  return now < SEND_AS_CUTOFF ? 'during' : 'after';
}

export function daysLine(now: number): string {
  const days = Math.ceil((JANUARY_START - now) / DAY_MS);
  return days === 1 ? '1 day until January 2027' : `${days} days until January 2027`;
}
