import { onOwnCalendar } from '../dates';
import { countPresses } from './count';
import { showDateState } from './date-state';
import { motionAllowed, whenSeen } from './motion';
import { listenForSecret } from './secret';
import { trackByName } from './track';

// Styles that hide something until an effect reveals it are written under .alive, so a page
// without scripts, and a visitor who asked for less motion, see everything from the start.
document.documentElement.classList.add(motionAllowed(window) ? 'alive' : 'still');

const now = new Date();
showDateState(document, onOwnCalendar(now.getTime(), now.getTimezoneOffset()));
countPresses(document.body, trackByName);

listenForSecret(document);
// Effect 10: ink settles into each heading as it comes into view.
if (document.documentElement.classList.contains('alive'))
  for (const heading of document.querySelectorAll('main h2'))
    whenSeen(heading, () => heading.classList.add('inked'));
