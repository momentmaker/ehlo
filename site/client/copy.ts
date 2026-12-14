// Copies what the block next to a button says at the moment of the press, so a prompt that
// names the visitor's domain is copied with it.
export function connectCopy(root: ParentNode, write: (text: string) => Promise<void>): void {
  for (const press of root.querySelectorAll<HTMLElement>('[data-copy]')) {
    const block = press.parentElement;
    const source = block?.querySelector('code');
    const note = block?.querySelector<HTMLElement>('.copy-note');
    if (!source || !note) continue;
    press.hidden = false;
    press.addEventListener('click', () => {
      write(source.textContent ?? '').then(
        () => (note.textContent = 'Copied.'),
        () => (note.textContent = 'Could not copy. Select the text and copy it by hand.'),
      );
    });
  }
}
