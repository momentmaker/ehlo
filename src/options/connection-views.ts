import { providerLabel } from '../providers/registry';
import { maskKey } from '../settings/schema';
import type { Connection } from '../types';
import { button, el } from '../ui/dom';

export interface ConnectionActions {
  // Each resolves to a problem to show, or null when done.
  onReplaceKey(apiKey: string): Promise<string | null>;
  onRemove(): Promise<string | null>;
}

export function connectionRow(
  connection: Connection,
  usedBy: number,
  actions: ConnectionActions,
): HTMLElement {
  const error = el('p', { class: 'error', attrs: { role: 'alert' } });
  const show = (problem: string | null): void => {
    error.textContent = problem ?? '';
  };
  const failed = (failure: unknown): void => {
    error.textContent = `ehlo could not change this key. ${String(failure)}`;
  };

  const newKey = el('input', {
    attrs: {
      type: 'password',
      placeholder: 'New key',
      autocomplete: 'off',
      'aria-label': `New key for ${connection.label}`,
    },
  });
  const replace = el('div', { class: 'row replace' }, [
    newKey,
    button('Save key', () => void actions.onReplaceKey(newKey.value).then(show, failed), 'primary'),
  ]);
  replace.hidden = true;

  const replaceToggle = button('Replace key', () => {
    replace.hidden = !replace.hidden;
    replaceToggle.setAttribute('aria-expanded', String(!replace.hidden));
    if (!replace.hidden) newKey.focus();
  });
  replaceToggle.setAttribute('aria-label', `Replace key ${connection.label}`);
  replaceToggle.setAttribute('aria-expanded', 'false');
  const remove = button('Remove', () => void actions.onRemove().then(show, failed), 'quiet');
  remove.setAttribute('aria-label', `Remove key ${connection.label}`);

  const uses = usedBy === 1 ? 'used by 1 address' : `used by ${usedBy} addresses`;
  return el('div', { class: 'box connection' }, [
    el('div', { class: 'row' }, [
      el('b', { text: connection.label }),
      el('span', {
        class: 'muted',
        text: `${providerLabel(connection.provider)} · key ${maskKey(connection.apiKey)} · ${uses}`,
      }),
      el('span', { class: 'grow' }),
      replaceToggle,
      remove,
    ]),
    replace,
    error,
  ]);
}
