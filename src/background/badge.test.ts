import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../settings/store';
import { CONNECTION, GMAIL, WORK } from '../testing/fixtures';
import { memoryArea } from '../testing/memory-area';
import type { WhoReply } from './tab-protocol';
import { createBadgeUpdater } from './badge';

const NOW = Date.UTC(2026, 11, 13);

function setup(
  answers: Record<number, WhoReply | null>,
  stored: Record<string, unknown> = { identities: [WORK], connections: [CONNECTION] },
) {
  const badges = new Map<number, string>();
  const setBadge = vi.fn(async (tabId: number, text: string) => {
    if (tabId === 99) throw new Error('No tab with id: 99');
    badges.set(tabId, text);
  });
  const gmailTabIds = vi.fn(async () => Object.keys(answers).map(Number));
  const updater = createBadgeUpdater({
    gmailTabIds,
    ask: async (tabId) => answers[tabId] ?? null,
    store: createStore(memoryArea(stored)),
    setBadge,
    now: () => NOW,
  });
  return { updater, badges, gmailTabIds };
}

describe('badge', () => {
  it('shows on a Gmail tab that does not answer', async () => {
    const { updater, badges } = setup({ 1: null });
    await updater.refresh();
    expect(badges.get(1)).toBe('!');
  });

  it('is clear on a tab whose account is fine', async () => {
    const { updater, badges } = setup({ 1: { gmailAccount: GMAIL, sentAvailable: true } });
    await updater.refresh();
    expect(badges.get(1)).toBe('');
  });

  it('shows when an address of the tab account failed its last test', async () => {
    const { updater, badges } = setup(
      { 1: { gmailAccount: GMAIL, sentAvailable: true } },
      {
        identities: [WORK],
        connections: [CONNECTION],
        lastTests: { [WORK.id]: { at: NOW, ok: false, text: 'Rejected' } },
      },
    );
    await updater.refresh();
    expect(badges.get(1)).toBe('!');
  });

  it('shows when an address of the tab account has no key', async () => {
    const { updater, badges } = setup(
      { 1: { gmailAccount: GMAIL, sentAvailable: true } },
      { identities: [WORK], connections: [] },
    );
    await updater.refresh();
    expect(badges.get(1)).toBe('!');
  });

  it('judges each tab by its own account, and leaves alone one that has not said who it is', async () => {
    const { updater, badges } = setup(
      {
        1: { gmailAccount: GMAIL, sentAvailable: true },
        2: { gmailAccount: 'other@gmail.com', sentAvailable: false },
        3: { gmailAccount: null, sentAvailable: false },
      },
      { identities: [WORK], connections: [] },
    );
    await updater.refresh();
    expect([badges.get(1), badges.get(2), badges.get(3)]).toEqual(['!', '', '']);
  });

  it('carries on when one tab has closed in the meantime', async () => {
    const { updater, badges } = setup({ 99: null, 1: null });
    await updater.refresh();
    expect(badges.get(1)).toBe('!');
  });

  it('badges one tab when asked, whatever the list of tabs would say', async () => {
    const { updater, badges, gmailTabIds } = setup(
      { 1: { gmailAccount: GMAIL, sentAvailable: true } },
      { identities: [WORK], connections: [] },
    );
    await updater.refreshTab(1);
    expect(badges.get(1)).toBe('!');
    expect(gmailTabIds).not.toHaveBeenCalled();
  });

  it('clears one tab that answers and is fine', async () => {
    const { updater, badges } = setup({ 1: { gmailAccount: GMAIL, sentAvailable: true } });
    await updater.refreshTab(1);
    expect(badges.get(1)).toBe('');
  });
});
