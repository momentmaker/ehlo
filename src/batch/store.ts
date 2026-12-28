import type { KeyValueArea } from '../settings/store';
import { normalizeAgentSettings } from './agent-settings';
import type { AgentSettings } from './agent-settings';
import { sizeOf } from './checks';
import { isOver, MAX_BATCHES, UNSENT_FOR_MS, withoutText } from './record';
import type { BatchRecord } from './record';

export const BATCHES_KEY = 'batches';
export const AGENT_SETTINGS_KEY = 'agentSettings';
const USAGE_KEY = 'agentUsage';
const INSTANCE_KEY = 'agentInstance';
const FORGOTTEN_KEY = 'finishedBatchIds';
const MAX_FORGOTTEN = 1_000;

// Resend's day is a UTC day too.
function dayOf(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

// Chrome gives the extension 10 MB for everything it keeps, and a full store would also break
// the mail that is sent from Gmail. So the log is limited by its size too.
const MAX_LOG_BYTES = 1_000_000;

function kept(records: BatchRecord[]): BatchRecord[] {
  let room = MAX_BATCHES;
  let bytes = MAX_LOG_BYTES;
  return [...records]
    .sort((a, b) => b.changedAt - a.changedAt)
    .filter((record) => {
      if (!isOver(record)) return true;
      room -= 1;
      bytes -= sizeOf(record);
      return room >= 0 && bytes >= 0;
    });
}

export interface BatchStore {
  getSettings(): Promise<AgentSettings>;
  saveSettings(change: Partial<AgentSettings>): Promise<AgentSettings>;
  getBatches(): Promise<BatchRecord[]>;
  getBatch(id: string): Promise<BatchRecord | null>;
  saveBatch(record: BatchRecord): Promise<void>;
  // Whether a batch is over and no longer in the log.
  isForgotten(id: string): Promise<boolean>;
  expireBatches(now: number): Promise<void>;
  usedToday(now: number): Promise<number>;
  countRecipients(change: number, now: number): Promise<void>;
  // Tells two Chrome profiles apart for the command, and says nothing about either.
  getInstance(create: () => string): Promise<string>;
}

export function createBatchStore(area: KeyValueArea): BatchStore {
  let lastChange: Promise<unknown> = Promise.resolve();

  async function read(key: string): Promise<unknown> {
    return (await area.get([key]))[key];
  }

  async function readBatches(): Promise<BatchRecord[]> {
    const stored = await read(BATCHES_KEY);
    return Array.isArray(stored) ? (stored as BatchRecord[]) : [];
  }

  // A batch the log lets go of is still known by its ID, so that it is never taken for a new one.
  async function writeBatches(records: BatchRecord[]): Promise<void> {
    const left = kept(records);
    const dropped = records.filter((record) => !left.includes(record)).map(({ id }) => id);
    await area.set({
      [BATCHES_KEY]: left,
      ...(dropped.length === 0
        ? {}
        : { [FORGOTTEN_KEY]: [...(await forgotten()), ...dropped].slice(-MAX_FORGOTTEN) }),
    });
  }

  async function forgotten(): Promise<string[]> {
    const stored = await read(FORGOTTEN_KEY);
    return Array.isArray(stored) ? (stored as string[]) : [];
  }

  async function usedOn(now: number): Promise<number> {
    const stored = (await read(USAGE_KEY)) as { day?: unknown; used?: unknown } | undefined;
    return stored?.day === dayOf(now) && typeof stored.used === 'number' ? stored.used : 0;
  }

  return {
    async getSettings(): Promise<AgentSettings> {
      return normalizeAgentSettings(await read(AGENT_SETTINGS_KEY));
    },

    // One after the other: a change that read the settings before another was written would put
    // back what that one changed, such as the switch for sending without review.
    saveSettings(change: Partial<AgentSettings>): Promise<AgentSettings> {
      const saved = lastChange.then(async () => {
        const settings = normalizeAgentSettings({
          ...normalizeAgentSettings(await read(AGENT_SETTINGS_KEY)),
          ...change,
        });
        await area.set({ [AGENT_SETTINGS_KEY]: settings });
        return settings;
      });
      lastChange = saved.catch(() => undefined);
      return saved;
    },

    getBatches: readBatches,

    async getBatch(id: string): Promise<BatchRecord | null> {
      return (await readBatches()).find((record) => record.id === id) ?? null;
    },

    async saveBatch(record: BatchRecord): Promise<void> {
      const others = (await readBatches()).filter((other) => other.id !== record.id);
      const saved = isOver(record) ? withoutText(record) : record;
      await writeBatches([saved, ...others]);
    },

    async isForgotten(id: string): Promise<boolean> {
      return (await forgotten()).includes(id);
    },

    async expireBatches(now: number): Promise<void> {
      const records = await readBatches();
      const stale = (record: BatchRecord): boolean =>
        (record.state === 'review' || record.state === 'paused') &&
        now - record.changedAt > UNSENT_FOR_MS;
      if (!records.some(stale)) return;
      await writeBatches(
        records.map((record) =>
          stale(record)
            ? withoutText({ ...record, state: 'expired', note: 'Left for seven days.' })
            : record,
        ),
      );
    },

    usedToday: usedOn,

    async countRecipients(change: number, now: number): Promise<void> {
      const used = Math.max(0, (await usedOn(now)) + change);
      await area.set({ [USAGE_KEY]: { day: dayOf(now), used } });
    },

    async getInstance(create: () => string): Promise<string> {
      const stored = await read(INSTANCE_KEY);
      if (typeof stored === 'string' && /^[0-9a-f]{8}$/.test(stored)) return stored;
      const instance = create();
      await area.set({ [INSTANCE_KEY]: instance });
      return instance;
    },
  };
}
