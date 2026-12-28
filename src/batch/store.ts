import type { KeyValueArea } from '../settings/store';
import { normalizeAgentSettings } from './agent-settings';
import type { AgentSettings } from './agent-settings';
import { isOver, MAX_BATCHES, UNSENT_FOR_MS, withoutText } from './record';
import type { BatchRecord } from './record';

export const BATCHES_KEY = 'batches';
export const AGENT_SETTINGS_KEY = 'agentSettings';
const USAGE_KEY = 'agentUsage';
const INSTANCE_KEY = 'agentInstance';

// Resend's day is a UTC day too.
function dayOf(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

function kept(records: BatchRecord[]): BatchRecord[] {
  let room = MAX_BATCHES;
  return [...records]
    .sort((a, b) => b.changedAt - a.changedAt)
    .filter((record) => !isOver(record) || room-- > 0);
}

export function createBatchStore(area: KeyValueArea) {
  async function read(key: string): Promise<unknown> {
    return (await area.get([key]))[key];
  }

  async function readBatches(): Promise<BatchRecord[]> {
    const stored = await read(BATCHES_KEY);
    return Array.isArray(stored) ? (stored as BatchRecord[]) : [];
  }

  async function usedOn(now: number): Promise<number> {
    const stored = (await read(USAGE_KEY)) as { day?: unknown; used?: unknown } | undefined;
    return stored?.day === dayOf(now) && typeof stored.used === 'number' ? stored.used : 0;
  }

  return {
    async getSettings(): Promise<AgentSettings> {
      return normalizeAgentSettings(await read(AGENT_SETTINGS_KEY));
    },

    async saveSettings(change: Partial<AgentSettings>): Promise<AgentSettings> {
      const settings = normalizeAgentSettings({
        ...normalizeAgentSettings(await read(AGENT_SETTINGS_KEY)),
        ...change,
      });
      await area.set({ [AGENT_SETTINGS_KEY]: settings });
      return settings;
    },

    getBatches: readBatches,

    async getBatch(id: string): Promise<BatchRecord | null> {
      return (await readBatches()).find((record) => record.id === id) ?? null;
    },

    async saveBatch(record: BatchRecord): Promise<void> {
      const others = (await readBatches()).filter((other) => other.id !== record.id);
      const saved = isOver(record) ? withoutText(record) : record;
      await area.set({ [BATCHES_KEY]: kept([saved, ...others]) });
    },

    async expireBatches(now: number): Promise<void> {
      const records = await readBatches();
      const stale = (record: BatchRecord): boolean =>
        (record.state === 'review' || record.state === 'paused') &&
        now - record.changedAt > UNSENT_FOR_MS;
      if (!records.some(stale)) return;
      await area.set({
        [BATCHES_KEY]: kept(
          records.map((record) =>
            stale(record)
              ? withoutText({ ...record, state: 'expired', note: 'Left for seven days.' })
              : record,
          ),
        ),
      });
    },

    usedToday: usedOn,

    async countRecipients(change: number, now: number): Promise<void> {
      const used = Math.max(0, (await usedOn(now)) + change);
      await area.set({ [USAGE_KEY]: { day: dayOf(now), used } });
    },

    // Tells two Chrome profiles apart for the command, and says nothing about either.
    async getInstance(create: () => string): Promise<string> {
      const stored = await read(INSTANCE_KEY);
      if (typeof stored === 'string' && /^[0-9a-f]{8}$/.test(stored)) return stored;
      const instance = create();
      await area.set({ [INSTANCE_KEY]: instance });
      return instance;
    },
  };
}

export type BatchStore = ReturnType<typeof createBatchStore>;
