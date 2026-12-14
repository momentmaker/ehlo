// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  signatureHtml: '',
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  document.body.replaceChildren();
});

function model(overrides: Partial<FormModel> = {}): FormModel {
  return {
    title: 'Add an address',
    submitLabel: 'Add address',
    values: VALUES,
    accounts: ['me@gmail.com'],
    connections: [KEY],
    canCancel: true,
    gmailSignatures: {},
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

function editor(form: HTMLElement): HTMLElement {
  return form.querySelector('.signature-editor') as HTMLElement;
}

function writeSignature(form: HTMLElement, html: string): void {
  editor(form).innerHTML = html;
  editor(form).dispatchEvent(new Event('input', { bubbles: true }));
}

describe('addressForm', () => {
  it('starts with the stored signature and hands over what it becomes, cleaned', async () => {
    const onSubmit = vi.fn<(values: AddressFormValues) => Promise<string | null>>(async () => null);
    const form = addressForm(model({ values: { ...VALUES, signatureHtml: '<div>Old</div>' } }), {
      onSubmit,
      onCancel: () => undefined,
    });
    expect(editor(form).innerHTML).toBe('<div>Old</div>');
    writeSignature(form, '<div onclick="x">New</div>');
    submit(form);
    await settle();
    expect(onSubmit.mock.calls[0]?.[0].signatureHtml).toBe('<div>New</div>');
  });

  it('hands over no signature when the editor holds nothing to show', async () => {
    const onSubmit = vi.fn<(values: AddressFormValues) => Promise<string | null>>(async () => null);
    const form = addressForm(model({ values: { ...VALUES, signatureHtml: '<div>Old</div>' } }), {
      onSubmit,
      onCancel: () => undefined,
    });
    writeSignature(form, '<div><br></div>');
    submit(form);
    await settle();
    expect(onSubmit.mock.calls[0]?.[0].signatureHtml).toBe('');
  });

  it('refuses a signature too large to read, instead of saving none in its place', async () => {
    const onSubmit = vi.fn<(values: AddressFormValues) => Promise<string | null>>(async () => null);
    const form = addressForm(model({ values: { ...VALUES, signatureHtml: '<div>Old</div>' } }), {
      onSubmit,
      onCancel: () => undefined,
    });
    writeSignature(form, `<div>${'x'.repeat(200_001)}</div>`);
    submit(form);
    await settle();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(form.querySelector('[role="alert"]')?.textContent).toBe(
      'That signature is too long for ehlo to keep. Shorten it and save again.',
    );
  });

  it('shows the signature under the name, as recipients will see it', () => {
    const form = addressForm(model(), { onSubmit: async () => null, onCancel: () => undefined });
    const shown = form.querySelector('.preview-signature') as HTMLElement;
    expect(shown.hidden).toBe(true);
    writeSignature(form, '<div>Ada<script>1</script></div>');
    expect(shown.hidden).toBe(false);
    expect(shown.innerHTML).toBe('<div>Ada</div>');
    writeSignature(form, '');
    expect(shown.hidden).toBe(true);
  });

  it('leaves the shown signature alone while something else is typed', () => {
    const form = addressForm(model({ values: { ...VALUES, signatureHtml: '<div>Ada</div>' } }), {
      onSubmit: async () => null,
      onCancel: () => undefined,
    });
    const shown = form.querySelector('.preview-signature') as HTMLElement;
    const drawn = shown.firstChild;
    type(form, 'Name recipients see', 'Ada Lovelace');
    expect(shown.firstChild).toBe(drawn);
    writeSignature(form, '<div>Ada Lovelace</div>');
    expect(shown.innerHTML).toBe('<div>Ada Lovelace</div>');
  });

  it('offers the signature Gmail has for the account and address that are typed', () => {
    const form = addressForm(
      model({
        gmailSignatures: { 'me@gmail.com': { 'me@two.example': '<div>From Gmail</div>' } },
      }),
      { onSubmit: async () => null, onCancel: () => undefined },
    );
    const offer = [...form.querySelectorAll('button')].find(
      (candidate) => candidate.textContent === 'Use the signature Gmail has for this address',
    ) as HTMLButtonElement;
    expect(offer.hidden).toBe(true);
    type(form, 'Send as', 'Me@Two.example');
    expect(offer.hidden).toBe(false);
    offer.click();
    expect(editor(form).innerHTML).toBe('<div>From Gmail</div>');
    expect(offer.hidden).toBe(true);
    expect((form.querySelector('.preview-signature') as HTMLElement).innerHTML).toBe(
      '<div>From Gmail</div>',
    );
  });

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
      signatureHtml: '',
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
    expect([...firstRun.querySelectorAll('button')].map((b) => b.textContent)).not.toContain(
      'Cancel',
    );
  });

  it('suggests a color the typed account does not use yet, until one is chosen by hand', () => {
    const suggestColor = (account: string) => (account === 'me@gmail.com' ? '#188038' : '#e37400');
    const form = addressForm(
      model({ values: { ...VALUES, gmailAccount: '', color: '#1a73e8' }, suggestColor }),
      { onSubmit: async () => null, onCancel: () => undefined },
    );
    // A detached radio button changes without telling anyone, so the form has to be on the page.
    document.body.append(form);
    const chosen = () =>
      (form.querySelector('input[type="radio"]:checked') as HTMLInputElement).value;
    type(form, 'Gmail account', 'me@gmail.com');
    expect(chosen()).toBe('#188038');
    (form.querySelector('input[type="radio"][value="#9334e6"]') as HTMLInputElement).click();
    type(form, 'Gmail account', 'other@gmail.com');
    expect(chosen()).toBe('#9334e6');
  });

  it('leaves the color alone when it has nothing to suggest with', () => {
    const form = addressForm(model(), { onSubmit: async () => null, onCancel: () => undefined });
    type(form, 'Gmail account', 'other@gmail.com');
    expect((form.querySelector('input[type="radio"]:checked') as HTMLInputElement).value).toBe(
      '#d93025',
    );
  });

  it('offers help with a new domain when a new key is chosen for a later address', () => {
    const form = addressForm(model(), { onSubmit: async () => null, onCancel: () => undefined });
    const hint = form.querySelector('.new-domain-hint') as HTMLElement;
    const select = field(form, 'Send through').querySelector('select') as HTMLSelectElement;
    expect(hint.hidden).toBe(true);
    select.value = NEW_KEY;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    expect(hint.hidden).toBe(false);
    expect(hint.textContent).toContain('New domain?');
  });

  it('leaves that help out on the first address, where the steps above already say it', () => {
    const form = addressForm(
      model({ connections: [], values: { ...VALUES, connectionId: NEW_KEY } }),
      {
        onSubmit: async () => null,
        onCancel: () => undefined,
      },
    );
    expect((form.querySelector('.new-domain-hint') as HTMLElement).hidden).toBe(true);
  });
});
