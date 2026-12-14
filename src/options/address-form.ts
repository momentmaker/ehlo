import { ADDRESS_COLORS, maskKey, SIGNATURE_TOO_LONG } from '../settings/schema';
import { signatureFragment } from '../signature/clean-signature';
import type { Connection } from '../types';
import { button, el } from '../ui/dom';
import { NEW_KEY } from './address-form-model';
import type { AddressFormValues } from './address-form-model';
import { newDomainHint } from './getting-started';
import { signatureEditor } from './signature-editor';

export interface FormModel {
  title: string;
  submitLabel: string;
  values: AddressFormValues;
  // Gmail accounts ehlo has seen, offered as suggestions.
  accounts: string[];
  connections: Connection[];
  canCancel: boolean;
  // Signatures Gmail was seen to use, by Gmail account and then by address, both in lowercase.
  gmailSignatures: Record<string, Record<string, string>>;
  // For a new address: the color to offer for a Gmail account. Absent when editing.
  suggestColor?: (gmailAccount: string) => string;
}

export interface FormActions {
  // Resolves to a problem to show, or null when the address was saved.
  onSubmit(values: AddressFormValues): Promise<string | null>;
  onCancel(): void;
}

// In the order of ADDRESS_COLORS.
const COLOR_NAMES = ['Blue', 'Red', 'Green', 'Orange', 'Purple', 'Teal', 'Pink', 'Brown'];

let formsMade = 0;

function field(label: string, control: HTMLElement): HTMLElement {
  return el('label', { class: 'field' }, [el('span', { class: 'label', text: label }), control]);
}

function textInput(type: string, value: string, placeholder: string): HTMLInputElement {
  const input = el('input', { attrs: { type, placeholder } });
  input.value = value;
  return input;
}

export function addressForm(model: FormModel, actions: FormActions): HTMLFormElement {
  formsMade += 1;
  const { values } = model;
  const listId = `ehlo-accounts-${formsMade}`;

  const gmailAccount = textInput('email', values.gmailAccount, 'you@gmail.com');
  gmailAccount.setAttribute('list', listId);
  const address = textInput('email', values.address, 'you@yourdomain.com');
  const displayName = textInput('text', values.displayName, 'Your Name');
  const replyTo = textInput('email', values.replyTo, '');

  const connection = el('select');
  for (const known of model.connections) {
    connection.append(
      el('option', {
        text: `${known.label} (${maskKey(known.apiKey)})`,
        attrs: { value: known.id },
      }),
    );
  }
  connection.append(el('option', { text: 'A new Resend key', attrs: { value: NEW_KEY } }));
  connection.value = model.connections.some((known) => known.id === values.connectionId)
    ? values.connectionId
    : NEW_KEY;
  const newKey = textInput('password', values.newKey, 're_…');
  newKey.autocomplete = 'off';
  const connectionField = field('Send through', connection);
  connectionField.hidden = model.connections.length === 0;
  const newKeyField = field('Resend API key', newKey);
  const hint = newDomainHint();

  const colors = el('div', {
    class: 'swatches',
    attrs: { role: 'radiogroup', 'aria-label': 'Color' },
  });
  ADDRESS_COLORS.forEach((color, index) => {
    const radio = el('input', {
      attrs: {
        type: 'radio',
        name: `ehlo-color-${formsMade}`,
        value: color,
        'aria-label': COLOR_NAMES[index] ?? color,
      },
    });
    radio.checked = color === values.color;
    const swatch = el('label', { class: 'swatch' }, [radio, el('span')]);
    swatch.style.setProperty('--swatch', color);
    colors.append(swatch);
  });

  let colorChosenByHand = false;
  colors.addEventListener('change', () => {
    colorChosenByHand = true;
  });
  gmailAccount.addEventListener('input', () => {
    if (colorChosenByHand || !model.suggestColor) return;
    const suggested = model.suggestColor(gmailAccount.value);
    for (const radio of colors.querySelectorAll<HTMLInputElement>('input')) {
      radio.checked = radio.value === suggested;
    }
  });

  const isDefault = el('input', { attrs: { type: 'checkbox' } });
  isDefault.checked = values.isDefault;
  const preview = el('p', { class: 'preview muted small' });
  const signature = signatureEditor(values.signatureHtml);
  const previewSignature = el('div', { class: 'preview-signature' });
  let shownSignature: string | null = null;
  const error = el('p', { class: 'error', attrs: { role: 'alert' } });
  const submit = el('button', {
    class: 'btn primary',
    text: model.submitLabel,
    attrs: { type: 'submit' },
  });

  function read(): AddressFormValues {
    return {
      gmailAccount: gmailAccount.value,
      address: address.value,
      displayName: displayName.value,
      replyTo: replyTo.value,
      color: colors.querySelector<HTMLInputElement>('input:checked')?.value ?? '',
      isDefault: isDefault.checked,
      connectionId: connection.value,
      newKey: newKey.value,
      signatureHtml: signature.html(),
    };
  }

  function sync(): void {
    newKeyField.hidden = connection.value !== NEW_KEY;
    hint.hidden = newKeyField.hidden || model.connections.length === 0;
    const name = displayName.value.trim();
    const from = address.value.trim();
    preview.replaceChildren(
      'Recipients will see: ',
      el('b', { text: name === '' ? 'Your Name' : name }),
      ` <${from === '' ? 'you@yourdomain.com' : from}>`,
    );
    const gmailHas =
      model.gmailSignatures[gmailAccount.value.trim().toLowerCase()]?.[from.toLowerCase()];
    signature.offer(gmailHas ?? null);
    // Redrawn only when it changed, so that typing in another field does not reload its pictures.
    const shown = signature.html();
    if (shown === shownSignature) return;
    shownSignature = shown;
    previewSignature.replaceChildren(signatureFragment(shown, document));
    previewSignature.hidden = shown === '';
  }

  // The form does its own checking, so every problem is worded the same way in one place.
  const form = el('form', { class: 'box form', attrs: { novalidate: '' } }, [
    el('b', { text: model.title }),
    el('div', { class: 'grid' }, [
      field('Gmail account', gmailAccount),
      field('Send as', address),
      field('Name recipients see', displayName),
      field('Reply-to (optional)', replyTo),
      connectionField,
      newKeyField,
    ]),
    hint,
    el(
      'datalist',
      { attrs: { id: listId } },
      model.accounts.map((account) => el('option', { attrs: { value: account } })),
    ),
    signature.element,
    el('div', { class: 'row' }, [
      el('span', { class: 'label', text: 'Color' }),
      colors,
      el('span', { class: 'grow' }),
      el('label', { class: 'check' }, [isDefault, 'Default for this account']),
    ]),
    preview,
    previewSignature,
    error,
    el('div', { class: 'row' }, [
      submit,
      ...(model.canCancel ? [button('Cancel', actions.onCancel, 'quiet')] : []),
    ]),
  ]);

  form.addEventListener('input', sync);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (signature.tooLong()) {
      error.textContent = SIGNATURE_TOO_LONG;
      return;
    }
    submit.disabled = true;
    actions.onSubmit(read()).then(
      (problem) => {
        submit.disabled = false;
        error.textContent = problem ?? '';
      },
      (failure: unknown) => {
        submit.disabled = false;
        error.textContent = `ehlo could not save this address. ${String(failure)}`;
      },
    );
  });
  sync();
  return form;
}
