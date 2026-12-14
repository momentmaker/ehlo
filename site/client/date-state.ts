import { dateState, daysLine } from '../dates';

// The page is built showing the state of the day it was built. This shows the state of the
// visitor's own clock instead, which matters in the hours after a month turns.
export function showDateState(doc: Document, now: number): void {
  const state = dateState(now);
  for (const element of doc.querySelectorAll<HTMLElement>('[data-when]'))
    element.hidden = element.dataset.when !== state;
  if (state !== 'before') return;
  for (const element of doc.querySelectorAll<HTMLElement>('[data-days]'))
    element.textContent = daysLine(now);
}
