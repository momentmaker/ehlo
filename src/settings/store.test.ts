import { describe, expect, it } from 'vitest';
import { CONNECTION, WORK } from '../testing/fixtures';
import { memoryArea } from '../testing/memory-area';
import { ADDRESS_COLORS, DEFAULT_SETTINGS, LEGACY_CONNECTION_ID } from './schema';
import {
  createStore,
  MAX_GMAIL_SIGNATURES,
  MAX_REMEMBERED_FROM,
  MAX_SENT_DRAFT_IDS,
} from './store';

describe('store', () => {
  it('starts with no identities, default settings and no connections', async () => {
    const store = createStore(memoryArea());
    expect(await store.getIdentities()).toEqual([]);
    expect(await store.getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(await store.getConnections()).toEqual([]);
  });

  it('round-trips connections', async () => {
    const store = createStore(memoryArea());
    await store.saveConnections([CONNECTION]);
    expect(await store.getConnections()).toEqual([CONNECTION]);
  });

  it('round-trips identities', async () => {
    const store = createStore(memoryArea());
    await store.saveIdentities([WORK]);
    expect(await store.getIdentities()).toEqual([WORK]);
  });

  it('normalizes settings on the way in', async () => {
    const store = createStore(memoryArea());
    await store.saveSettings({ undoSeconds: 99, blindCopy: false });
    expect(await store.getSettings()).toEqual({ undoSeconds: 30, blindCopy: false });
  });

  it('normalizes corrupt stored settings on the way out', async () => {
    const store = createStore(memoryArea({ settings: 'garbage' }));
    expect(await store.getSettings()).toEqual(DEFAULT_SETTINGS);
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

  describe('an install from before connections', () => {
    const OLD_WORK = {
      id: 'id-work',
      gmailAccount: 'me@gmail.com',
      address: 'me@example.com',
      displayName: 'Me Example',
      replyTo: null,
      isDefault: false,
    };
    const OLD_SIDE = { ...OLD_WORK, id: 'id-side', address: 'side@example.com' };
    const OLD_OTHER = { ...OLD_WORK, id: 'id-other', gmailAccount: 'other@gmail.com' };

    function legacyArea() {
      return memoryArea({
        resendApiKey: 're_old_key',
        identities: [OLD_WORK, OLD_SIDE, OLD_OTHER],
      });
    }

    it('gets one connection made from the old key', async () => {
      const store = createStore(legacyArea());
      expect(await store.getConnections()).toEqual([
        { id: LEGACY_CONNECTION_ID, provider: 'resend', label: 'Resend', apiKey: 're_old_key' },
      ]);
    });

    it('points every address at that connection and gives each a color of its account', async () => {
      const identities = await createStore(legacyArea()).getIdentities();
      expect(identities.map((identity) => identity.connectionId)).toEqual([
        LEGACY_CONNECTION_ID,
        LEGACY_CONNECTION_ID,
        LEGACY_CONNECTION_ID,
      ]);
      expect(identities.map((identity) => identity.color)).toEqual([
        ADDRESS_COLORS[0],
        ADDRESS_COLORS[1],
        ADDRESS_COLORS[0],
      ]);
    });

    it('removes the key from its old place', async () => {
      const area = legacyArea();
      await createStore(area).getConnections();
      expect((await area.get(['resendApiKey'])).resendApiKey).toBe('');
    });

    it('ends up the same when two contexts convert at once', async () => {
      const area = legacyArea();
      const [first, second] = await Promise.all([
        createStore(area).getConnections(),
        createStore(area).getConnections(),
      ]);
      expect(first).toEqual(second);
      expect(await createStore(area).getConnections()).toHaveLength(1);
    });

    it('leaves addresses without a connection when there was no key', async () => {
      const store = createStore(memoryArea({ identities: [OLD_WORK] }));
      expect((await store.getIdentities())[0]?.connectionId).toBe('');
      expect(await store.getConnections()).toEqual([]);
    });

    it('does not touch an install that already has connections', async () => {
      const store = createStore(memoryArea({ connections: [CONNECTION], identities: [WORK] }));
      expect(await store.getConnections()).toEqual([CONNECTION]);
      expect(await store.getIdentities()).toEqual([WORK]);
    });
  });

  it('keeps the latest aliases seen for each Gmail account', async () => {
    const store = createStore(memoryArea());
    await store.saveGmailAliases('Me@gmail.com', [{ address: 'a@example.com', name: 'A' }]);
    await store.saveGmailAliases('other@gmail.com', [{ address: 'b@example.com', name: 'B' }]);
    await store.saveGmailAliases('me@gmail.com', [{ address: 'c@example.com', name: 'C' }]);
    expect(await store.getGmailAliases()).toEqual({
      'me@gmail.com': [{ address: 'c@example.com', name: 'C' }],
      'other@gmail.com': [{ address: 'b@example.com', name: 'B' }],
    });
  });

  it('remembers dismissed nudges once each', async () => {
    const store = createStore(memoryArea());
    expect(await store.getDismissedNudges()).toEqual([]);
    await store.dismissNudge('me@gmail.com|a@example.com');
    await store.dismissNudge('me@gmail.com|a@example.com');
    expect(await store.getDismissedNudges()).toEqual(['me@gmail.com|a@example.com']);
  });
});

describe('last test results', () => {
  it('starts with none', async () => {
    expect(await createStore(memoryArea()).getLastTests()).toEqual({});
  });

  it('keeps the latest result per address', async () => {
    const store = createStore(memoryArea());
    await store.saveLastTest('a', { at: 1, ok: false, text: 'Rejected' });
    await store.saveLastTest('b', { at: 2, ok: true, text: 'Sent' });
    await store.saveLastTest('a', { at: 3, ok: true, text: 'Sent' });
    expect(await store.getLastTests()).toEqual({
      a: { at: 3, ok: true, text: 'Sent' },
      b: { at: 2, ok: true, text: 'Sent' },
    });
  });

  it('forgets a removed address and keeps the others', async () => {
    const store = createStore(memoryArea());
    await store.saveLastTest('a', { at: 1, ok: true, text: 'Sent' });
    await store.saveLastTest('b', { at: 2, ok: true, text: 'Sent' });
    await store.forgetAddress('a');
    expect(Object.keys(await store.getLastTests())).toEqual(['b']);
  });

  it('reads damaged data as none', async () => {
    expect(await createStore(memoryArea({ lastTests: ['x'] })).getLastTests()).toEqual({});
  });
});

describe('domain checks', () => {
  const CHECK = { at: 1, domain: 'example.com', lines: [] };

  it('starts with none', async () => {
    expect(await createStore(memoryArea()).getDomainChecks()).toEqual({});
  });

  it('keeps the latest check per address', async () => {
    const store = createStore(memoryArea());
    await store.saveDomainCheck('a', CHECK);
    await store.saveDomainCheck('a', { ...CHECK, at: 2 });
    await store.saveDomainCheck('b', CHECK);
    expect(await store.getDomainChecks()).toEqual({ a: { ...CHECK, at: 2 }, b: CHECK });
  });

  it('reads a check of a shape it does not know as no check', async () => {
    const store = createStore(
      memoryArea({ domainChecks: { a: CHECK, b: { at: 1, domain: 'example.com' }, c: 'found' } }),
    );
    expect(await store.getDomainChecks()).toEqual({ a: CHECK });
  });

  it('is forgotten together with the test result of a removed address', async () => {
    const store = createStore(memoryArea());
    await store.saveDomainCheck('a', CHECK);
    await store.saveDomainCheck('b', CHECK);
    await store.saveLastTest('a', { at: 1, ok: true, text: 'Sent' });
    await store.forgetAddress('a');
    expect(Object.keys(await store.getDomainChecks())).toEqual(['b']);
    expect(await store.getLastTests()).toEqual({});
  });
});

describe('forgetting only a test result', () => {
  it('keeps the domain check, which a key says nothing about', async () => {
    const store = createStore(memoryArea());
    const check = { at: 1, domain: 'example.com', lines: [] };
    await store.saveDomainCheck('a', check);
    await store.saveLastTest('a', { at: 1, ok: true, text: 'Sent' });
    await store.saveLastTest('b', { at: 1, ok: true, text: 'Sent' });
    await store.forgetTest('a');
    expect(Object.keys(await store.getLastTests())).toEqual(['b']);
    expect(await store.getDomainChecks()).toEqual({ a: check });
  });
});

describe("Gmail's signatures", () => {
  it('starts with none', async () => {
    expect(await createStore(memoryArea()).getGmailSignatures()).toEqual({});
  });

  it('keeps the latest signature per account and address, whatever the letter case', async () => {
    const store = createStore(memoryArea());
    await store.saveGmailSignature('Me@Gmail.com', 'Old@Elsewhere.org', '<div>A</div>');
    await store.saveGmailSignature('me@gmail.com', 'old@elsewhere.org', '<div>B</div>');
    await store.saveGmailSignature('me@gmail.com', 'me@gmail.com', '<div>C</div>');
    await store.saveGmailSignature('other@gmail.com', 'other@gmail.com', '<div>D</div>');
    expect(await store.getGmailSignatures()).toEqual({
      'me@gmail.com': { 'old@elsewhere.org': '<div>B</div>', 'me@gmail.com': '<div>C</div>' },
      'other@gmail.com': { 'other@gmail.com': '<div>D</div>' },
    });
  });

  it('keeps only the most recent addresses of an account', async () => {
    const store = createStore(memoryArea());
    for (let n = 0; n <= MAX_GMAIL_SIGNATURES; n += 1) {
      await store.saveGmailSignature('me@gmail.com', `a${n}@x.example`, '<div>s</div>');
    }
    const kept = Object.keys((await store.getGmailSignatures())['me@gmail.com'] ?? {});
    expect(kept).toHaveLength(MAX_GMAIL_SIGNATURES);
    expect(kept).not.toContain('a0@x.example');
  });

  it('reads damaged data as none', async () => {
    const store = createStore(
      memoryArea({
        gmailSignatures: {
          'me@gmail.com': { 'a@x.example': 7, 'b@x.example': '<b>B</b>' },
          'other@gmail.com': 'nope',
        },
      }),
    );
    expect(await store.getGmailSignatures()).toEqual({
      'me@gmail.com': { 'b@x.example': '<b>B</b>' },
    });
  });
});
