import { el } from '../../src/ui/dom';

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

// Where the line through the struck words sits, as a share of their height. The styles draw
// the line at the same height.
const LINE = 0.55;
const START_MS = 300;
const FLIGHT_MS = 1700;
const REACHES_WORDS = 0.3;
const LEAVES_WORDS = 0.68;

export function flight(logoDot: Box, strike: Box, target: Box): Point[] {
  const line = strike.top + strike.height * LINE;
  return [
    { x: logoDot.left + logoDot.width / 2, y: logoDot.top + logoDot.height / 2 },
    { x: strike.left, y: line },
    { x: strike.left + strike.width, y: line },
    { x: target.left + 18, y: target.top + 20 },
  ];
}

// Effect 1: the dot leaves the logo, draws the line through "Send mail as" and comes to rest by
// the compose window.
export function flyDot(doc: Document): void {
  const view = doc.defaultView ?? window;
  const logo = doc.querySelector('.site-header .mark circle');
  const words = doc.querySelector<HTMLElement>('#top h1 [data-when]:not([hidden]) s');
  const target = doc.querySelector('.compose-window');
  const strike = (): void => {
    for (const each of doc.querySelectorAll('#top h1 s')) each.classList.add('struck');
  };
  const box = words?.getBoundingClientRect();
  // Arriving further down the page, at a #heading: the line is simply there.
  if (!logo || !target || !box || box.bottom < 0 || box.top > view.innerHeight) {
    strike();
    return;
  }

  const dot = el('span', { class: 'flying-dot', attrs: { 'aria-hidden': 'true' } });
  doc.body.append(dot);
  const at = (point: Point | undefined): string =>
    `translate(${point?.x ?? 0}px, ${point?.y ?? 0}px)`;
  const points = flight(logo.getBoundingClientRect(), box, target.getBoundingClientRect());
  const flying = dot.animate(
    [
      { transform: at(points[0]), offset: 0 },
      { transform: at(points[1]), offset: REACHES_WORDS },
      { transform: at(points[2]), offset: LEAVES_WORDS },
      { transform: at(points[3]), offset: 1 },
    ],
    { duration: FLIGHT_MS, delay: START_MS, easing: 'ease-in-out', fill: 'both' },
  );
  view.setTimeout(strike, START_MS + FLIGHT_MS * REACHES_WORDS);
  flying.onfinish = () => dot.remove();
}
