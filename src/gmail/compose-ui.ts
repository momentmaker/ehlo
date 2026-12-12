import type { ErrorAction, OverlayState } from '../send/compose-handle';

const KEPT_FROM_THE_DRAFT = ['keydown', 'keypress', 'beforeinput', 'paste', 'drop'] as const;

export interface Overlay {
  show(state: OverlayState): void;
  hide(): void;
}

function button(doc: Document, label: string): HTMLButtonElement {
  const element = doc.createElement('button');
  element.type = 'button';
  element.className = 'ehlo-button';
  element.textContent = label;
  return element;
}

export function createOverlay(host: HTMLElement): Overlay {
  const doc = host.ownerDocument;
  const element = doc.createElement('div');
  element.className = 'ehlo-overlay';
  element.setAttribute('role', 'status');
  element.tabIndex = -1;

  const text = doc.createElement('div');
  text.className = 'ehlo-overlay-text';
  const cancel = button(doc, 'Cancel');
  element.append(text, cancel);

  let onCancel: (() => void) | null = null;
  cancel.addEventListener('click', () => onCancel?.());

  function keepFromDraft(event: Event): void {
    if (event.target instanceof Node && element.contains(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  return {
    show(state) {
      text.textContent = state.text;
      onCancel = state.onCancel;
      cancel.hidden = state.onCancel === null;
      if (element.isConnected) return;

      if (getComputedStyle(host).position === 'static') host.classList.add('ehlo-overlay-host');
      host.append(element);
      for (const type of KEPT_FROM_THE_DRAFT) host.addEventListener(type, keepFromDraft, true);
      (state.onCancel === null ? element : cancel).focus();
    },
    hide() {
      if (!element.isConnected) return;
      element.remove();
      host.classList.remove('ehlo-overlay-host');
      for (const type of KEPT_FROM_THE_DRAFT) host.removeEventListener(type, keepFromDraft, true);
    },
  };
}

export function fillNotice(element: HTMLElement, message: string, actions: ErrorAction[]): void {
  const doc = element.ownerDocument;
  element.classList.add('ehlo-notice');
  element.setAttribute('role', 'alert');

  const text = doc.createElement('span');
  text.className = 'ehlo-notice-text';
  text.textContent = message;

  const buttons = actions.map((action) => {
    const actionButton = button(doc, action.label);
    actionButton.addEventListener('click', () => action.run());
    return actionButton;
  });
  element.replaceChildren(text, ...buttons);
}
