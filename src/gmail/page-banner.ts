export type BannerKind = 'problem' | 'info';

export interface BannerAction {
  label: string;
  run(): void;
}

export interface BannerOptions {
  kind?: BannerKind;
  actions?: BannerAction[];
  onDismiss?: () => void;
}

export interface PageBanner {
  show(key: string, message: string, options?: BannerOptions): void;
  hide(key: string): void;
}

interface Row {
  element: HTMLElement;
  text: HTMLElement;
  actions: HTMLElement;
  options: BannerOptions;
}

export function createPageBanner(doc: Document): PageBanner {
  const container = doc.createElement('div');
  container.className = 'ehlo-banners';
  const rows = new Map<string, Row>();
  const dismissed = new Map<string, string>();

  function button(label: string): HTMLButtonElement {
    const created = doc.createElement('button');
    created.type = 'button';
    created.className = 'ehlo-button';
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
    element.setAttribute('role', 'alert');

    const text = doc.createElement('span');
    const actions = doc.createElement('span');
    actions.className = 'ehlo-banner-actions';
    const dismiss = button('Dismiss');
    const row: Row = { element, text, actions, options: {} };

    dismiss.addEventListener('click', () => {
      dismissed.set(key, text.textContent ?? '');
      const onDismiss = row.options.onDismiss;
      remove(key);
      onDismiss?.();
    });

    element.append(text, actions, dismiss);
    container.append(element);
    if (!container.isConnected) doc.body.append(container);
    rows.set(key, row);
    return row;
  }

  return {
    show(key, message, options = {}) {
      if (dismissed.get(key) === message) return;
      const row = rows.get(key) ?? addRow(key);
      row.options = options;
      row.text.textContent = message;
      row.element.classList.toggle('ehlo-banner-info', options.kind === 'info');
      row.element.setAttribute('role', options.kind === 'info' ? 'status' : 'alert');
      row.actions.replaceChildren(
        ...(options.actions ?? []).map((action) => {
          const created = button(action.label);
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
