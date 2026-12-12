import { describe, expect, it } from 'vitest';
import { memoryArea } from '../testing/memory-area';
import { createIdentity, DEFAULT_SETTINGS } from './schema';
import { createStore, MAX_REMEMBERED_FROM, MAX_SENT_DRAFT_IDS } from './store';

const WORK = createIdentity(
  {
    gmailAccount: 'me@gmail.com',
    address: 'me@example.com',
    displayName: 'Me Example',
    replyTo: null,
  },
  'id-work',
);

describe('store', () => {
  it('starts with no identities, default settings and no key', async () => {
    const store = createStore(memoryArea());
    expect(await store.getIdentities()).toEqual([]);
    expect(await store.getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(await store.getApiKey()).toBeNull();
  });

  it('round-trips identities', async () => {
    const store = createStore(memoryArea());
    await store.saveIdentities([WORK]);
    expect(await store.getIdentities()).toEqual([WORK]);
  });

  it('normalises settings on the way in', async () => {
    const store = createStore(memoryArea());
    await store.saveSettings({ undoSeconds: 99, blindCopy: false });
    expect(await store.getSettings()).toEqual({ undoSeconds: 30, blindCopy: false });
  });

  it('normalises corrupt stored settings on the way out', async () => {
    const store = createStore(memoryArea({ settings: 'garbage' }));
    expect(await store.getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('saves and removes the API key', async () => {
    const store = createStore(memoryArea());
    await store.saveApiKey('re_key');
    expect(await store.getApiKey()).toBe('re_key');
    await store.saveApiKey(null);
    expect(await store.getApiKey()).toBeNull();
  });

  it('remembers a sent draft', async () => {
    const store = createStore(memoryArea());
    expect(await store.wasDraftSent('r1')).toBe(false);
    await store.recordSentDraft('r1');
    expect(await store.wasDraftSent('r1')).toBe(true);
  });

  it('keeps only the most recent sent drafts', async () => {
    const store = createStore(memoryArea());
    for (let index = 0; index <= MAX_SENT_DRAFT_IDS; index += 1) {
      await store.recordSentDraft(`r${index}`);
    }
    expect(await store.wasDraftSent('r0')).toBe(false);
    expect(await store.wasDraftSent(`r${MAX_SENT_DRAFT_IDS}`)).toBe(true);
  });

  it('remembers the newest From address chosen for a draft', async () => {
    const store = createStore(memoryArea());
    expect(await store.recallFrom('msg-a:r1')).toBeNull();
    await store.rememberFrom('msg-a:r1', 'me@example.com');
    await store.rememberFrom('msg-a:r2', 'me@example.com');
    await store.rememberFrom('msg-a:r1', 'other@example.com');
    expect(await store.recallFrom('msg-a:r1')).toBe('other@example.com');
    expect(await store.recallFrom('msg-a:r2')).toBe('me@example.com');
  });

  it('keeps only the most recent From choices', async () => {
    const store = createStore(memoryArea());
    for (let index = 0; index <= MAX_REMEMBERED_FROM; index += 1) {
      await store.rememberFrom(`r${index}`, 'me@example.com');
    }
    expect(await store.recallFrom('r0')).toBeNull();
    expect(await store.recallFrom(`r${MAX_REMEMBERED_FROM}`)).toBe('me@example.com');
  });
});
