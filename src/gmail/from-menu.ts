import type { FromHandlers } from '../send/compose-handle';
import { entryLabel } from '../send/from-entries';
import type { FromEntry } from '../send/from-entries';

const GMAIL_DOT = '#9aa0a6';
const NO_HANDLERS: FromHandlers = { onChange: () => undefined, onSetup: () => undefined };

let menusCreated = 0;

export interface FromMenu {
  element: HTMLElement;
  update(entries: FromEntry[], selected: string, handlers: FromHandlers): void;
  close(): void;
}

function pillClass(entry: FromEntry): string {
  if (entry.route === 'ehlo') return 'ehlo-pill ehlo-pill-ehlo';
  return entry.offersSetup ? 'ehlo-pill ehlo-pill-ending' : 'ehlo-pill ehlo-pill-gmail';
}

export function createFromMenu(doc: Document): FromMenu {
  menusCreated += 1;
  const menuId = menusCreated;

  const element = doc.createElement('div');
  element.className = 'ehlo-from';

  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'ehlo-from-button';
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');

  const dot = doc.createElement('span');
  dot.className = 'ehlo-dot';
  const label = doc.createElement('span');
  label.className = 'ehlo-from-text';
  const caret = doc.createElement('span');
  caret.className = 'ehlo-from-caret';
  caret.setAttribute('aria-hidden', 'true');
  caret.textContent = '▾';
  button.append(dot, label, caret);
  element.append(button);

  const list = doc.createElement('div');
  list.className = 'ehlo-from-list';
  list.id = `ehlo-from-${menuId}`;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Send from');
  list.tabIndex = -1;
  button.setAttribute('aria-controls', list.id);

  let entries: FromEntry[] = [];
  let selected = '';
  let handlers = NO_HANDLERS;
  let active = 0;

  function isOpen(): boolean {
    return list.isConnected;
  }

  function markActive(): void {
    [...list.children].forEach((item, index) => {
      item.classList.toggle('ehlo-from-active', index === active);
    });
    const current = list.children[active];
    if (current) list.setAttribute('aria-activedescendant', current.id);
  }

  function close(): void {
    if (!isOpen()) return;
    list.remove();
    button.setAttribute('aria-expanded', 'false');
    doc.removeEventListener('mousedown', closeOnOutsidePress, true);
    doc.defaultView?.removeEventListener('resize', close);
  }

  function closeOnOutsidePress(event: Event): void {
    const target = event.target;
    if (target instanceof Node && (list.contains(target) || button.contains(target))) return;
    close();
  }

  function open(): void {
    if (isOpen() || entries.length === 0) return;
    active = Math.max(
      0,
      entries.findIndex((entry) => entry.address === selected),
    );
    const anchor = button.getBoundingClientRect();
    list.style.left = `${anchor.left}px`;
    list.style.top = `${anchor.bottom + 4}px`;
    list.style.minWidth = `${anchor.width}px`;
    doc.body.append(list);
    markActive();
    button.setAttribute('aria-expanded', 'true');
    doc.addEventListener('mousedown', closeOnOutsidePress, true);
    doc.defaultView?.addEventListener('resize', close);
    list.focus();
  }

  function choose(index: number): void {
    const entry = entries[index];
    close();
    button.focus();
    if (entry && entry.address !== selected) handlers.onChange(entry.address);
  }

  function optionFor(entry: FromEntry, index: number): HTMLElement {
    const item = doc.createElement('div');
    item.className = 'ehlo-from-option';
    item.id = `ehlo-from-${menuId}-${index}`;
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', String(entry.address === selected));

    const itemDot = doc.createElement('span');
    itemDot.className = 'ehlo-dot';
    itemDot.style.backgroundColor = entry.color ?? GMAIL_DOT;

    const who = doc.createElement('span');
    who.className = 'ehlo-from-who';
    const name = doc.createElement('b');
    name.textContent = entry.name;
    const address = doc.createElement('span');
    address.className = 'ehlo-from-address';
    address.textContent = entry.name === '' ? entry.address : ` <${entry.address}>`;
    who.append(name, address);

    const pill = doc.createElement('span');
    pill.className = pillClass(entry);
    pill.textContent = entry.marker;

    item.append(itemDot, who, pill);
    item.addEventListener('click', () => choose(index));

    if (entry.offersSetup) {
      const setUp = doc.createElement('button');
      setUp.type = 'button';
      setUp.className = 'ehlo-setup';
      setUp.textContent = 'Set up';
      setUp.addEventListener('click', (event) => {
        event.stopPropagation();
        close();
        handlers.onSetup(entry.address);
      });
      item.append(setUp);
    }
    return item;
  }

  function render(): void {
    const current = entries.find((entry) => entry.address === selected);
    dot.style.backgroundColor = current?.color ?? GMAIL_DOT;
    label.textContent = current ? entryLabel(current) : selected;
    button.setAttribute('aria-label', `Send from: ${label.textContent}`);
    list.replaceChildren(...entries.map(optionFor));
    if (isOpen()) markActive();
  }

  button.addEventListener('click', () => {
    if (isOpen()) close();
    else open();
  });

  button.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    open();
  });

  list.addEventListener('keydown', (event) => {
    event.stopPropagation();
    const setUp = list.children[active]?.querySelector<HTMLElement>('.ehlo-setup') ?? null;
    if (event.target === setUp && event.key !== 'Escape' && event.key !== 'Tab') return;
    if (event.key === 'Tab' && setUp !== null && event.target !== setUp) {
      event.preventDefault();
      setUp.focus();
      return;
    }
    const last = entries.length - 1;
    if (event.key === 'ArrowDown') active = active === last ? 0 : active + 1;
    else if (event.key === 'ArrowUp') active = active === 0 ? last : active - 1;
    else if (event.key === 'Home') active = 0;
    else if (event.key === 'End') active = last;
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(active);
      return;
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      close();
      button.focus();
      return;
    } else return;
    event.preventDefault();
    markActive();
  });

  return {
    element,
    update(nextEntries, nextSelected, nextHandlers) {
      entries = nextEntries;
      selected = nextSelected;
      handlers = nextHandlers;
      render();
    },
    close,
  };
}
