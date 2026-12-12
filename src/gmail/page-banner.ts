export type BannerKind = 'problem' | 'info';

export interface PageBanner {
  show(key: string, message: string, kind?: BannerKind): void;
  hide(key: string): void;
}

interface Row {
  element: HTMLElement;
  text: HTMLElement;
}

export function createPageBanner(doc: Document): PageBanner {
  const container = doc.createElement('div');
  container.className = 'ehlo-banners';
  const rows = new Map<string, Row>();
  const dismissed = new Map<string, string>();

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
    const dismiss = doc.createElement('button');
    dismiss.type = 'button';
    dismiss.className = 'ehlo-button';
    dismiss.textContent = 'Dismiss';
    dismiss.addEventListener('click', () => {
      dismissed.set(key, text.textContent ?? '');
      remove(key);
    });

    element.append(text, dismiss);
    container.append(element);
    if (!container.isConnected) doc.body.append(container);

    const row = { element, text };
    rows.set(key, row);
    return row;
  }

  return {
    show(key, message, kind = 'problem') {
      if (dismissed.get(key) === message) return;
      const row = rows.get(key) ?? addRow(key);
      row.text.textContent = message;
      row.element.classList.toggle('ehlo-banner-info', kind === 'info');
    },
    hide(key) {
      dismissed.delete(key);
      remove(key);
    },
  };
}
