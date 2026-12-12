import type { FromOption } from '../send/compose-handle';

export interface FromControl {
  element: HTMLElement;
  update(options: FromOption[], selected: string, onChange: (address: string) => void): void;
}

export function createFromControl(doc: Document, gmailAccount: string): FromControl {
  const element = doc.createElement('div');
  element.className = 'ehlo-from';

  const select = doc.createElement('select');
  select.className = 'ehlo-from-select';
  select.setAttribute('aria-label', 'Send from');

  const hint = doc.createElement('span');
  hint.className = 'ehlo-from-hint';
  element.append(select, hint);

  let notify: (address: string) => void = () => undefined;

  function showHint(): void {
    hint.textContent = select.value === gmailAccount ? '' : 'sent by ehlo through Resend';
  }

  select.addEventListener('change', () => {
    showHint();
    notify(select.value);
  });

  return {
    element,
    update(options, selected, onChange) {
      notify = onChange;
      select.replaceChildren(
        ...options.map((option) => {
          const item = doc.createElement('option');
          item.value = option.address;
          item.textContent = option.label;
          return item;
        }),
      );
      select.value = selected;
      showHint();
    },
  };
}
