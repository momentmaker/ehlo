import { describe, expect, it, vi } from 'vitest';
import type { TxtLookup } from '../domain/domain-check';
import { createStore } from '../settings/store';
import { memoryArea } from '../testing/memory-area';
import type { Connection, Identity, SendResult } from '../types';
import { createActions } from './actions';
import { NEW_KEY } from './address-form-model';
import type { AddressFormValues } from './address-form-model';

const NOW = Date.UTC(2026, 11, 13);
const KEY: Connection = { id: 'c1', provider: 'resend', label: 'one.example', apiKey: 're_1' };
const FIRST: Identity = {
  id: 'i1',
  gmailAccount: 'me@gmail.com',
  address: 'me@one.example',
  displayName: 'Me One',
  replyTo: null,
  isDefault: false,
  connectionId: 'c1',
  color: '#1a73e8',
};

function values(overrides: Partial<AddressFormValues> = {}): AddressFormValues {
  return {
    gmailAccount: 'me@gmail.com',
    address: 'me@two.example',
    displayName: 'Me Two',
    replyTo: '',
    color: '#d93025',
    isDefault: false,
    connectionId: 'c1',
    newKey: '',
    signatureHtml: '',
    ...overrides,
  };
}

function setup(initial: Record<string, unknown> = { identities: [FIRST], connections: [KEY] }) {
  const store = createStore(memoryArea(initial));
  const sendTestMessage = vi.fn<
    (identity: Identity, connection: Connection) => Promise<SendResult>
  >(async () => ({ ok: true, providerId: 're_x' }));
  const lookupTxt = vi.fn<TxtLookup>(async (name) =>
    name === 'resend._domainkey.one.example' ? ['p=MIGfMA0G'] : [],
  );
  let minted = 0;
  const actions = createActions({
    store,
    newId: () => {
      minted += 1;
      return `id-${minted}`;
    },
    now: () => NOW,
    sendTestMessage,
    lookupTxt,
  });
  return { store, actions, sendTestMessage, lookupTxt };
}

describe('saveAddress', () => {
  it('stores a signature, and takes it away again', async () => {
    const { store, actions } = setup();
    const edit = { address: FIRST.address, displayName: FIRST.displayName };
    await actions.saveAddress(values({ ...edit, signatureHtml: '<div>Me</div>' }), FIRST.id);
    expect((await store.getIdentities())[0]?.signatureHtml).toBe('<div>Me</div>');
    await actions.saveAddress(values({ ...edit, signatureHtml: '' }), FIRST.id);
    expect((await store.getIdentities())[0]?.signatureHtml).toBeNull();
  });

  it('stores a new address and reports no problem', async () => {
    const { store, actions } = setup();
    expect(await actions.saveAddress(values(), null)).toBeNull();
    expect((await store.getIdentities()).map((identity) => identity.address)).toEqual([
      'me@one.example',
      'me@two.example',
    ]);
  });

  it('stores a new key together with its address', async () => {
    const { store, actions } = setup({});
    expect(
      await actions.saveAddress(values({ connectionId: NEW_KEY, newKey: 're_2' }), null),
    ).toBeNull();
    const [connection] = await store.getConnections();
    const [identity] = await store.getIdentities();
    expect(connection?.apiKey).toBe('re_2');
    expect(identity?.connectionId).toBe(connection?.id);
  });

  it('reports the problem and stores nothing when the form is wrong', async () => {
    const { store, actions } = setup();
    expect(await actions.saveAddress(values({ displayName: '' }), null)).toBe(
      'Enter a display name.',
    );
    expect(await store.getIdentities()).toEqual([FIRST]);
  });

  it('refuses a connection another tab removed after the form was opened', async () => {
    const { store, actions } = setup();
    await store.saveConnections([]);
    expect(await actions.saveAddress(values(), null)).toBe(
      'That key is no longer in ehlo. Choose another, or enter a new key.',
    );
    expect(await store.getIdentities()).toEqual([FIRST]);
  });

  it('refuses an edit that collides with an address another tab added meanwhile', async () => {
    const { store, actions } = setup();
    await store.saveIdentities([FIRST, { ...FIRST, id: 'i2', address: 'me@two.example' }]);
    expect(await actions.saveAddress(values(), 'i1')).toBe(
      'That address is already set up for this Gmail account.',
    );
  });
});

describe('removeAddress', () => {
  it('removes the address and its last test result', async () => {
    const { store, actions } = setup();
    await store.saveLastTest('i1', { at: NOW, ok: true, text: 'Sent' });
    await actions.removeAddress('i1');
    expect(await store.getIdentities()).toEqual([]);
    expect(await store.getLastTests()).toEqual({});
  });
});

describe('sendTest', () => {
  it('sends through the address own connection and records that Resend accepted it', async () => {
    const { store, actions, sendTestMessage } = setup();
    const outcome = await actions.sendTest('i1');
    expect(sendTestMessage).toHaveBeenCalledWith(FIRST, KEY);
    expect(outcome).toEqual({
      at: NOW,
      ok: true,
      text: 'Resend accepted the test. Look for it in me@gmail.com, and in Spam if it is not in the inbox.',
    });
    expect((await store.getLastTests()).i1).toEqual(outcome);
  });

  it('records what Resend said when the test fails', async () => {
    const { store, actions, sendTestMessage } = setup();
    sendTestMessage.mockResolvedValueOnce({ ok: false, kind: 'auth', detail: '' });
    const outcome = await actions.sendTest('i1');
    expect(outcome.ok).toBe(false);
    expect(outcome.text).toBe("Resend rejected the API key. Check it in ehlo's options.");
    expect((await store.getLastTests()).i1?.ok).toBe(false);
  });

  it('records a failure when sending throws', async () => {
    const { actions, sendTestMessage } = setup();
    sendTestMessage.mockRejectedValueOnce(new Error('offline'));
    const outcome = await actions.sendTest('i1');
    expect(outcome.ok).toBe(false);
    expect(outcome.text).toContain('Could not reach Resend');
  });

  it('does not send for an address without a key', async () => {
    const { actions, sendTestMessage } = setup({ identities: [FIRST], connections: [] });
    const outcome = await actions.sendTest('i1');
    expect(sendTestMessage).not.toHaveBeenCalled();
    expect(outcome).toEqual({
      at: NOW,
      ok: false,
      text: 'This address has no API key. Edit it and choose a key.',
    });
  });

  it('records nothing for an address that is gone', async () => {
    const { store, actions } = setup();
    const outcome = await actions.sendTest('gone');
    expect(outcome.ok).toBe(false);
    expect(await store.getLastTests()).toEqual({});
  });
});

describe('connections', () => {
  it('replaces a key', async () => {
    const { store, actions } = setup();
    expect(await actions.replaceKey('c1', ' re_new ')).toBeNull();
    expect((await store.getConnections())[0]?.apiKey).toBe('re_new');
  });

  it('asks for the new key when none was typed', async () => {
    const { actions } = setup();
    expect(await actions.replaceKey('c1', ' ')).toBe('Enter the new key first.');
  });

  it('will not remove a connection an address still uses, by what is stored now', async () => {
    const { store, actions } = setup({ identities: [], connections: [KEY] });
    await store.saveIdentities([FIRST]);
    expect(await actions.removeConnection('c1')).toBe(
      'An address still sends through this key. Edit that address or remove it first.',
    );
    expect(await store.getConnections()).toEqual([KEY]);
  });

  it('removes a connection nothing uses', async () => {
    const { store, actions } = setup({ identities: [], connections: [KEY] });
    expect(await actions.removeConnection('c1')).toBeNull();
    expect(await store.getConnections()).toEqual([]);
  });
});

describe('saveSettings', () => {
  it('stores the settings', async () => {
    const { store, actions } = setup();
    await actions.saveSettings({ undoSeconds: 10, blindCopy: false });
    expect(await store.getSettings()).toEqual({ undoSeconds: 10, blindCopy: false });
  });
});

describe('a test result that no longer says anything', () => {
  const PASSED = { at: NOW, ok: true, text: 'Sent' };

  it('is forgotten for every address that uses a replaced key', async () => {
    const other = { ...FIRST, id: 'i2', address: 'me@two.example', connectionId: 'c2' };
    const { store, actions } = setup({
      identities: [FIRST, other],
      connections: [KEY, { ...KEY, id: 'c2' }],
      lastTests: { i1: PASSED, i2: PASSED },
    });
    await actions.replaceKey('c1', 're_new');
    expect(Object.keys(await store.getLastTests())).toEqual(['i2']);
  });

  it('is forgotten when the address itself changes', async () => {
    const { store, actions } = setup({
      identities: [FIRST],
      connections: [KEY],
      lastTests: { i1: PASSED },
    });
    await actions.saveAddress(values({ address: 'renamed@one.example' }), 'i1');
    expect(await store.getLastTests()).toEqual({});
  });

  it('is forgotten when the address is given another key', async () => {
    const { store, actions } = setup({
      identities: [FIRST],
      connections: [KEY],
      lastTests: { i1: PASSED },
    });
    await actions.saveAddress(
      values({ address: 'me@one.example', connectionId: NEW_KEY, newKey: 're_2' }),
      'i1',
    );
    expect(await store.getLastTests()).toEqual({});
  });

  it('is kept when only the name or color changes', async () => {
    const { store, actions } = setup({
      identities: [FIRST],
      connections: [KEY],
      lastTests: { i1: PASSED },
    });
    await actions.saveAddress(values({ address: 'ME@one.example', displayName: 'Renamed' }), 'i1');
    expect(await store.getLastTests()).toEqual({ i1: PASSED });
  });
});

describe('checkDomain', () => {
  it('looks up the provider records and DMARC for the address domain, and keeps the result', async () => {
    const { store, actions, lookupTxt } = setup();
    const check = await actions.checkDomain('i1');
    if (typeof check === 'string') throw new Error(check);
    expect(lookupTxt.mock.calls.map(([name]) => name)).toEqual([
      'resend._domainkey.one.example',
      'send.one.example',
      'rsend.one.example',
      '_dmarc.one.example',
    ]);
    expect(check).toMatchObject({ at: NOW, domain: 'one.example' });
    expect(check.lines.map((line) => [line.key, line.state])).toEqual([
      ['dkim', 'found'],
      ['spf', 'unclear'],
      ['dmarc', 'missing'],
    ]);
    expect((await store.getDomainChecks()).i1).toEqual(check);
  });

  it('lowercases the domain before asking', async () => {
    const { actions, lookupTxt } = setup({
      identities: [{ ...FIRST, address: 'Me@ONE.Example' }],
      connections: [KEY],
    });
    await actions.checkDomain('i1');
    expect(lookupTxt.mock.calls[0]?.[0]).toBe('resend._domainkey.one.example');
  });

  it('says why and keeps the earlier result when the DNS service cannot be reached', async () => {
    const { store, actions, lookupTxt } = setup();
    const earlier = await actions.checkDomain('i1');
    lookupTxt.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const outcome = await actions.checkDomain('i1');
    expect(outcome).toBe(
      'ehlo could not reach the DNS service, so nothing was checked. TypeError: Failed to fetch',
    );
    expect((await store.getDomainChecks()).i1).toEqual(earlier);
  });

  it('stores nothing for an address that is gone', async () => {
    const { store, actions, lookupTxt } = setup();
    expect(await actions.checkDomain('gone')).toBe('This address was removed.');
    expect(lookupTxt).not.toHaveBeenCalled();
    expect(await store.getDomainChecks()).toEqual({});
  });

  it('still checks an address whose key is missing', async () => {
    const { actions } = setup({ identities: [FIRST], connections: [] });
    const check = await actions.checkDomain('i1');
    expect(typeof check).toBe('object');
  });
});

describe('a domain check that cannot be trusted', () => {
  it('stores nothing when the DNS service had no usable answer for any name', async () => {
    const { store, actions, lookupTxt } = setup();
    const earlier = await actions.checkDomain('i1');
    lookupTxt.mockResolvedValue(null);
    expect(await actions.checkDomain('i1')).toBe(
      'The DNS service gave no usable answer, so nothing was checked. Try again in a minute.',
    );
    expect((await store.getDomainChecks()).i1).toEqual(earlier);
  });

  it('keeps a check in which only some names went unanswered', async () => {
    const { store, actions, lookupTxt } = setup();
    lookupTxt.mockImplementation(async (name) =>
      name.startsWith('_dmarc.') ? null : ['p=MIGfMA0G', 'v=spf1 ~all'],
    );
    const check = await actions.checkDomain('i1');
    expect(typeof check).toBe('object');
    expect((await store.getDomainChecks()).i1).toEqual(check);
  });

  it('drops the result when the address moved to another domain while it was being checked', async () => {
    const { store, actions, lookupTxt } = setup();
    lookupTxt.mockImplementationOnce(async () => {
      await store.saveIdentities([{ ...FIRST, address: 'me@elsewhere.example' }]);
      return [];
    });
    expect(await actions.checkDomain('i1')).toBe(
      'This address changed while its domain was being checked. Press Check domain again.',
    );
    expect(await store.getDomainChecks()).toEqual({});
  });

  it('drops the result when the address was removed while it was being checked', async () => {
    const { store, actions, lookupTxt } = setup();
    lookupTxt.mockImplementationOnce(async () => {
      await store.saveIdentities([]);
      return [];
    });
    expect(await actions.checkDomain('i1')).toBe('This address was removed.');
    expect(await store.getDomainChecks()).toEqual({});
  });
});

describe('what a change of key or address forgets', () => {
  const PASSED = { at: NOW, ok: true, text: 'Sent' };
  const CHECKED = { at: NOW, domain: 'one.example', lines: [] };

  function seeded() {
    return setup({
      identities: [FIRST],
      connections: [KEY],
      lastTests: { i1: PASSED },
      domainChecks: { i1: CHECKED },
    });
  }

  it('keeps the domain check when a key is replaced, and forgets the test', async () => {
    const { store, actions } = seeded();
    await actions.replaceKey('c1', 're_new');
    expect(await store.getLastTests()).toEqual({});
    expect(await store.getDomainChecks()).toEqual({ i1: CHECKED });
  });

  it('keeps the domain check when an address is only given another key', async () => {
    const { store, actions } = seeded();
    await actions.saveAddress(
      values({ address: 'me@one.example', connectionId: NEW_KEY, newKey: 're_2' }),
      'i1',
    );
    expect(await store.getLastTests()).toEqual({});
    expect(await store.getDomainChecks()).toEqual({ i1: CHECKED });
  });

  it('forgets both when the address itself changes', async () => {
    const { store, actions } = seeded();
    await actions.saveAddress(values({ address: 'me@other.example' }), 'i1');
    expect(await store.getLastTests()).toEqual({});
    expect(await store.getDomainChecks()).toEqual({});
  });
});
