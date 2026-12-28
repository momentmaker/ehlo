import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { formatDraftFile, parseContacts } from '../src/batch/draft-file';
import { AGENT_GUIDE } from './guide';
import type { Operations, Outcome } from './operations';

// The Model Context Protocol over standard input and output. Two kinds of client exist: those
// that begin with `initialize`, and since 2026-07-28 those that name their version in every
// request. Both get the same tools.
const CURRENT = '2026-07-28';
const WITH_HANDSHAKE = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const VERSION_KEY = 'io.modelcontextprotocol/protocolVersion';
const CLIENT_KEY = 'io.modelcontextprotocol/clientInfo';
const SERVER_KEY = 'io.modelcontextprotocol/serverInfo';
const NAME = 'ehlo';

const ERRORS = {
  unreadable: -32700,
  invalid: -32600,
  unknownMethod: -32601,
  invalidParams: -32602,
  internal: -32603,
  unsupportedVersion: -32022,
};

type Fields = Record<string, unknown>;

interface Tool {
  description: string;
  // Each argument with what it is for. All are needed.
  args: Record<string, string>;
  // Whether it can put mail out, so a client may ask its person first.
  sends?: true;
  readOnly?: true;
  run(args: Record<string, string>, agent: string): Promise<Outcome>;
}

const BATCH = { batch: 'The name batch_new gave the batch.' };

function toolsFor(operations: Operations): Record<string, Tool> {
  return {
    addresses: {
      description:
        "Lists the addresses you may write from and how many recipients are left of today's limit.",
      args: {},
      readOnly: true,
      run: () => operations.addresses(),
    },
    batch_new: {
      description: 'Starts a batch of messages with one purpose. Returns its name.',
      args: { about: 'What the batch is about, in a few words. The person sees this.' },
      run: ({ about = '' }, agent) => operations.create(about, agent),
    },
    batch_add: {
      description:
        'Adds one message to a batch, or replaces the one of the same name. Do not write a signature: ehlo adds the person’s own.',
      args: {
        ...BATCH,
        name: 'A short name for this draft, such as the name of the recipient.',
        from: 'One of the addresses that the addresses tool lists.',
        to: 'At most three recipients the person has given you: Grace Hopper <grace@example.org>, ada@example.org',
        subject: 'The subject.',
        body: 'The message in simple Markdown: paragraphs, emphasis, lists, links.',
      },
      run: async ({ batch = '', name = '', from = '', to = '', subject = '', body = '' }) => {
        const contacts = parseContacts(to);
        if (contacts === null) {
          return {
            ok: false,
            code: 'refused',
            text: `to is not an address ehlo can read: "${to}"`,
          };
        }
        const text = formatDraftFile({ from, to: contacts, subject, body });
        return operations.add(batch, [{ name, text }]);
      },
    },
    batch_remove: {
      description: 'Takes one message out of a batch that has not been approved.',
      args: { ...BATCH, name: 'The name of the draft.' },
      run: ({ batch = '', name = '' }) => operations.remove(batch, name),
    },
    batch_check: {
      description: 'Says what is wrong with a batch. Fix every error before asking for review.',
      args: BATCH,
      readOnly: true,
      run: ({ batch = '' }) => operations.check(batch),
    },
    batch_test: {
      description:
        "Sends every message to the person's own mailbox and to nobody else. Counts against the daily limit.",
      args: BATCH,
      sends: true,
      run: ({ batch = '' }) => operations.test(batch),
    },
    batch_review: {
      description:
        "Opens the review page in the person's browser. Nothing is sent until they approve it there. This is the way to send.",
      args: BATCH,
      run: ({ batch = '' }) => operations.review(batch),
    },
    batch_send: {
      description:
        'Sends without review. Works only while the person allows it in the options. Use it only when they have told you to send without review.',
      args: BATCH,
      sends: true,
      run: ({ batch = '' }) => operations.send(batch),
    },
    batch_status: {
      description: 'Says what became of each message of a batch.',
      args: BATCH,
      readOnly: true,
      run: ({ batch = '' }) => operations.status(batch),
    },
    batch_stop: {
      description: 'Stops a batch. Only the person can go on with it.',
      args: BATCH,
      run: ({ batch = '' }) => operations.stop(batch),
    },
  };
}

function listed([name, tool]: [string, Tool]): Fields {
  return {
    name,
    description: tool.description,
    inputSchema: {
      type: 'object',
      properties: Object.fromEntries(
        Object.entries(tool.args).map(([arg, description]) => [
          arg,
          { type: 'string', description },
        ]),
      ),
      required: Object.keys(tool.args),
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: tool.readOnly === true,
      destructiveHint: tool.sends === true,
      openWorldHint: tool.sends === true,
    },
  };
}

function fieldsOf(value: unknown): Fields {
  return typeof value === 'object' && value !== null ? (value as Fields) : {};
}

class RpcError extends Error {
  constructor(
    readonly code: number,
    message: string,
    readonly data?: Fields,
  ) {
    super(message);
  }
}

// Answers one line. Null for a notification, which is never answered.
export type McpHandler = (line: string) => Promise<Fields | null>;

export function createMcp(input: { operations: Operations; version: string }): McpHandler {
  const tools = toolsFor(input.operations);
  const serverInfo = { name: NAME, version: input.version };
  let client = '';

  async function call(params: Fields): Promise<Fields> {
    const name = String(params.name);
    const tool = Object.hasOwn(tools, name) ? tools[name] : undefined;
    if (!tool) throw new RpcError(ERRORS.invalidParams, `Unknown tool: ${name}`);
    const given = fieldsOf(params.arguments);
    const wrong = Object.keys(tool.args).find((arg) => typeof given[arg] !== 'string');
    if (wrong !== undefined) {
      return { content: [{ type: 'text', text: `"${wrong}" has to be a text.` }], isError: true };
    }
    const outcome = await tool.run(given as Record<string, string>, client || 'An MCP client');
    return {
      content: [{ type: 'text', text: outcome.text }],
      structuredContent: { ok: outcome.ok, ...outcome.data },
      isError: !outcome.ok,
    };
  }

  async function answer(method: string, params: Fields): Promise<Fields> {
    const meta = fieldsOf(params._meta);
    const version = meta[VERSION_KEY];
    const modern = version !== undefined || method === 'server/discover';
    if (version !== undefined && version !== CURRENT) {
      throw new RpcError(ERRORS.unsupportedVersion, 'Unsupported protocol version', {
        supported: [CURRENT, ...WITH_HANDSHAKE],
        requested: version,
      });
    }
    const named = fieldsOf(method === 'initialize' ? params.clientInfo : meta[CLIENT_KEY]).name;
    if (typeof named === 'string') client = named;

    const complete = (result: Fields): Fields =>
      modern ? { resultType: 'complete', ...result, _meta: { [SERVER_KEY]: serverInfo } } : result;
    const lasting = modern ? { ttlMs: 3_600_000, cacheScope: 'public' } : {};

    switch (method) {
      case 'initialize': {
        const asked = String(params.protocolVersion);
        return {
          protocolVersion: WITH_HANDSHAKE.includes(asked) ? asked : WITH_HANDSHAKE[0],
          capabilities: { tools: {} },
          serverInfo,
          instructions: AGENT_GUIDE,
        };
      }
      case 'server/discover':
        return complete({
          supportedVersions: [CURRENT, ...WITH_HANDSHAKE],
          capabilities: { tools: {} },
          instructions: AGENT_GUIDE,
          ...lasting,
        });
      case 'ping':
        return complete({});
      case 'tools/list':
        return complete({ tools: Object.entries(tools).map(listed), ...lasting });
      case 'tools/call':
        return complete(await call(params));
      default:
        throw new RpcError(ERRORS.unknownMethod, `Unknown method: ${method}`);
    }
  }

  return async function handle(line: string): Promise<Fields | null> {
    let message: Fields;
    try {
      message = fieldsOf(JSON.parse(line));
    } catch {
      return {
        jsonrpc: '2.0',
        id: null,
        error: { code: ERRORS.unreadable, message: 'This is not JSON.' },
      };
    }
    const { id, method } = message;
    if (id === undefined) return null;
    try {
      if (typeof method !== 'string') throw new RpcError(ERRORS.invalid, 'There is no method.');
      return { jsonrpc: '2.0', id, result: await answer(method, fieldsOf(message.params)) };
    } catch (error) {
      const known = error instanceof RpcError;
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: known ? error.code : ERRORS.internal,
          message: error instanceof Error ? error.message : String(error),
          ...(known && error.data ? { data: error.data } : {}),
        },
      };
    }
  };
}

export function serveMcp(input: {
  operations: Operations;
  version: string;
  input: Readable;
  output: Writable;
}): void {
  const handle = createMcp(input);
  createInterface({ input: input.input }).on('line', (line) => {
    if (line.trim() === '') return;
    void handle(line).then((answer) => {
      if (answer !== null) input.output.write(`${JSON.stringify(answer)}\n`);
    });
  });
}
