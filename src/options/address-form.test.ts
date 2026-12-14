// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { Connection } from '../types';
import { addressForm } from './address-form';
import type { FormModel } from './address-form';
import { NEW_KEY } from './address-form-model';
import type { AddressFormValues } from './address-form-model';

const KEY: Connection = {
  id: 'c1',
  provider: 'resend',
  label: 'one.example',
  apiKey: 're_secret_1234',
};
const VALUES: AddressFormValues = {
  gmailAccount: 'me@gmail.com',
  address: '',
  displayName: '',
  replyTo: '',
  color: '#d93025',
  isDefault: false,
  connectionId: 'c1',
  newKey: '',
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function model(overrides: Partial<FormModel> = {}): FormModel {
  return {
    title: 'Add an address',
    submitLabel: 'Add address',
    values: VALUES,
    accounts: ['me@gmail.com'],
    connections: [KEY],
    canCancel: true,
    ...overrides,
  };
}

function field(form: HTMLElement, label: string): HTMLElement {
  const found = [...form.querySelectorAll<HTMLElement>('label.field')].find(
    (candidate) => candidate.querySelector('.label')?.textContent === label,
  );
  if (!found) throw new Error(`no "${label}" field`);
  return found;
}

function type(form: HTMLElement, label: string, value: string): void {
  const input = field(form, label).querySelector('input') as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function submit(form: HTMLFormElement): void {
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

describe('addressForm', () => {
  it('starts from the values it is given', () => {
    const form = addressForm(model(), { onSubmit: async () => null, onCancel: () => undefined });
    expect(form.textContent).toContain('Add an address');
    expect((field(form, 'Gmail account').querySelector('input') as HTMLInputElement).value).toBe(
      'me@gmail.com',
    );
    expect((form.querySelector('input[type="radio"]:checked') as HTMLInputElement).value).toBe(
      '#d93025',
    );
  });

  it('offers each connection with its key masked, and a new key', () => {
    const form = addressForm(model(), { onSubmit: async () => null, onCancel: () => undefined });
    const options = [...field(form, 'Send through').querySelectorAll('option')].map(
      (o) => o.textContent,
    );
    expect(options).toEqual(['one.example (…1234)', 'A new Resend key']);
    expect(form.textContent).not.toContain('re_secret');
  });

  it('shows the key field only when a new key is chosen', () => {
    const form = addressForm(model(), { onSubmit: async () => null, onCancel: () => undefined });
    const select = field(form, 'Send through').querySelector('select') as HTMLSelectElement;
    expect(field(form, 'Resend API key').hidden).toBe(true);
    select.value = NEW_KEY;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    expect(field(form, 'Resend API key').hidden).toBe(false);
  });

  it('asks only for a key when there is no connection yet', () => {
    const form = addressForm(
      model({ connections: [], values: { ...VALUES, connectionId: NEW_KEY } }),
      {
        onSubmit: async () => null,
        onCancel: () => undefined,
      },
    );
    expect(field(form, 'Send through').hidden).toBe(true);
    expect(field(form, 'Resend API key').hidden).toBe(false);
  });

  it('previews what recipients will see as it is typed', () => {
    const form = addressForm(model(), { onSubmit: async () => null, onCancel: () => undefined });
    const preview = form.querySelector('.preview') as HTMLElement;
    expect(preview.textContent).toBe('Recipients will see: Your Name <you@yourdomain.com>');
    type(form, 'Name recipients see', 'Me Two');
    type(form, 'Send as', 'me@two.example');
    expect(preview.textContent).toBe('Recipients will see: Me Two <me@two.example>');
  });

  it('hands over everything that was entered', async () => {
    const onSubmit = vi.fn(async () => null);
    const form = addressForm(model(), { onSubmit, onCancel: () => undefined });
    type(form, 'Send as', 'me@two.example');
    type(form, 'Name recipients see', 'Me Two');
    type(form, 'Reply-to (optional)', 'r@two.example');
    (form.querySelector('input[type="radio"][value="#188038"]') as HTMLInputElement).click();
    (form.querySelector('input[type="checkbox"]') as HTMLInputElement).click();
    submit(form);
    await settle();
    expect(onSubmit).toHaveBeenCalledWith({
      gmailAccount: 'me@gmail.com',
      address: 'me@two.example',
      displayName: 'Me Two',
      replyTo: 'r@two.example',
      color: '#188038',
      isDefault: true,
      connectionId: 'c1',
      newKey: '',
    });
  });

  it('shows the problem it is told about, and clears it on success', async () => {
    const onSubmit = vi
      .fn<(values: AddressFormValues) => Promise<string | null>>()
      .mockResolvedValueOnce('Enter a display name.')
      .mockResolvedValueOnce(null);
    const form = addressForm(model(), { onSubmit, onCancel: () => undefined });
    const error = form.querySelector('[role="alert"]') as HTMLElement;
    submit(form);
    await settle();
    expect(error.textContent).toBe('Enter a display name.');
    submit(form);
    await settle();
    expect(error.textContent).toBe('');
  });

  it('can be canceled only when that makes sense', () => {
    const onCancel = vi.fn();
    const form = addressForm(model(), { onSubmit: async () => null, onCancel });
    const cancel = [...form.querySelectorAll('button')].find((b) => b.textContent === 'Cancel');
    cancel?.click();
    expect(onCancel).toHaveBeenCalledTimes(1);

    const firstRun = addressForm(model({ canCancel: false }), {
      onSubmit: async () => null,
      onCancel,
    });
    expect([...firstRun.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Add address',
    ]);
  });
});
