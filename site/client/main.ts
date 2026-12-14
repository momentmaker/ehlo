import { onOwnCalendar } from '../dates';
import { countPresses } from './count';
import { showDateState } from './date-state';
import { motionAllowed } from './motion';

// Styles that hide something until an effect reveals it are written under .alive, so a page
// without scripts, and a visitor who asked for less motion, see everything from the start.
document.documentElement.classList.add(motionAllowed(window) ? 'alive' : 'still');

declare global {
  interface Window {
    // Set by the Umami script, when the site loads it and it is allowed to run.
    umami?: { track(name: string): void };
  }
}

const now = new Date();
showDateState(document, onOwnCalendar(now.getTime(), now.getTimezoneOffset()));
countPresses(document.body, (name) => window.umami?.track(name));
