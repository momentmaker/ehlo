import { el } from '../../src/ui/dom';
import { whileSeen } from './motion';

const POSTMARKS: Record<string, string> = {
  changing: 'what is changing',
  how: 'how it works',
  check: 'your domain',
  features: 'what you get',
  leaves: 'what leaves',
  source: 'open source',
  install: 'delivered',
};

export function travel(scrollTop: number, scrollMax: number): number {
  if (scrollMax <= 0) return 0;
  return Math.min(1, Math.max(0, scrollTop / scrollMax));
}

// The envelope keeps to the middle band of the window, moving down it as the page is read.
export function travelerY(progress: number, viewHeight: number): number {
  return Math.round(viewHeight * (0.2 + 0.55 * progress));
}

export function passed(tops: number[], y: number): boolean[] {
  return tops.map((top) => top <= y);
}

export interface Story {
  // The message sets off, from the demo window when a send has just completed there.
  depart(from: HTMLElement | null): void;
}

// Effects 3, 5 and 8: one message travels down the page, stamps each section and arrives.
export function startStory(doc: Document, options: { alive: boolean }): Story {
  const root = doc.documentElement;
  const sections = [...doc.querySelectorAll<HTMLElement>('main section[id]')].filter(
    (section) => section.id in POSTMARKS,
  );
  for (const section of sections)
    section.append(
      el('span', { class: 'postmark', attrs: { 'aria-hidden': 'true' } }, [
        el('b', { text: 'ehlo' }),
        el('i', { text: POSTMARKS[section.id] ?? '' }),
      ]),
    );

  const arrival = doc.querySelector('#install');
  if (!options.alive) {
    for (const section of sections) section.classList.add('stamped');
    arrival?.classList.add('arrived');
    return { depart: () => undefined };
  }

  const view = doc.defaultView ?? window;
  const traveler = el('span', { class: 'traveler' });
  doc.body.append(el('div', { class: 'rail', attrs: { 'aria-hidden': 'true' } }, [traveler]));
  let underway = false;
  let queued = false;

  function update(): void {
    queued = false;
    const y = travelerY(
      travel(view.scrollY, root.scrollHeight - view.innerHeight),
      view.innerHeight,
    );
    traveler.style.transform = `translateY(${y}px)`;
    const stamped = passed(
      sections.map((section) => section.getBoundingClientRect().top),
      y,
    );
    // A postmark stays once it has landed, whichever way the page is scrolled afterwards.
    sections.forEach((section, index) => {
      if (stamped[index]) section.classList.add('stamped');
    });
    if (arrival?.classList.contains('stamped')) arrival.classList.add('arrived');
  }

  function onScroll(): void {
    if (!underway || queued) return;
    queued = true;
    view.requestAnimationFrame(update);
  }
  view.addEventListener('scroll', onScroll, { passive: true });
  view.addEventListener('resize', onScroll);

  function depart(from: HTMLElement | null): void {
    if (underway) return;
    underway = true;
    root.classList.add('underway');
    update();
    const landing = traveler.getBoundingClientRect();
    // No line beside the text on a narrow screen, so there is nowhere to fly to.
    if (from === null || landing.width === 0) return;
    from.classList.add('folding');
    view.setTimeout(() => from.classList.remove('folding'), 900);
    const start = from.getBoundingClientRect();
    traveler.animate(
      [
        {
          transform: `translate(${start.left + start.width / 2 - landing.left}px, ${start.top + start.height / 2}px) scale(5)`,
          opacity: 0,
        },
        { opacity: 1, offset: 0.25 },
        { transform: traveler.style.transform, opacity: 1 },
      ],
      { duration: 800, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' },
    );
  }

  // A visitor who scrolls on before any send has completed still gets the story.
  const hero = doc.querySelector('#top');
  if (hero !== null)
    whileSeen(hero, (visible) => {
      if (!visible) depart(null);
    });

  return { depart };
}
