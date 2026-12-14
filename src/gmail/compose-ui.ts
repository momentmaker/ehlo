import type { ErrorAction, OverlayState } from '../send/compose-handle';

const KEPT_FROM_THE_DRAFT = ['keydown', 'keypress', 'beforeinput', 'paste', 'drop'] as const;

export interface Overlay {
  show(state: OverlayState): void;
  hide(): void;
}

function button(doc: Document, label: string, className = 'ehlo-button'): HTMLButtonElement {
  const element = doc.createElement('button');
  element.type = 'button';
  element.className = className;
  element.textContent = label;
  return element;
}

export function createOverlay(host: HTMLElement): Overlay {
  const doc = host.ownerDocument;
  const element = doc.createElement('div');
  element.className = 'ehlo-overlay';
  element.setAttribute('role', 'status');
  element.tabIndex = -1;

  const tag = doc.createElement('div');
  tag.className = 'ehlo-tag';
  tag.textContent = 'ehlo';
  const line = doc.createElement('div');
  line.className = 'ehlo-overlay-line';
  const dot = doc.createElement('span');
  dot.className = 'ehlo-dot';
  const text = doc.createElement('span');
  text.className = 'ehlo-overlay-text';
  line.append(dot, text);
  const track = doc.createElement('div');
  track.className = 'ehlo-overlay-track';
  const fill = doc.createElement('div');
  fill.className = 'ehlo-overlay-fill';
  track.append(fill);
  const cancel = button(doc, 'Cancel', 'ehlo-button ehlo-button-primary');
  element.append(tag, line, track, cancel);

  let onCancel: (() => void) | null = null;
  cancel.addEventListener('click', () => onCancel?.());

  function keepFromDraft(event: Event): void {
    if (event.type === 'keydown' && (event as KeyboardEvent).key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      onCancel?.();
      return;
    }
    if (event.target instanceof Node && element.contains(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function drain(countdown: OverlayState['countdown']): void {
    track.hidden = countdown === undefined || countdown.total <= 0;
    if (countdown === undefined || countdown.total <= 0) return;
    const share = (seconds: number): string =>
      `${(Math.min(countdown.total, Math.max(0, seconds)) / countdown.total) * 100}%`;
    // Start from where this second begins, then let the stylesheet glide to where it ends.
    fill.style.transition = 'none';
    fill.style.width = share(countdown.remaining);
    void fill.offsetWidth;
    fill.style.transition = '';
    fill.style.width = share(countdown.remaining - 1);
  }

  return {
    show(state) {
      text.textContent = state.text;
      dot.hidden = state.color === undefined;
      dot.style.backgroundColor = state.color ?? '';
      fill.style.backgroundColor = state.color ?? '';
      drain(state.countdown);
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

  const dot = doc.createElement('span');
  dot.className = 'ehlo-status-dot';
  const text = doc.createElement('span');
  text.className = 'ehlo-notice-text';
  text.textContent = message;

  const buttons = actions.map((action) => {
    const actionButton = button(doc, action.label);
    actionButton.addEventListener('click', () => action.run());
    return actionButton;
  });
  element.replaceChildren(dot, text, ...buttons);
}
