const SVG = 'http://www.w3.org/2000/svg';

function shape(doc: Document, tag: string, attributes: Record<string, string>): SVGElement {
  const created = doc.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) created.setAttribute(name, value);
  return created;
}

const LOOK_EVERY_MS = 250;
const LOOKS = 40;

// Gmail colors its sidebar text for the theme but leaves an icon slot with a dark default, so
// the drawing copies the color of the item's own name.
function matchItsName(holder: HTMLElement, item: Element): void {
  const name = item.querySelector('.inboxsdk__navItem_name');
  const view = holder.ownerDocument.defaultView;
  if (name && view) holder.style.color = view.getComputedStyle(name).color;
}

// InboxSDK puts the icon on the page some time after it is handed over, so this looks for the
// item it ended up in. Afterward the pointer reaching the item is the cue to look again, which
// picks up a theme changed without a reload.
function followItsName(holder: HTMLElement, looksLeft: number): void {
  const item = holder.closest('.inboxsdk__navItem');
  if (item) {
    matchItsName(holder, item);
    item.addEventListener('mouseenter', () => matchItsName(holder, item));
    return;
  }
  if (looksLeft > 0) setTimeout(() => followItsName(holder, looksLeft - 1), LOOK_EVERY_MS);
}

// The logo's letter as a line drawing, at the size and weight of Gmail's own sidebar icons.
export function createSentIcon(doc: Document): HTMLElement {
  const holder = doc.createElement('div');
  holder.className = 'ehlo-nav-icon';
  const drawing = shape(doc, 'svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' });
  drawing.append(
    shape(doc, 'path', {
      d: 'M3.6 10H14.8A5.6 5.6 0 1 0 13.2 14',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.7',
      'stroke-opacity': '0.85',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
    shape(doc, 'circle', { cx: '17', cy: '15.2', r: '1.9', fill: '#ff5a36' }),
  );
  holder.append(drawing);
  setTimeout(() => followItsName(holder, LOOKS), LOOK_EVERY_MS);
  return holder;
}
