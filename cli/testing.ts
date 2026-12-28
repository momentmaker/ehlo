import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressesValue, AgentReply, AgentRequest } from '../src/batch/bridge';
import { newRecord, viewOf } from '../src/batch/record';
import type { BatchState } from '../src/batch/record';
import { NotReachable } from './browser';
import type { Browser } from './browser';
import { createFolder } from './folder';
import type { Folder } from './folder';
import { createOperations } from './operations';
import type { Operations } from './operations';

export const INFO: AddressesValue = {
  addresses: [{ address: 'me@example.com', name: 'Me Example' }],
  copies: true,
  leftToday: 80,
  dailyLimit: 80,
  pauseSeconds: 30,
  terminal: false,
};

export const DRAFT = `---
from: me@example.com
to: Grace <grace@example.org>
subject: Hello
---

Hi Grace, the compiler course has a date.
`;

// The command with a folder of its own and a browser that answers as told.
export interface TestBench {
  batches: string;
  asked: { instance: string; request: AgentRequest }[];
  control: {
    reachable: boolean;
    info: AddressesValue;
    instance: string;
    refusal: string | null;
    states: BatchState[];
    opened: boolean;
  };
  folder: Folder;
  operations: Operations;
  cleanUp(): void;
}

export function testBench(): TestBench {
  const batches = join(mkdtempSync(join(tmpdir(), 'ehlo-')), 'batches');
  const asked: TestBench['asked'] = [];
  const control: TestBench['control'] = {
    reachable: true,
    info: INFO,
    instance: 'aaaaaaaa',
    refusal: null,
    states: [],
    opened: true,
  };
  const browser: Browser = {
    choose: async () => {
      if (!control.reachable) throw new NotReachable();
      return { instance: control.instance, info: control.info };
    },
    ask: async (instance, request): Promise<AgentReply> => {
      if (!control.reachable) throw new NotReachable();
      asked.push({ instance, request });
      if (control.refusal !== null) return { ok: false, error: control.refusal };
      if (request.type === 'test') return { ok: true, value: { sent: 1, to: ['me@gmail.com'] } };
      const batch =
        'batch' in request
          ? request.batch
          : { id: 'id' in request ? request.id : '', name: 'b', agent: '', messages: [] };
      const state = control.states.shift() ?? 'review';
      return { ok: true, value: { ...viewOf(newRecord(batch, 0)), state, opened: control.opened } };
    },
  };
  let ids = 0;
  const folder = createFolder(batches);
  const operations = createOperations({
    folder,
    browser,
    now: () => new Date(Date.UTC(2027, 0, 5, 12, 0, ids)),
    newId: () => `3f0c1d3e-1111-4222-8333-${String((ids += 1)).padStart(12, '0')}`,
  });
  const cleanUp = (): void => rmSync(join(batches, '..'), { recursive: true, force: true });
  return { batches, asked, control, folder, operations, cleanUp };
}
