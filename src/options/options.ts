import { buildTestMessage } from '../message/test-message';
import { PROVIDERS } from '../providers/registry';
import { chromeLocalArea } from '../settings/chrome-area';
import { parseSetupFragment } from '../settings/setup-link';
import { createStore } from '../settings/store';
import { groupByAccount } from '../status/groups';
import { addressHealth } from '../status/health';
import type { Identity } from '../types';
import { button, el } from '../ui/dom';
import { GUIDE_URL } from '../ui/links';
import { createActions } from './actions';
import { addressForm } from './address-form';
import { blankForm, formValuesFor, suggestedColor } from './address-form-model';
import type { AddressFormValues } from './address-form-model';
import { accountSection, addressCard, foundRow } from './address-views';
import { connectionRow } from './connection-views';
import { buildFilterFile, FILTER_FILE_NAME } from './filter-file';
import { markFocus, restoreFocus } from './focus';

type FormState =
  { open: false } | { open: true; editingId: string | null; prefill: Partial<AddressFormValues> };

const store = createStore(chromeLocalArea);
const actions = createActions({
  store,
  newId: () => crypto.randomUUID(),
  now: () => Date.now(),
  sendTestMessage: (identity, connection) =>
    PROVIDERS[connection.provider]
      .create((input, init) => fetch(input, init))
      .send(buildTestMessage(identity), connection.apiKey, crypto.randomUUID()),
});

let formState: FormState = { open: false };
const testing = new Set<string>();
const notes = new Map<string, string>();

function region<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`options.html is missing #${id}`);
  return found as T;
}

function download(name: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/xml' }));
  const link = el('a', { attrs: { href: url, download: name } });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function openForm(editingId: string | null, prefill: Partial<AddressFormValues>): void {
  formState = { open: true, editingId, prefill };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  void renderForm().then(() => {
    const form = region('address-form');
    form.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
    form.querySelector<HTMLElement>('input')?.focus({ preventScroll: true });
  });
}

// After the form closes, focus goes to the button that opens it again.
function focusAddButton(): void {
  region('address-form').querySelector<HTMLElement>('button')?.focus();
}

async function runTest(identity: Identity): Promise<void> {
  const { id } = identity;
  testing.add(id);
  notes.delete(id);
  await renderAddresses();
  try {
    const outcome = await actions.sendTest(id);
    notes.set(id, outcome.text);
    region('announcer').textContent = `${identity.address}: ${outcome.text}`;
  } finally {
    testing.delete(id);
    await renderAddresses();
  }
}

async function removeAddress(identity: Identity): Promise<void> {
  if (!confirm(`Remove ${identity.address} from ehlo? It will no longer be offered in From.`)) {
    return;
  }
  await actions.removeAddress(identity.id);
  notes.delete(identity.id);
  if (formState.open && formState.editingId === identity.id) formState = { open: false };
  await renderAll();
}

async function renderAddresses(): Promise<void> {
  const [identities, connections, aliases, settings, lastTests] = await Promise.all([
    store.getIdentities(),
    store.getConnections(),
    store.getGmailAliases(),
    store.getSettings(),
    store.getLastTests(),
  ]);
  const now = Date.now();

  const sections = groupByAccount({ identities, aliases, now }).map((group) => {
    const copies = group.identities.length === 0 ? 'none' : settings.blindCopy ? 'kept' : 'off';
    const cards = group.identities.map((identity) => {
      const lastTest = lastTests[identity.id];
      const health = addressHealth({
        connection: connections.find((connection) => connection.id === identity.connectionId),
        lastTest,
        now,
      });
      const failedBefore = lastTest !== undefined && !lastTest.ok ? lastTest.text : null;
      return addressCard(
        {
          identity,
          health,
          note: notes.get(identity.id) ?? failedBefore,
          testing: testing.has(identity.id),
        },
        {
          onTest: () => void runTest(identity),
          onEdit: () => openForm(identity.id, {}),
          onRemove: () => void removeAddress(identity),
        },
      );
    });
    const found = group.awaiting.map((alias) =>
      foundRow(alias, () =>
        openForm(null, {
          gmailAccount: group.gmailAccount,
          address: alias.address,
          displayName: alias.name,
        }),
      ),
    );
    return accountSection(
      { gmailAccount: group.gmailAccount, copies },
      () => download(FILTER_FILE_NAME, buildFilterFile(group.gmailAccount)),
      [...cards, ...found],
    );
  });
  const focused = markFocus(document);
  region('addresses').replaceChildren(...sections);
  restoreFocus(region('addresses'), focused);
}

async function renderForm(): Promise<void> {
  const [identities, connections, aliases] = await Promise.all([
    store.getIdentities(),
    store.getConnections(),
    store.getGmailAliases(),
  ]);
  const firstRun = identities.length === 0;
  const target = region('address-form');
  if (!formState.open && !firstRun) {
    target.replaceChildren(button('+ Add address', () => openForm(null, {})));
    return;
  }

  const editingId = formState.open ? formState.editingId : null;
  const prefill = formState.open ? formState.prefill : {};
  const editing = identities.find((identity) => identity.id === editingId);
  const title = editing
    ? `Edit ${editing.address}`
    : firstRun
      ? 'Add your first address'
      : 'Add an address';

  target.replaceChildren(
    addressForm(
      {
        title,
        submitLabel: editing ? 'Save changes' : 'Add address',
        values: editing ? formValuesFor(editing) : blankForm({ identities, connections }, prefill),
        accounts: [
          ...new Set([
            ...identities.map((identity) => identity.gmailAccount),
            ...Object.keys(aliases),
          ]),
        ],
        connections,
        canCancel: !firstRun,
        suggestColor: editing ? undefined : (account) => suggestedColor(identities, account),
      },
      {
        onSubmit: async (values) => {
          const problem = await actions.saveAddress(values, editing?.id ?? null);
          if (problem === null) {
            formState = { open: false };
            await renderAll();
            focusAddButton();
          }
          return problem;
        },
        onCancel: () => {
          formState = { open: false };
          void renderForm().then(focusAddButton);
        },
      },
    ),
  );
}

async function renderConnections(): Promise<void> {
  const [identities, connections] = await Promise.all([
    store.getIdentities(),
    store.getConnections(),
  ]);
  const rows = connections.map((connection) =>
    connectionRow(
      connection,
      identities.filter((identity) => identity.connectionId === connection.id).length,
      {
        onReplaceKey: async (apiKey) => {
          const problem = await actions.replaceKey(connection.id, apiKey);
          if (problem === null) await renderAll();
          return problem;
        },
        onRemove: async () => {
          const problem = await actions.removeConnection(connection.id);
          if (problem === null) await renderAll();
          return problem;
        },
      },
    ),
  );
  const empty = el('p', {
    class: 'muted small',
    text: 'No keys yet. A key is added together with your first address.',
  });
  region('connections').replaceChildren(...(rows.length > 0 ? rows : [empty]));
}

async function renderAll(): Promise<void> {
  await Promise.all([renderAddresses(), renderForm(), renderConnections()]);
}

async function renderSettings(): Promise<void> {
  const settings = await store.getSettings();
  region<HTMLInputElement>('settings-undo').value = String(settings.undoSeconds);
  region<HTMLInputElement>('settings-blind-copy').checked = settings.blindCopy;
}

region('settings-toggle').addEventListener('click', () => {
  const panel = region('settings');
  panel.hidden = !panel.hidden;
  region('settings-toggle').setAttribute('aria-expanded', String(!panel.hidden));
});

region('settings-form').addEventListener('submit', (event) => {
  event.preventDefault();
  void (async () => {
    await actions.saveSettings({
      undoSeconds: Number(region<HTMLInputElement>('settings-undo').value),
      blindCopy: region<HTMLInputElement>('settings-blind-copy').checked,
    });
    await Promise.all([renderSettings(), renderAddresses()]);
    region('settings-status').textContent = 'Saved.';
  })();
});

region<HTMLAnchorElement>('guide').href = GUIDE_URL;

const request = parseSetupFragment(location.hash);
if (request) {
  formState = {
    open: true,
    editingId: null,
    prefill: {
      gmailAccount: request.gmailAccount,
      address: request.address,
      displayName: request.name,
    },
  };
}

void Promise.all([renderAll(), renderSettings()]);
