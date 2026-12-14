import { sentSearchQuery } from '../message/blind-copy';
import type { ComposeConfig } from '../types';

export const SENT_PLACE_NAME = 'Sent with ehlo';

interface SidebarItem {
  remove(): void;
}

export interface SentPlaceDeps {
  gmailAccount: string;
  addSidebarItem(name: string, onClick: () => void): SidebarItem;
  openSearch(query: string): void;
}

export interface SentPlace {
  update(config: ComposeConfig): void;
  available(): boolean;
  open(): void;
}

export function createSentPlace(deps: SentPlaceDeps): SentPlace {
  const query = sentSearchQuery(deps.gmailAccount);
  let wanted = false;
  let item: SidebarItem | null = null;
  let sidebarRefused = false;

  function open(): void {
    if (wanted) deps.openSearch(query);
  }

  function removeItem(): void {
    try {
      item?.remove();
    } catch (error) {
      console.warn('ehlo: could not remove "Sent with ehlo" from the sidebar', error);
    }
    item = null;
  }

  return {
    update(config) {
      wanted = config.identities.length > 0 && config.settings.blindCopy;
      if (!wanted) {
        removeItem();
        return;
      }
      if (item !== null || sidebarRefused) return;
      try {
        item = deps.addSidebarItem(SENT_PLACE_NAME, open);
      } catch (error) {
        sidebarRefused = true;
        console.warn('ehlo: could not add "Sent with ehlo" to the sidebar', error);
      }
    },
    available: () => wanted,
    open,
  };
}
