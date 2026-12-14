import { createTxtLookup } from '../../src/domain/dns-google';
import { startCountdown } from '../../src/send/countdown';
import { connectChecker } from './checker';
import { connectCopy } from './copy';
import { stageDemo } from './demo/stage';
import { createDemo } from './demo/view';
import { createDomainStore } from './domain';
import { flyDot } from './dot';
import { whenSeen, whileSeen } from './motion';
import { startStory } from './story';
import { track } from './track';
import { connectYours } from './yours';

// Set by the script every page loads before this one.
const alive = document.documentElement.classList.contains('alive');

const domain = createDomainStore();
connectYours(document, domain, { animate: alive });

const story = startStory(document, { alive });

const picture = document.querySelector<HTMLElement>('.compose-window');
const caption = document.querySelector<HTMLElement>('.compose figcaption');
if (picture !== null) {
  const demo = createDemo(picture, domain.get(), {
    now: () => Date.now(),
    countdown: startCountdown,
    onUsed: () => track('demo used'),
    onSent: () => story.depart(picture),
  });
  domain.onChange((next) => demo.setDomain(next));
  // A notice about the demo's message has no business following a reader down the page.
  whileSeen(picture, (visible) => {
    if (!visible) demo.dispatch({ type: 'again' }, 'play');
  });
  const figure = picture.closest<HTMLElement>('figure');
  if (figure !== null)
    stageDemo(figure, demo, {
      alive,
      clock: {
        set: (run, ms) => window.setTimeout(run, ms),
        clear: (id) => window.clearTimeout(id),
      },
    });
  if (caption !== null) caption.textContent = 'A demo. Nothing is sent.';
}

connectChecker(document, domain, {
  lookup: createTxtLookup((input, init) => fetch(input, init)),
  now: () => Date.now(),
});

const routes = document.querySelector('.routes');
if (alive) {
  flyDot(document);
  if (routes !== null) {
    whenSeen(routes, () => routes.classList.add('drawn'));
    whileSeen(routes, (visible) => routes.classList.toggle('seen', visible));
  }
}

connectCopy(document, (text) => navigator.clipboard.writeText(text));
