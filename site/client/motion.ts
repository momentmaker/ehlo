export function motionAllowed(view: Window): boolean {
  return !view.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Calls back once, the first time any part of the element is on screen.
export function whenSeen(element: Element, seen: () => void): void {
  if (typeof IntersectionObserver === 'undefined') {
    seen();
    return;
  }
  const watcher = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    watcher.disconnect();
    seen();
  });
  watcher.observe(element);
}

// Calls back every time the element comes on screen or leaves it, so that nothing has to
// animate while nobody can see it.
export function whileSeen(element: Element, change: (visible: boolean) => void): void {
  if (typeof IntersectionObserver === 'undefined') {
    change(true);
    return;
  }
  new IntersectionObserver((entries) => {
    for (const entry of entries) change(entry.isIntersecting);
  }).observe(element);
}
