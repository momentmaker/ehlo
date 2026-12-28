import { describe, expect, it } from 'vitest';
import { memoryArea } from '../testing/memory-area';
import { MAX_BATCHES, newRecord, UNSENT_FOR_MS } from './record';
import type { BatchRecord } from './record';
import { createBatchStore } from './store';

function record(n: number, overrides: Partial<BatchRecord> = {}): BatchRecord {
  const id = `3f0c1d3e-1111-4222-8333-${String(n).padStart(12, '0')}`;
  const message = {
    id: 'm1',
    from: 'me@example.com',
    to: [{ name: '', address: 'grace@example.org' }],
    subject: 'Hello',
    body: 'Private words',
  };
  return {
    ...newRecord({ id, name: `b${n}`, agent: 'Claude', messages: [message] }, n),
    ...overrides,
  };
}

describe('the batch store', () => {
  it('drops the text of a batch when it is over, and keeps who it went to', async () => {
    const store = createBatchStore(memoryArea());
    await store.saveBatch(record(1));
    expect((await store.getBatch(record(1).id))?.messages[0]?.body).toBe('Private words');
    await store.saveBatch(record(1, { state: 'done' }));
    const logged = await store.getBatch(record(1).id);
    expect(JSON.stringify(logged)).not.toContain('Private words');
    expect(logged?.messages[0]?.to[0]?.address).toBe('grace@example.org');
  });

  it('forgets the oldest finished batches, never one that is still going', async () => {
    const store = createBatchStore(memoryArea());
    await store.saveBatch(record(0, { state: 'paused' }));
    for (let n = 1; n <= MAX_BATCHES + 2; n += 1) {
      await store.saveBatch(record(n, { state: 'done' }));
    }
    const names = (await store.getBatches()).map((batch) => batch.name);
    expect(names).toHaveLength(MAX_BATCHES + 1);
    expect(names).toContain('b0');
    expect(names).not.toContain('b1');
  });

  it('lets a batch nobody answered go after seven days', async () => {
    const store = createBatchStore(memoryArea());
    await store.saveBatch(record(1));
    await store.saveBatch(record(2, { state: 'sending' }));
    await store.expireBatches(1 + UNSENT_FOR_MS);
    expect((await store.getBatch(record(1).id))?.state).toBe('review');
    await store.expireBatches(3 + UNSENT_FOR_MS);
    const left = await store.getBatch(record(1).id);
    expect(left?.state).toBe('expired');
    expect(left?.messages[0]?.body).toBe('');
    expect((await store.getBatch(record(2).id))?.state).toBe('sending');
  });

  it('counts recipients by UTC day and starts again at midnight', async () => {
    const store = createBatchStore(memoryArea());
    const evening = Date.UTC(2027, 0, 5, 23, 59);
    await store.countRecipients(4, evening);
    await store.countRecipients(-1, evening);
    expect(await store.usedToday(evening)).toBe(3);
    expect(await store.usedToday(evening + 120_000)).toBe(0);
  });

  it('changes one agent setting and leaves the others', async () => {
    const store = createBatchStore(memoryArea());
    await store.saveSettings({ enabled: true, identityIds: ['i1'] });
    await store.saveSettings({ pauseSeconds: 60 });
    expect(await store.getSettings()).toMatchObject({
      enabled: true,
      identityIds: ['i1'],
      pauseSeconds: 60,
    });
  });

  it('does not lose one of two changes made at the same moment', async () => {
    const store = createBatchStore(memoryArea());
    await store.saveSettings({ enabled: true, terminalUntil: 5 });
    await Promise.all([
      store.saveSettings({ pauseSeconds: 60 }),
      store.saveSettings({ terminalUntil: null }),
      store.saveSettings({ dailyLimit: 9 }),
    ]);
    expect(await store.getSettings()).toMatchObject({
      pauseSeconds: 60,
      terminalUntil: null,
      dailyLimit: 9,
    });
  });

  it('keeps the log small whatever is in it', async () => {
    const store = createBatchStore(memoryArea());
    const long = record(1).messages.map((message) => ({
      ...message,
      subject: 'x'.repeat(400_000),
    }));
    for (let n = 1; n <= 9; n += 1) {
      await store.saveBatch(record(n, { state: 'done', messages: long }));
    }
    const kept = await store.getBatches();
    expect(JSON.stringify(kept).length).toBeLessThan(1_500_000);
    expect(kept[0]?.name).toBe('b9');
  });

  it('keeps the name it gave this browser', async () => {
    const store = createBatchStore(memoryArea());
    expect(await store.getInstance(() => 'ab12cd34')).toBe('ab12cd34');
    expect(await store.getInstance(() => 'ffffffff')).toBe('ab12cd34');
  });
});
