const ONLY_THE_EXAMPLE = ' My domain is yourdomain.com.';

// An assistant would take the example domain for the person's own.
export function withoutExample(text: string): string {
  return text.replace(ONLY_THE_EXAMPLE, '');
}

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
      // Inside a promise, so that a browser with no clipboard at all ends in the same message.
      Promise.resolve()
        .then(() => write(source.textContent ?? ''))
        .then(
          () => (note.textContent = 'Copied.'),
          () => (note.textContent = 'Could not copy. Select the text and copy it by hand.'),
        );
    });
  }
}
