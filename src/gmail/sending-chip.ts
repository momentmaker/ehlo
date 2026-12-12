import type { SendingAsCue } from '../send/compose-handle';

const GMAIL_SEND_BUTTON = '.IZ .Up div > div[role=button]:not(.Uo):not([aria-haspopup=true])';
const HOST_CLASS = 'ehlo-chip-host';

export interface SendingChip {
  show(cue: SendingAsCue): void;
  hide(): void;
}

export function createSendingChip(host: HTMLElement): SendingChip {
  const doc = host.ownerDocument;
  const view = doc.defaultView;

  const element = doc.createElement('div');
  element.className = 'ehlo-chip';
  element.setAttribute('role', 'note');
  const dot = doc.createElement('span');
  dot.className = 'ehlo-dot';
  const label = doc.createElement('span');
  label.className = 'ehlo-chip-text';
  element.append(dot, label);

  const resizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reposition);

  function place(): boolean {
    const send = host.querySelector(GMAIL_SEND_BUTTON);
    if (!send) return false;
    const sendBox = send.getBoundingClientRect();
    const hostBox = host.getBoundingClientRect();
    element.style.top = `${sendBox.top - hostBox.top + sendBox.height / 2}px`;
    return true;
  }

  function hide(): void {
    if (!element.isConnected) return;
    element.remove();
    host.classList.remove(HOST_CLASS);
    view?.removeEventListener('resize', reposition);
    resizes?.disconnect();
  }

  function reposition(): void {
    if (element.isConnected && !place()) hide();
  }

  return {
    show(cue) {
      label.textContent = `as ${cue.address}`;
      element.title = `Sending as ${cue.name} <${cue.address}> through ${cue.via}`;
      dot.style.backgroundColor = cue.color;
      element.style.setProperty('--ehlo-color', cue.color);
      if (!place()) {
        hide();
        return;
      }
      if (element.isConnected) return;
      if (getComputedStyle(host).position === 'static') host.classList.add(HOST_CLASS);
      host.append(element);
      view?.addEventListener('resize', reposition);
      resizes?.observe(host);
    },
    hide,
  };
}
