import { createTxtLookup } from '../domain/dns-google';
import { buildTestMessage } from '../message/test-message';
import { PROVIDERS } from '../providers/registry';
import { chromeLocalArea } from '../settings/chrome-area';
import { parseSetupFragment } from '../settings/setup-link';
import { createStore } from '../settings/store';
import { groupByAccount } from '../status/groups';
import { addressHealth, ago, domainHealth, nextStepFor } from '../status/health';
import type { Identity } from '../types';
import { button, el } from '../ui/dom';
import { GUIDE_URL } from '../ui/links';
import { reasonOf } from '../ui/reason';
import { createActions } from './actions';
import { mountAgents } from './agents';
import { addressForm } from './address-form';
import { blankForm, formValuesFor, suggestedColor } from './address-form-model';
import type { AddressFormValues } from './address-form-model';
import { accountSection, addressCard, foundRow } from './address-views';
import { createBusy } from './busy';
import { connectionRow } from './connection-views';
import { buildFilterFile, FILTER_FILE_NAME } from './filter-file';
import { gettingStarted } from './getting-started';
import { markFocus, restoreFocus } from './focus';
import { settingsFromForm } from './settings-form';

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
  lookupTxt: createTxtLookup((input, init) => fetch(input, init)),
});

let formState: FormState = { open: false };
const testing = createBusy();
const checking = createBusy();
const domainOpen = new Set<string>();
const domainNotes = new Map<string, string>();
const notes = new Map<string, string>();

function region<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`options.html is missing #${id}`);
  return found as T;
}

// Runs something a button started, and says so on the page if it fails.
function run(what: string, work: () => Promise<void>): void {
  region('page-error').textContent = '';
  work().catch((error: unknown) => {
    region('page-error').textContent = `ehlo could not ${what}. ${reasonOf(error)}`;
  });
}

function download(name: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/xml' }));
  const link = el('a', { attrs: { href: url, download: name } });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function openForm(
  editingId: string | null,
  prefill: Partial<AddressFormValues>,
  focus: 'first field' | 'signature' = 'first field',
): void {
  formState = { open: true, editingId, prefill };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  run('open the form', async () => {
    await renderForm();
    const form = region('address-form');
    const target = form.querySelector<HTMLElement>(
      focus === 'signature' ? '.signature-editor' : 'input',
    );
    const shown = focus === 'signature' && target ? target : form;
    shown.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
    target?.focus({ preventScroll: true });
  });
}

// After the form closes, focus goes to the button that opens it again.
function focusAddButton(): void {
  region('address-form').querySelector<HTMLElement>('button')?.focus();
}

async function runTest(identity: Identity): Promise<void> {
  const { id } = identity;
  try {
    await testing.run(id, async () => {
      notes.delete(id);
      await renderAddresses();
      const outcome = await actions.sendTest(id);
      notes.set(id, outcome.text);
      region('announcer').textContent = `${identity.address}: ${outcome.text}`;
    });
  } finally {
    await renderAddresses();
  }
}

async function runDomainCheck(identity: Identity): Promise<void> {
  const { id } = identity;
  try {
    await checking.run(id, async () => {
      domainOpen.add(id);
      domainNotes.delete(id);
      await renderAddresses();
      const outcome = await actions.checkDomain(id);
      if (typeof outcome === 'string') domainNotes.set(id, outcome);
      const said =
        typeof outcome === 'string' ? outcome : `Domain checked: ${domainHealth(outcome).label}.`;
      region('announcer').textContent = `${identity.address}: ${said}`;
    });
  } finally {
    await renderAddresses();
  }
}

async function removeAddress(identity: Identity): Promise<void> {
  if (!confirm(`Remove ${identity.address} from ehlo? It will no longer be offered in From.`)) {
    return;
  }
  await actions.removeAddress(identity.id);
  notes.delete(identity.id);
  domainOpen.delete(identity.id);
  domainNotes.delete(identity.id);
  if (formState.open && formState.editingId === identity.id) formState = { open: false };
  await renderAroundForm();
}

async function renderAddresses(): Promise<void> {
  const [identities, connections, aliases, settings, lastTests, domainChecks] = await Promise.all([
    store.getIdentities(),
    store.getConnections(),
    store.getGmailAliases(),
    store.getSettings(),
    store.getLastTests(),
    store.getDomainChecks(),
  ]);
  const now = Date.now();

  const sections = groupByAccount({ identities, aliases, now }).map((group) => {
    const copies = group.identities.length === 0 ? 'none' : settings.blindCopy ? 'kept' : 'off';
    const cards = group.identities.map((identity) => {
      const lastTest = lastTests[identity.id];
      const check = domainChecks[identity.id];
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
          domain: {
            health: domainHealth(check),
            check,
            when: check ? ago(check.at, now) : '',
            open: domainOpen.has(identity.id),
            checking: checking.has(identity.id),
            note: domainNotes.get(identity.id) ?? null,
          },
          nextStep: nextStepFor(lastTest, check),
        },
        {
          onTest: () => run('send the test', () => runTest(identity)),
          onSignature: () => openForm(identity.id, {}, 'signature'),
          onCheckDomain: () => run('check the domain', () => runDomainCheck(identity)),
          onEdit: () => openForm(identity.id, {}),
          onRemove: () => run('remove the address', () => removeAddress(identity)),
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
  const [identities, connections, aliases, gmailSignatures] = await Promise.all([
    store.getIdentities(),
    store.getConnections(),
    store.getGmailAliases(),
    store.getGmailSignatures(),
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

  const form = addressForm(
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
      gmailSignatures,
      canCancel: !firstRun,
      suggestColor: editing ? undefined : (account) => suggestedColor(identities, account),
    },
    {
      onSubmit: async (values) => {
        const problem = await actions.saveAddress(values, editing?.id ?? null);
        if (problem === null) {
          if (editing) {
            domainOpen.delete(editing.id);
            domainNotes.delete(editing.id);
          }
          formState = { open: false };
          await renderAll();
          focusAddButton();
        }
        return problem;
      },
      onCancel: () => {
        formState = { open: false };
        run('close the form', async () => {
          await renderForm();
          focusAddButton();
        });
      },
    },
  );
  target.replaceChildren(...(firstRun && !editing ? [gettingStarted(), form] : [form]));
}

async function renderConnections(): Promise<void> {
  const [identities, connections] = await Promise.all([
    store.getIdentities(),
    store.getConnections(),
  ]);
  const rows = connections.map((connection) => {
    const usedBy = identities.filter((identity) => identity.connectionId === connection.id).length;
    return connectionRow(connection, usedBy, {
      onReplaceKey: async (apiKey) => {
        const problem = await actions.replaceKey(connection.id, apiKey);
        if (problem === null) await renderAroundForm();
        return problem;
      },
      onRemove: async () => {
        // A key still in use is refused by the action itself, with its own explanation.
        const sure =
          usedBy > 0 ||
          confirm(
            `Remove the key "${connection.label}" from ehlo? Resend shows a key only once, so it cannot be copied back from there.`,
          );
        if (!sure) return null;
        const problem = await actions.removeConnection(connection.id);
        if (problem === null) await renderAroundForm();
        return problem;
      },
    });
  });
  const empty = el('p', {
    class: 'muted small',
    text: 'No keys yet. A key is added together with your first address.',
  });
  region('connections').replaceChildren(...(rows.length > 0 ? rows : [empty]));
}

async function renderAll(): Promise<void> {
  await Promise.all([renderAddresses(), renderForm(), renderConnections()]);
}

// Leaves an open form alone, so an unrelated action does not discard what was typed in it.
async function renderAroundForm(): Promise<void> {
  await Promise.all([
    renderAddresses(),
    renderConnections(),
    formState.open ? Promise.resolve() : renderForm(),
  ]);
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
  region('settings-status').textContent = '';
  run('save the settings', async () => {
    await actions.saveSettings(
      settingsFromForm(
        region<HTMLInputElement>('settings-undo').value,
        region<HTMLInputElement>('settings-blind-copy').checked,
      ),
    );
    await Promise.all([renderSettings(), renderAddresses()]);
    region('settings-status').textContent = 'Saved.';
  });
});

region<HTMLAnchorElement>('guide').href = GUIDE_URL;

const agents = mountAgents({
  region: region('agents'),
  settings: store,
  run,
  announce: (text) => {
    region('announcer').textContent = text;
  },
});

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

run('load your settings', async () => {
  await Promise.all([renderAll(), renderSettings(), agents.render()]);
});
