export interface FocusMark {
  id: string;
  action: string;
}

// Redrawing the address cards replaces the button that was pressed. These two put keyboard
// focus back on the same button of the same card afterward.
export function markFocus(doc: Document): FocusMark | null {
  const active = doc.activeElement;
  const action = active?.getAttribute('data-action');
  const id = active?.closest('[data-id]')?.getAttribute('data-id');
  return action && id ? { id, action } : null;
}

export function restoreFocus(root: ParentNode, mark: FocusMark | null): void {
  if (mark === null) return;
  const card = [...root.querySelectorAll<HTMLElement>('[data-id]')].find(
    (candidate) => candidate.getAttribute('data-id') === mark.id,
  );
  [...(card?.querySelectorAll<HTMLElement>('[data-action]') ?? [])]
    .find((candidate) => candidate.getAttribute('data-action') === mark.action)
    ?.focus();
}
