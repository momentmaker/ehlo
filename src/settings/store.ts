import type { Identity, Settings } from '../types';
import { normalizeSettings } from './schema';

export interface KeyValueArea {
  get(keys: string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export const MAX_SENT_DRAFT_IDS = 50;

export function createStore(area: KeyValueArea) {
  async function read(key: string): Promise<unknown> {
    return (await area.get([key]))[key];
  }

  async function sentDraftIds(): Promise<string[]> {
    const stored = await read('sentDraftIds');
    return Array.isArray(stored) ? (stored as string[]) : [];
  }

  return {
    async getIdentities(): Promise<Identity[]> {
      const stored = await read('identities');
      return Array.isArray(stored) ? (stored as Identity[]) : [];
    },

    saveIdentities(identities: Identity[]): Promise<void> {
      return area.set({ identities });
    },

    async getSettings(): Promise<Settings> {
      return normalizeSettings(await read('settings'));
    },

    saveSettings(settings: Settings): Promise<void> {
      return area.set({ settings: normalizeSettings(settings) });
    },

    async getApiKey(): Promise<string | null> {
      const stored = await read('resendApiKey');
      return typeof stored === 'string' && stored !== '' ? stored : null;
    },

    saveApiKey(apiKey: string | null): Promise<void> {
      return area.set({ resendApiKey: apiKey ?? '' });
    },

    async wasDraftSent(draftId: string): Promise<boolean> {
      return (await sentDraftIds()).includes(draftId);
    },

    async recordSentDraft(draftId: string): Promise<void> {
      const others = (await sentDraftIds()).filter((id) => id !== draftId);
      await area.set({ sentDraftIds: [...others, draftId].slice(-MAX_SENT_DRAFT_IDS) });
    },
  };
}

export type Store = ReturnType<typeof createStore>;
