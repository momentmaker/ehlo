// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { Connection } from '../types';
import { connectionRow } from './connection-views';

const KEY: Connection = {
  id: 'c1',
  provider: 'resend',
  label: 'one.example',
  apiKey: 're_secret_1234',
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function click(root: HTMLElement, label: string): void {
  const found = [...root.querySelectorAll('button')].find((b) => b.textContent === label);
  if (!found) throw new Error(`no "${label}" button`);
  found.click();
}

describe('connectionRow', () => {
  it('shows the label, the provider, the masked key and how many addresses use it', () => {
    const none = { onReplaceKey: async () => null, onRemove: async () => null };
    expect(connectionRow(KEY, 1, none).textContent).toContain(
      'one.exampleResend · key …1234 · used by 1 address',
    );
    expect(connectionRow(KEY, 2, none).textContent).toContain('used by 2 addresses');
    expect(connectionRow(KEY, 0, none).textContent).not.toContain('re_secret');
  });

  it('takes a new key after Replace key is pressed', async () => {
    const onReplaceKey = vi.fn(async () => null);
    const row = connectionRow(KEY, 1, { onReplaceKey, onRemove: async () => null });
    const replace = row.querySelector('.replace') as HTMLElement;
    expect(replace.hidden).toBe(true);
    click(row, 'Replace key');
    expect(replace.hidden).toBe(false);
    (row.querySelector('input') as HTMLInputElement).value = 're_new';
    click(row, 'Save key');
    await settle();
    expect(onReplaceKey).toHaveBeenCalledWith('re_new');
  });

  it('shows why a key could not be replaced or removed', async () => {
    const row = connectionRow(KEY, 1, {
      onReplaceKey: async () => 'Enter the new key first.',
      onRemove: async () => 'An address still sends through this key.',
    });
    const error = row.querySelector('[role="alert"]') as HTMLElement;
    click(row, 'Replace key');
    click(row, 'Save key');
    await settle();
    expect(error.textContent).toBe('Enter the new key first.');
    click(row, 'Remove');
    await settle();
    expect(error.textContent).toBe('An address still sends through this key.');
  });

  it('names its buttons with the key they act on, and says whether the key field is open', () => {
    const row = connectionRow(KEY, 1, {
      onReplaceKey: async () => null,
      onRemove: async () => null,
    });
    const named = (label: string) =>
      [...row.querySelectorAll('button')].find((b) => b.textContent === label);
    const replace = named('Replace key');
    const remove = named('Remove');
    expect(replace?.getAttribute('aria-label')).toBe('Replace key one.example');
    expect(remove?.getAttribute('aria-label')).toBe('Remove key one.example');
    expect(replace?.getAttribute('aria-expanded')).toBe('false');
    replace?.click();
    expect(replace?.getAttribute('aria-expanded')).toBe('true');
  });
});
