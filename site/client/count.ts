// Counts a press on anything marked data-count, by its name, and lets the press go on as if
// nobody were counting: the link is followed at once, whether or not the counter is there.
export function countPresses(root: HTMLElement, track: (name: string) => void): void {
  root.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const name = event.target.closest('[data-count]')?.getAttribute('data-count');
    if (name) track(name);
  });
}
