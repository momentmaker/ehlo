import { buildTestMessage } from '../message/test-message';
import { PROVIDERS, providerLabel } from '../providers/registry';
import { describeFailure } from '../send/failure-text';
import { aliasesAwaitingSetup, entryLabel } from '../send/from-entries';
import { chromeLocalArea } from '../settings/chrome-area';
import {
  createConnection,
  createIdentity,
  markDefault,
  maskKey,
  pickColor,
  sameAddress,
  validateConnection,
  validateIdentity,
} from '../settings/schema';
import { parseSetupFragment } from '../settings/setup-link';
import type { SetupRequest } from '../settings/setup-link';
import { createStore } from '../settings/store';
import type { Identity } from '../types';

const store = createStore(chromeLocalArea);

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

function text(tag: string, content: string, className = ''): HTMLElement {
  const created = document.createElement(tag);
  created.textContent = content;
  created.className = className;
  return created;
}

async function sendTest(identity: Identity, status: HTMLElement): Promise<void> {
  const connections = await store.getConnections();
  const connection = connections.find((candidate) => candidate.id === identity.connectionId);
  if (!connection || connection.apiKey === '') {
    status.textContent = 'This address has no API key. Add a connection and choose it.';
    return;
  }
  status.textContent = 'Sending…';
  const provider = PROVIDERS[connection.provider].create((input, init) => fetch(input, init));
  const result = await provider.send(
    buildTestMessage(identity),
    connection.apiKey,
    crypto.randomUUID(),
  );
  status.textContent = result.ok
    ? `Sent. Check ${identity.gmailAccount}.`
    : describeFailure(result, identity);
}

async function renderConnections(): Promise<void> {
  const [connections, identities] = await Promise.all([
    store.getConnections(),
    store.getIdentities(),
  ]);

  const items = connections.map((connection) => {
    const item = document.createElement('li');
    const inUse = identities.some((identity) => identity.connectionId === connection.id);
    item.append(
      text(
        'span',
        `${connection.label} · ${providerLabel(connection.provider)} · key ${maskKey(connection.apiKey)}`,
      ),
      button('Remove', async () => {
        if (inUse) {
          element('connection-error').textContent =
            'An address still sends through this connection. Remove or change that address first.';
          return;
        }
        const current = await store.getConnections();
        await store.saveConnections(current.filter((entry) => entry.id !== connection.id));
        element('connection-error').textContent = '';
        await renderConnections();
      }),
    );
    return item;
  });
  element('connection-list').replaceChildren(...items);

  const choices = connections.map((connection) => {
    const option = document.createElement('option');
    option.value = connection.id;
    option.textContent = `${connection.label} (${maskKey(connection.apiKey)})`;
    return option;
  });
  element('identity-connection').replaceChildren(...choices);
}

async function renderIdentities(): Promise<void> {
  const [identities, connections] = await Promise.all([
    store.getIdentities(),
    store.getConnections(),
  ]);
  const items = identities.map((identity) => {
    const item = document.createElement('li');
    const dot = text('span', '', 'dot');
    dot.style.background = identity.color;
    const marker = identity.isDefault ? ' (default)' : '';
    const connection = connections.find((candidate) => candidate.id === identity.connectionId);
    const through = connection ? ` · through ${connection.label}` : ' · no connection';
    const summary = text(
      'span',
      `${identity.displayName} <${identity.address}> for ${identity.gmailAccount}${marker}${through}`,
    );
    const status = text('span', '', 'status');

    item.append(
      dot,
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
        await renderConnections();
        await renderFoundInGmail();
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

function fillAddressForm(request: SetupRequest): void {
  element<HTMLInputElement>('identity-gmail').value = request.gmailAccount;
  element<HTMLInputElement>('identity-address').value = request.address;
  element<HTMLInputElement>('identity-name').value = request.name;
  element('identity-error').textContent = '';
  element<HTMLSelectElement>('identity-connection').focus();
}

async function renderFoundInGmail(): Promise<void> {
  const [aliasesByAccount, identities] = await Promise.all([
    store.getGmailAliases(),
    store.getIdentities(),
  ]);
  const items = Object.entries(aliasesByAccount).flatMap(([gmailAccount, gmailAliases]) =>
    aliasesAwaitingSetup({
      gmailAccount,
      addresses: identities
        .filter((identity) => sameAddress(identity.gmailAccount, gmailAccount))
        .map((identity) => identity.address),
      gmailAliases,
      now: Date.now(),
    }).map((alias) => {
      const item = document.createElement('li');
      item.append(
        text(
          'span',
          `${entryLabel(alias)} · found in Gmail for ${gmailAccount} · Gmail may stop sending it in January 2027`,
        ),
        button('Set up', async () => fillAddressForm({ gmailAccount, ...alias })),
      );
      return item;
    }),
  );
  element('found-in-gmail').replaceChildren(...items);
}

async function addConnection(): Promise<void> {
  const input = { label: trimmedValue('connection-label'), apiKey: trimmedValue('connection-key') };
  const problem = validateConnection(input);
  element('connection-error').textContent = problem ?? '';
  if (problem !== null) return;

  const existing = await store.getConnections();
  await store.saveConnections([...existing, createConnection(input, crypto.randomUUID())]);
  element<HTMLFormElement>('connection-form').reset();
  await renderConnections();
  await renderIdentities();
}

async function addIdentity(): Promise<void> {
  const replyTo = trimmedValue('identity-reply-to');
  const input = {
    gmailAccount: trimmedValue('identity-gmail').toLowerCase(),
    address: trimmedValue('identity-address'),
    displayName: trimmedValue('identity-name'),
    replyTo: replyTo === '' ? null : replyTo,
  };
  const connectionId = element<HTMLSelectElement>('identity-connection').value;
  const existing = await store.getIdentities();
  const problem =
    validateIdentity(input, existing) ??
    (connectionId === '' ? 'Add a connection first, then choose it under "Send through".' : null);
  element('identity-error').textContent = problem ?? '';
  if (problem !== null) return;

  const colorsInAccount = existing
    .filter((identity) => sameAddress(identity.gmailAccount, input.gmailAccount))
    .map((identity) => identity.color);
  const created = createIdentity(input, crypto.randomUUID(), {
    connectionId,
    color: pickColor(colorsInAccount),
  });
  await store.saveIdentities([...existing, created]);
  element<HTMLFormElement>('identity-form').reset();
  await renderIdentities();
  await renderConnections();
  await renderFoundInGmail();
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

onSubmit('connection-form', addConnection);
onSubmit('identity-form', addIdentity);
onSubmit('settings-form', saveSettings);

void Promise.all([
  renderConnections(),
  renderIdentities(),
  renderSettings(),
  renderFoundInGmail(),
]).then(() => {
  const request = parseSetupFragment(location.hash);
  if (request) fillAddressForm(request);
});
