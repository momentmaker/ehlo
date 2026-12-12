import type { Identity, Settings } from '../types';
import { normalizeSettings } from './schema';

export interface KeyValueArea {
  get(keys: string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export const MAX_SENT_DRAFT_IDS = 50;
export const MAX_REMEMBERED_FROM = 50;

type FromChoice = [draftId: string, address: string];

export function createStore(area: KeyValueArea) {
  async function read(key: string): Promise<unknown> {
    return (await area.get([key]))[key];
  }

  async function sentDraftIds(): Promise<string[]> {
    const stored = await read('sentDraftIds');
    return Array.isArray(stored) ? (stored as string[]) : [];
  }

  async function fromChoices(): Promise<FromChoice[]> {
    const stored = await read('fromByDraft');
    return Array.isArray(stored) ? (stored as FromChoice[]) : [];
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

    async recallFrom(draftId: string): Promise<string | null> {
      const choice = (await fromChoices()).find(([id]) => id === draftId);
      return choice ? choice[1] : null;
    },

    async rememberFrom(draftId: string, address: string): Promise<void> {
      const others = (await fromChoices()).filter(([id]) => id !== draftId);
      const kept: FromChoice[] = [...others, [draftId, address]];
      await area.set({ fromByDraft: kept.slice(-MAX_REMEMBERED_FROM) });
    },
  };
}

export type Store = ReturnType<typeof createStore>;
