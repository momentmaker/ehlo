import { afterEach, describe, expect, it, vi } from 'vitest';
import { GMAIL, WORK } from '../testing/fixtures';
import type { ComposeConfig } from '../types';
import { createSentPlace, SENT_PLACE_NAME } from './sent-place';

const QUERY = 'deliveredto:me+ehlo@gmail.com';

function config(overrides: Partial<ComposeConfig> = {}): ComposeConfig {
  return {
    identities: [WORK],
    settings: { undoSeconds: 5, blindCopy: true },
    dismissedNudges: [],
    gmailSignatures: [],
    ...overrides,
  };
}

function setup(addFails = false) {
  const item = { remove: vi.fn() };
  const added: { name: string; onClick: () => void }[] = [];
  const addSidebarItem = vi.fn((name: string, onClick: () => void) => {
    if (addFails) throw new Error('no sidebar');
    added.push({ name, onClick });
    return item;
  });
  const openSearch = vi.fn<(query: string) => void>();
  const place = createSentPlace({ gmailAccount: GMAIL, addSidebarItem, openSearch });
  return { place, item, added, addSidebarItem, openSearch };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('sent place', () => {
  it('is not there before the settings are known', () => {
    const { place, addSidebarItem, openSearch } = setup();
    expect(place.available()).toBe(false);
    place.open();
    expect(addSidebarItem).not.toHaveBeenCalled();
    expect(openSearch).not.toHaveBeenCalled();
  });

  it('adds one sidebar item for an account that uses ehlo and keeps copies', () => {
    const { place, added, addSidebarItem } = setup();
    place.update(config());
    place.update(config());
    expect(addSidebarItem).toHaveBeenCalledTimes(1);
    expect(added[0]?.name).toBe(SENT_PLACE_NAME);
    expect(place.available()).toBe(true);
  });

  it('opens the search for copies, from the sidebar and when asked', () => {
    const { place, added, openSearch } = setup();
    place.update(config());
    added[0]?.onClick();
    place.open();
    expect(openSearch.mock.calls).toEqual([[QUERY], [QUERY]]);
  });

  it('is not there without an ehlo address', () => {
    const { place, addSidebarItem } = setup();
    place.update(config({ identities: [] }));
    expect(addSidebarItem).not.toHaveBeenCalled();
    expect(place.available()).toBe(false);
  });

  it('goes away when the blind copy is switched off, and comes back', () => {
    const { place, item, addSidebarItem } = setup();
    place.update(config());
    place.update(config({ settings: { undoSeconds: 5, blindCopy: false } }));
    expect(item.remove).toHaveBeenCalledTimes(1);
    expect(place.available()).toBe(false);
    place.update(config());
    expect(addSidebarItem).toHaveBeenCalledTimes(2);
  });

  it('still opens the search when the sidebar refuses the item, and does not retry', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { place, addSidebarItem, openSearch } = setup(true);
    place.update(config());
    place.update(config());
    expect(addSidebarItem).toHaveBeenCalledTimes(1);
    expect(place.available()).toBe(true);
    place.open();
    expect(openSearch).toHaveBeenCalledWith(QUERY);
  });
});
