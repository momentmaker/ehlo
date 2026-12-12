import { buildTestMessage } from '../message/test-message';
import { createResendProvider } from '../providers/resend';
import { describeFailure } from '../send/failure-text';
import { chromeLocalArea } from '../settings/chrome-area';
import { createIdentity, markDefault, validateIdentity } from '../settings/schema';
import { createStore } from '../settings/store';
import type { Identity } from '../types';

const store = createStore(chromeLocalArea);
const provider = createResendProvider((input, init) => fetch(input, init));

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`options.html is missing #${id}`);
  return found as T;
}

function trimmedValue(id: string): string {
  return element<HTMLInputElement>(id).value.trim();
}

function button(label: string, onClick: () => Promise<void>): HTMLButtonElement {
  const created = document.createElement('button');
  created.type = 'button';
  created.textContent = label;
  created.addEventListener('click', () => void onClick());
  return created;
}

async function renderKeyStatus(): Promise<void> {
  const hasKey = (await store.getApiKey()) !== null;
  element('key-status').textContent = hasKey ? 'A key is saved.' : 'No key saved yet.';
}

async function sendTest(identity: Identity, status: HTMLElement): Promise<void> {
  const apiKey = await store.getApiKey();
  if (apiKey === null) {
    status.textContent = 'Save a Resend API key first.';
    return;
  }
  status.textContent = 'Sending…';
  const result = await provider.send(buildTestMessage(identity), apiKey, crypto.randomUUID());
  status.textContent = result.ok
    ? `Sent. Check ${identity.gmailAccount}.`
    : describeFailure(result, identity);
}

async function renderIdentities(): Promise<void> {
  const identities = await store.getIdentities();
  const items = identities.map((identity) => {
    const item = document.createElement('li');
    const summary = document.createElement('span');
    const marker = identity.isDefault ? ' (default)' : '';
    summary.textContent = `${identity.displayName} <${identity.address}> for ${identity.gmailAccount}${marker}`;
    const status = document.createElement('span');
    status.className = 'status';

    item.append(
      summary,
      button(identity.isDefault ? 'Unset default' : 'Make default', async () => {
        const current = await store.getIdentities();
        await store.saveIdentities(markDefault(current, identity.id, !identity.isDefault));
        await renderIdentities();
      }),
      button('Send test message', () => sendTest(identity, status)),
      button('Remove', async () => {
        const current = await store.getIdentities();
        await store.saveIdentities(current.filter((entry) => entry.id !== identity.id));
        await renderIdentities();
      }),
      status,
    );
    return item;
  });
  element('identity-list').replaceChildren(...items);
}

async function renderSettings(): Promise<void> {
  const settings = await store.getSettings();
  element<HTMLInputElement>('settings-undo').value = String(settings.undoSeconds);
  element<HTMLInputElement>('settings-blind-copy').checked = settings.blindCopy;
}

async function saveKey(): Promise<void> {
  const value = trimmedValue('key-input');
  if (value === '') return;
  await store.saveApiKey(value);
  element<HTMLInputElement>('key-input').value = '';
  await renderKeyStatus();
}

async function removeKey(): Promise<void> {
  await store.saveApiKey(null);
  await renderKeyStatus();
}

async function addIdentity(): Promise<void> {
  const replyTo = trimmedValue('identity-reply-to');
  const input = {
    gmailAccount: trimmedValue('identity-gmail').toLowerCase(),
    address: trimmedValue('identity-address'),
    displayName: trimmedValue('identity-name'),
    replyTo: replyTo === '' ? null : replyTo,
  };
  const existing = await store.getIdentities();
  const problem = validateIdentity(input, existing);
  element('identity-error').textContent = problem ?? '';
  if (problem !== null) return;

  await store.saveIdentities([...existing, createIdentity(input, crypto.randomUUID())]);
  element<HTMLFormElement>('identity-form').reset();
  await renderIdentities();
}

async function saveSettings(): Promise<void> {
  await store.saveSettings({
    undoSeconds: Number(element<HTMLInputElement>('settings-undo').value),
    blindCopy: element<HTMLInputElement>('settings-blind-copy').checked,
  });
  await renderSettings();
  element('settings-status').textContent = 'Saved.';
}

function onSubmit(formId: string, handler: () => Promise<void>): void {
  element<HTMLFormElement>(formId).addEventListener('submit', (event) => {
    event.preventDefault();
    void handler();
  });
}

onSubmit('key-form', saveKey);
onSubmit('identity-form', addIdentity);
onSubmit('settings-form', saveSettings);
element('key-remove').addEventListener('click', () => void removeKey());

void Promise.all([renderKeyStatus(), renderIdentities(), renderSettings()]);
