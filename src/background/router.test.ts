import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../settings/store';
import { CONNECTION, draftWith, GMAIL, WORK } from '../testing/fixtures';
import { memoryArea } from '../testing/memory-area';
import type { ComposeConfig, SendPayload, SendResult } from '../types';
import { createRouter } from './router';

const OTHER = { ...WORK, id: 'id-other', gmailAccount: 'other@gmail.com' };

function setup() {
  const store = createStore(
    memoryArea({
      identities: [WORK, OTHER],
      connections: [{ ...CONNECTION, apiKey: 're_secret_key' }],
    }),
  );
  const send = vi.fn<(payload: SendPayload) => Promise<SendResult>>(async () => ({
    ok: true,
    providerId: 're_1',
  }));
  const readIk = vi.fn<(tabId: number) => Promise<string | null>>(async () => 'abc123');
  const openOptions = vi.fn<(fragment: string) => Promise<void>>(async () => undefined);
  const tabReady = vi.fn<(tabId: number | null) => void>();
  return {
    store,
    send,
    readIk,
    openOptions,
    tabReady,
    route: createRouter({ store, send, readIk, openOptions, tabReady }),
  };
}

describe('router', () => {
  it('returns only the identities of the requesting Gmail account', async () => {
    const { route } = setup();
    const config = await route({ type: 'ehlo/get-compose-config', gmailAccount: 'ME@gmail.com' });
    expect(config).toEqual({
      identities: [WORK],
      settings: { undoSeconds: 5, blindCopy: true },
      dismissedNudges: [],
      gmailSignatures: [],
    });
  });

  it("includes the signatures Gmail was seen to use for that account, and no other's", async () => {
    const { store, route } = setup();
    await store.saveGmailSignature(GMAIL, GMAIL, '<div>Mine</div>');
    await store.saveGmailSignature('other@gmail.com', 'other@gmail.com', '<div>Theirs</div>');
    const config = (await route({
      type: 'ehlo/get-compose-config',
      gmailAccount: 'ME@gmail.com',
    })) as ComposeConfig;
    expect(config.gmailSignatures).toEqual(['<div>Mine</div>']);
  });

  it('stores a signature Gmail was seen to use', async () => {
    const { store, route } = setup();
    await route({
      type: 'ehlo/report-signature',
      gmailAccount: GMAIL,
      address: 'old@elsewhere.org',
      html: '<div>Old</div>',
    });
    expect(await store.getGmailSignatures()).toEqual({
      [GMAIL]: { 'old@elsewhere.org': '<div>Old</div>' },
    });
  });

  it.each([
    ['an account that is no address', { gmailAccount: 'me' }],
    ['an address that is no address', { address: 'old' }],
    ['a signature that is not text', { html: 42 }],
    ['an empty signature', { html: '' }],
    ['a signature too long to keep', { html: 'x'.repeat(20_001) }],
  ])('ignores a signature report with %s', async (_what, wrong) => {
    const { store, route } = setup();
    await route({
      type: 'ehlo/report-signature',
      gmailAccount: GMAIL,
      address: 'old@elsewhere.org',
      html: '<div>Old</div>',
      ...wrong,
    });
    expect(await store.getGmailSignatures()).toEqual({});
  });

  it('never includes the API key in the compose config', async () => {
    const { route } = setup();
    const config = await route({ type: 'ehlo/get-compose-config', gmailAccount: GMAIL });
    expect(JSON.stringify(config)).not.toContain('re_secret_key');
  });

  it('answers whether a draft was sent', async () => {
    const { store, route } = setup();
    await store.recordSentDraft('r1');
    expect(await route({ type: 'ehlo/was-draft-sent', draftId: 'r1' })).toBe(true);
    expect(await route({ type: 'ehlo/was-draft-sent', draftId: 'r2' })).toBe(false);
  });

  it('hands a send request to the send handler', async () => {
    const { send, route } = setup();
    const payload: SendPayload = {
      draft: draftWith(),
      identityId: WORK.id,
      gmailAccount: GMAIL,
      reply: null,
      idempotencyKey: 'key-1',
    };
    expect(await route({ type: 'ehlo/send', payload })).toEqual({ ok: true, providerId: 're_1' });
    expect(send).toHaveBeenCalledWith(payload);
  });

  it('reads the account key in the tab that asked', async () => {
    const { route, readIk } = setup();
    expect(await route({ type: 'ehlo/read-ik' }, { tabId: 7 })).toBe('abc123');
    expect(readIk).toHaveBeenCalledWith(7);
  });

  it('has no account key for a sender that is not a tab', async () => {
    const { route, readIk } = setup();
    expect(await route({ type: 'ehlo/read-ik' })).toBeNull();
    expect(readIk).not.toHaveBeenCalled();
  });

  it('remembers and recalls the From address chosen for a draft', async () => {
    const { route } = setup();
    expect(await route({ type: 'ehlo/recall-from', draftId: 'msg-a:r1' })).toBeNull();
    await route({ type: 'ehlo/remember-from', draftId: 'msg-a:r1', address: 'me@example.com' });
    expect(await route({ type: 'ehlo/recall-from', draftId: 'msg-a:r1' })).toBe('me@example.com');
  });

  it('marks an address whose connection has no key as not ready', async () => {
    const { store, route } = setup();
    await store.saveConnections([{ ...CONNECTION, apiKey: '' }]);
    const config = (await route({
      type: 'ehlo/get-compose-config',
      gmailAccount: GMAIL,
    })) as ComposeConfig;
    expect(config.identities.map((identity) => identity.ready)).toEqual([false]);
  });

  it('marks an address whose connection is gone as not ready, with no provider name', async () => {
    const { store, route } = setup();
    await store.saveConnections([]);
    const config = (await route({
      type: 'ehlo/get-compose-config',
      gmailAccount: GMAIL,
    })) as ComposeConfig;
    expect(config.identities[0]).toMatchObject({ ready: false, providerLabel: '' });
  });

  it('opens the options page with the alias filled in', async () => {
    const { route, openOptions } = setup();
    await route({
      type: 'ehlo/open-setup',
      gmailAccount: GMAIL,
      address: 'old@elsewhere.org',
      name: 'Me Old',
    });
    expect(openOptions).toHaveBeenCalledWith(
      '#setup=1&account=me%40gmail.com&address=old%40elsewhere.org&name=Me+Old',
    );
  });

  it('stores the aliases a page reports, cleaned', async () => {
    const { store, route } = setup();
    await route({
      type: 'ehlo/report-aliases',
      gmailAccount: GMAIL,
      aliases: [{ address: 'a@example.com', name: 'A' }, { address: 'junk' }, 'junk'],
    });
    expect(await store.getGmailAliases()).toEqual({
      [GMAIL]: [{ address: 'a@example.com', name: 'A' }],
    });
  });

  it('ignores aliases reported for something that is not a Gmail account address', async () => {
    const { store, route } = setup();
    await route({
      type: 'ehlo/report-aliases',
      gmailAccount: 'not an address',
      aliases: [{ address: 'a@example.com', name: 'A' }],
    });
    expect(await store.getGmailAliases()).toEqual({});
  });

  it('records a dismissed nudge and reports it with the config', async () => {
    const { route } = setup();
    await route({ type: 'ehlo/dismiss-nudge', key: 'me@gmail.com|a@example.com' });
    const config = (await route({
      type: 'ehlo/get-compose-config',
      gmailAccount: GMAIL,
    })) as ComposeConfig;
    expect(config.dismissedNudges).toEqual(['me@gmail.com|a@example.com']);
  });

  it('passes on which tab is ready', async () => {
    const { route, tabReady } = setup();
    await route({ type: 'ehlo/hello' }, { tabId: 7 });
    await route({ type: 'ehlo/hello' });
    expect(tabReady.mock.calls).toEqual([[7], [null]]);
  });
});
