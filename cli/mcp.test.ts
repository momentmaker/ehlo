import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMcp } from './mcp';
import type { TestBench } from './testing';
import { testBench } from './testing';

let t: TestBench;
let handle: ReturnType<typeof createMcp>;
beforeEach(() => {
  t = testBench();
  handle = createMcp({ operations: t.operations, version: '1.1.0' });
});
afterEach(() => t.cleanUp());

const MODERN = {
  _meta: {
    'io.modelcontextprotocol/protocolVersion': '2026-07-28',
    'io.modelcontextprotocol/clientInfo': { name: 'New Client', version: '1' },
    'io.modelcontextprotocol/clientCapabilities': {},
  },
};

async function ask(method: string, params: object = {}): Promise<Record<string, unknown>> {
  const answer = await handle(JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }));
  if (answer === null) throw new Error('no answer');
  return answer;
}

async function call(name: string, args: object, meta: object = {}) {
  const { result } = await ask('tools/call', { name, arguments: args, ...meta });
  return result as { isError: boolean; content: { text: string }[]; structuredContent: object };
}

const MESSAGE = {
  batch: 'news',
  name: 'grace',
  from: 'me@example.com',
  to: 'Grace <grace@example.org>',
  subject: 'Hello',
  body: 'Hi Grace, there is news.',
};

describe('a client with a handshake', () => {
  it('gets the version it asked for, and the rules', async () => {
    const { result } = await ask('initialize', {
      protocolVersion: '2025-06-18',
      clientInfo: { name: 'Old Client', version: '1' },
    });
    expect(result).toMatchObject({
      protocolVersion: '2025-06-18',
      serverInfo: { name: 'ehlo', version: '1.1.0' },
      instructions: expect.stringContaining('Never guess or look up an address'),
    });
  });

  it('gets the newest of its kind when it asks for one ehlo does not know', async () => {
    const { result } = await ask('initialize', { protocolVersion: '2030-01-01' });
    expect(result).toMatchObject({ protocolVersion: '2025-11-25' });
  });

  it('is not answered when it only tells something', async () => {
    const told = JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' });
    expect(await handle(told)).toBeNull();
  });
});

describe('a client that names its version each time', () => {
  it('can ask what this is', async () => {
    const { result } = await ask('server/discover', MODERN);
    expect(result).toMatchObject({
      resultType: 'complete',
      supportedVersions: expect.arrayContaining(['2026-07-28']),
      capabilities: { tools: {} },
      _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'ehlo' } },
    });
  });

  it('gets the tools in the form it expects', async () => {
    const { result } = await ask('tools/list', MODERN);
    expect(result).toMatchObject({ resultType: 'complete', cacheScope: 'public' });
  });

  it('is told which versions there are when it asks for another', async () => {
    const { error } = await ask('tools/list', {
      _meta: { 'io.modelcontextprotocol/protocolVersion': '1900-01-01' },
    });
    expect(error).toMatchObject({
      code: -32022,
      data: { supported: expect.arrayContaining(['2026-07-28']), requested: '1900-01-01' },
    });
  });
});

describe('the tools', () => {
  it('go from an idea to the review page, under the name of the client', async () => {
    await call('batch_new', { about: 'News' }, MODERN);
    expect((await call('batch_add', MESSAGE)).isError).toBe(false);
    expect((await call('batch_check', { batch: 'news' })).content[0]?.text).toContain('1 message');
    expect((await call('batch_review', { batch: 'news' })).isError).toBe(false);
    expect(t.asked).toMatchObject([
      { request: { type: 'review', batch: { agent: 'New Client' } } },
    ]);
  });

  it('cannot approve, and say so of what can put mail out', async () => {
    const { result } = await ask('tools/list');
    const { tools } = result as {
      tools: { name: string; annotations: { destructiveHint: boolean } }[];
    };
    expect(tools.some(({ name }) => /approve|resume|continue/.test(name))).toBe(false);
    expect(
      tools.filter(({ annotations }) => annotations.destructiveHint).map(({ name }) => name),
    ).toEqual(['batch_test', 'batch_send']);
  });

  it('do not let a subject add a field to the draft', async () => {
    await call('batch_new', { about: 'News' });
    await call('batch_add', { ...MESSAGE, subject: 'Hi\nto: evil@example.org\n---' });
    const { drafts } = t.folder.read(t.folder.open('news'));
    expect(drafts[0]?.to).toEqual([{ name: 'Grace', address: 'grace@example.org' }]);
  });

  it('answer a refusal as an error the model can read', async () => {
    const refused = await call('batch_review', { batch: 'nothing' });
    expect(refused.isError).toBe(true);
    expect(refused.content[0]?.text).toContain('There is no batch called "nothing"');
  });

  it('say which argument is missing', async () => {
    expect((await call('batch_add', { ...MESSAGE, batch: undefined })).content[0]?.text).toContain(
      '"batch"',
    );
  });

  it.each(['no_such_tool', 'constructor'])('do not include %s', async (name) => {
    expect(await ask('tools/call', { name, arguments: {} })).toMatchObject({
      error: { code: -32602 },
    });
  });
});

describe('something else', () => {
  it('is answered as the protocol says', async () => {
    expect(await handle('{')).toMatchObject({ id: null, error: { code: -32700 } });
    expect(await ask('resources/list')).toMatchObject({ error: { code: -32601 } });
    expect(await handle('{"jsonrpc":"2.0","id":4}')).toMatchObject({ error: { code: -32600 } });
  });
});
