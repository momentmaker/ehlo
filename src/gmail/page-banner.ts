export interface PageBanner {
  show(message: string): void;
  hide(): void;
}

export function createPageBanner(doc: Document): PageBanner {
  const element = doc.createElement('div');
  element.className = 'ehlo-banner';
  element.setAttribute('role', 'alert');

  const text = doc.createElement('span');
  const dismiss = doc.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'ehlo-button';
  dismiss.textContent = 'Dismiss';
  element.append(text, dismiss);

  const dismissed = new Set<string>();
  dismiss.addEventListener('click', () => {
    dismissed.add(text.textContent ?? '');
    element.remove();
  });

  return {
    show(message) {
      if (dismissed.has(message)) return;
      text.textContent = message;
      if (!element.isConnected) doc.body.append(element);
    },
    hide() {
      element.remove();
    },
  };
}
