import { onOwnCalendar } from '../dates';
import { countPresses } from './count';
import { showDateState } from './date-state';

declare global {
  interface Window {
    // Set by the Umami script, when the site loads it and it is allowed to run.
    umami?: { track(name: string): void };
  }
}

const now = new Date();
showDateState(document, onOwnCalendar(now.getTime(), now.getTimezoneOffset()));
countPresses(document.body, (name) => window.umami?.track(name));
