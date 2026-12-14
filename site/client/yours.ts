import { DEFAULT_DOMAIN, withDomain, type DomainStore } from './domain';
import { flipFrames } from './flip';

const FRAME_MS = 26;
const turning = new WeakMap<Element, number>();

function onScreen(element: Element): boolean {
  const box = element.getBoundingClientRect();
  return box.bottom > 0 && box.top < window.innerHeight;
}

// Effect 4. A text that is off screen, or changing again before it has settled, is written at
// once: nothing animates where nobody can see it.
function write(element: Element, text: string, animate: boolean): void {
  window.clearTimeout(turning.get(element));
  const frames = animate && onScreen(element) ? flipFrames(element.textContent ?? '', text) : [];
  if (frames.length === 0) {
    element.textContent = text;
    return;
  }
  const show = (index: number): void => {
    element.textContent = frames[index] ?? text;
    if (index < frames.length - 1)
      turning.set(
        element,
        window.setTimeout(() => show(index + 1), FRAME_MS),
      );
  };
  show(0);
}

export function connectYours(
  root: ParentNode,
  store: DomainStore,
  options: { animate: boolean },
): void {
  const row = root.querySelector<HTMLElement>('.yours');
  const box = root.querySelector<HTMLInputElement>('#your-domain');
  const note = root.querySelector<HTMLElement>('.yours-note');
  if (row === null || box === null || note === null) return;
  row.hidden = false;

  store.onChange((domain) => {
    for (const element of root.querySelectorAll('[data-with-domain]'))
      write(
        element,
        withDomain(element.getAttribute('data-with-domain') ?? '', domain),
        options.animate,
      );
  });

  box.addEventListener('input', () => {
    const understood = store.set(box.value);
    const domain = store.get();
    // One label, perhaps with its dot, is a name still being typed, not a mistake.
    const typing = /^[a-z0-9-]*\.?$/i.test(box.value.trim());
    if (!understood && typing) note.textContent = '';
    else if (!understood) note.textContent = 'That does not look like a domain.';
    else
      note.textContent =
        domain === DEFAULT_DOMAIN ? '' : `Showing ${domain}. It stays in this page.`;
  });
}
