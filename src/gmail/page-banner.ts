export type BannerKind = 'problem' | 'heads-up' | 'done';

export interface BannerAction {
  label: string;
  run(): void;
}

export interface BannerOptions {
  kind?: BannerKind;
  actions?: BannerAction[];
  onDismiss?: () => void;
  // Parts of the message to set in bold, such as addresses.
  emphasis?: string[];
  // Replaces the status color of the dot, for a notice about one address.
  color?: string;
}

export interface PageBanner {
  show(key: string, message: string, options?: BannerOptions): void;
  hide(key: string): void;
}

interface Row {
  element: HTMLElement;
  dot: HTMLElement;
  text: HTMLElement;
  actions: HTMLElement;
  options: BannerOptions;
}

function emphasized(doc: Document, message: string, emphasis: string[]): Node[] {
  const wanted = emphasis.filter((part) => part !== '');
  const nodes: Node[] = [];
  let rest = message;
  while (rest !== '') {
    let at = -1;
    let hit = '';
    for (const part of wanted) {
      const found = rest.indexOf(part);
      if (found !== -1 && (at === -1 || found < at)) {
        at = found;
        hit = part;
      }
    }
    if (at === -1) {
      nodes.push(doc.createTextNode(rest));
      break;
    }
    if (at > 0) nodes.push(doc.createTextNode(rest.slice(0, at)));
    const bold = doc.createElement('b');
    bold.textContent = hit;
    nodes.push(bold);
    rest = rest.slice(at + hit.length);
  }
  return nodes;
}

export function createPageBanner(doc: Document): PageBanner {
  const container = doc.createElement('div');
  container.className = 'ehlo-banners';
  const rows = new Map<string, Row>();
  const dismissed = new Map<string, string>();

  function button(label: string, className: string): HTMLButtonElement {
    const created = doc.createElement('button');
    created.type = 'button';
    created.className = className;
    created.textContent = label;
    return created;
  }

  function remove(key: string): void {
    rows.get(key)?.element.remove();
    rows.delete(key);
    if (rows.size === 0) container.remove();
  }

  function addRow(key: string): Row {
    const element = doc.createElement('div');
    element.className = 'ehlo-banner';

    const main = doc.createElement('div');
    main.className = 'ehlo-banner-main';
    const tag = doc.createElement('div');
    tag.className = 'ehlo-tag';
    const dot = doc.createElement('span');
    dot.className = 'ehlo-status-dot';
    tag.append(dot, 'ehlo');
    const text = doc.createElement('div');
    text.className = 'ehlo-banner-text';
    const actions = doc.createElement('div');
    actions.className = 'ehlo-banner-actions';
    main.append(tag, text, actions);

    const close = button('×', 'ehlo-close');
    close.setAttribute('aria-label', 'Dismiss');
    const row: Row = { element, dot, text, actions, options: {} };

    close.addEventListener('click', () => {
      dismissed.set(key, text.textContent ?? '');
      const onDismiss = row.options.onDismiss;
      remove(key);
      onDismiss?.();
    });

    element.append(main, close);
    container.append(element);
    if (!container.isConnected) doc.body.append(container);
    rows.set(key, row);
    return row;
  }

  return {
    show(key, message, options = {}) {
      if (dismissed.get(key) === message) return;
      const row = rows.get(key) ?? addRow(key);
      const kind = options.kind ?? 'problem';
      const actions = options.actions ?? [];
      row.options = options;
      row.text.replaceChildren(...emphasized(doc, message, options.emphasis ?? []));
      row.element.dataset.kind = kind;
      row.element.setAttribute('role', kind === 'problem' ? 'alert' : 'status');
      row.dot.style.backgroundColor = options.color ?? '';
      row.actions.hidden = actions.length === 0;
      row.actions.replaceChildren(
        ...actions.map((action, index) => {
          const variant = index === 0 ? 'ehlo-button-primary' : 'ehlo-button-quiet';
          const created = button(action.label, `ehlo-button ${variant}`);
          created.addEventListener('click', () => action.run());
          return created;
        }),
      );
    },
    hide(key) {
      dismissed.delete(key);
      remove(key);
    },
  };
}
