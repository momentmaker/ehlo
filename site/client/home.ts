import { createTxtLookup } from '../../src/domain/dns-google';
import { startCountdown } from '../../src/send/countdown';
import { connectChecker } from './checker';
import { connectCopy, withoutExample } from './copy';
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
  // Set once the stage exists. The demo is made first, because the stage plays it.
  let leaveToVisitor = (): void => undefined;
  const demo = createDemo(picture, domain.get(), {
    now: () => Date.now(),
    countdown: startCountdown,
    onUsed: () => {
      track('demo used');
      leaveToVisitor();
    },
    onSent: () => story.depart(picture),
  });
  domain.onChange((next) => demo.setDomain(next));
  // A notice about the demo's message has no business following a reader down the page.
  whileSeen(picture, (visible) => {
    if (!visible) demo.rest();
  });
  const figure = picture.closest<HTMLElement>('figure');
  if (figure !== null)
    leaveToVisitor = stageDemo(figure, demo, {
      alive,
      clock: {
        set: (run, ms) => window.setTimeout(run, ms),
        clear: (id) => window.clearTimeout(id),
      },
    });
  if (caption !== null) caption.textContent = 'A demo. Nothing is sent.';
}

connectChecker(document, domain, {
  // Without a referrer the request carries the domain's name and nothing else, as the page says.
  lookup: createTxtLookup((input, init) =>
    fetch(input, { ...init, referrerPolicy: 'no-referrer' }),
  ),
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

connectCopy(document, (text) => navigator.clipboard.writeText(withoutExample(text)));
