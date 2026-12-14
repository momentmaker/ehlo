import { startCountdown } from '../../src/send/countdown';
import { createDemo } from './demo/view';
import { createDomainStore } from './domain';
import { track } from './track';
import { connectYours } from './yours';

// Set by the script every page loads before this one.
const alive = document.documentElement.classList.contains('alive');

const domain = createDomainStore();
connectYours(document, domain, { animate: alive });

const picture = document.querySelector<HTMLElement>('.compose-window');
const caption = document.querySelector<HTMLElement>('.compose figcaption');
if (picture !== null) {
  const demo = createDemo(picture, domain.get(), {
    now: () => Date.now(),
    countdown: startCountdown,
    onUsed: () => track('demo used'),
    onSent: () => undefined,
  });
  domain.onChange((next) => demo.setDomain(next));
  if (caption !== null) caption.textContent = 'A demo. Nothing is sent.';
}
