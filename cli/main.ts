import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import type { BatchState } from '../src/batch/record';
import { AGENT_GUIDE } from './guide';
import type { Operations, Outcome } from './operations';
import { SetupError } from './setup';

export interface MainDeps {
  operations: Operations;
  version: string;
  // What the agent is called when it does not say.
  agent: string;
  setUp(extensionId: string | undefined): string[];
  takeDown(): string[];
  readFile(path: string): string;
  readInput(): Promise<string>;
  out(text: string): void;
  err(text: string): void;
  rest(ms: number): Promise<void>;
}

export const EXIT = { ok: 0, refused: 1, usage: 2, unreachable: 3 } as const;

const POLL_MS = 2_000;
const WORTH_WAITING: ReadonlySet<BatchState> = new Set(['review', 'sending']);

export const HELP = `ehlo: write mail from your own address, approve it in the browser.

  ehlo setup [--extension <id>]     connect this command to Chrome, once
  ehlo setup --remove               undo that
  ehlo addresses                    the addresses it may write from

  ehlo batch new <name> [--as <agent>]
  ehlo batch add <batch> <file>...  one file for each message; - reads one from
                                    standard input, with --name <name>
  ehlo batch remove <batch> <draft>
  ehlo batch list
  ehlo batch check <batch>          what would go wrong
  ehlo batch test <batch>           send every message to yourself
  ehlo batch review <batch>         open the review page in the browser
  ehlo batch send <batch>           send without review, if ehlo's options allow it
  ehlo batch status <batch>         sent, waiting, failed, skipped
  ehlo batch stop <batch>

  ehlo guide                        the rules, written for an agent
  ehlo mcp                          the same commands, as an MCP server

  --json   answer with data          --wait   wait until the batch is finished
  --help   this text                 --version

Guide: https://ehlo.orchurate.com/guide/agents/
`;

class UsageError extends Error {}

function need(value: string | undefined, what: string): string {
  if (value === undefined || value.trim() === '') throw new UsageError(`Missing: ${what}.`);
  return value;
}

function noMore(rest: string[]): void {
  if (rest.length > 0) throw new UsageError(`Not understood: ${rest.join(' ')}`);
}

function read(argv: string[]) {
  try {
    return parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        json: { type: 'boolean', default: false },
        wait: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
        version: { type: 'boolean', short: 'v', default: false },
        remove: { type: 'boolean', default: false },
        extension: { type: 'string' },
        as: { type: 'string' },
        name: { type: 'string' },
      },
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}

export async function main(argv: string[], deps: MainDeps): Promise<number> {
  const { operations } = deps;
  const json = argv.includes('--json');

  function report(outcome: Outcome): number {
    if (json) {
      const { ok, text } = outcome;
      const said = ok ? {} : { error: text, code: outcome.code };
      deps.out(`${JSON.stringify({ ok, ...said, ...outcome.data }, null, 2)}\n`);
    } else if (outcome.ok) {
      deps.out(`${outcome.text}\n`);
    } else {
      deps.err(`${outcome.text}\n`);
    }
    return outcome.ok ? EXIT.ok : EXIT[outcome.code];
  }

  async function untilOver(ref: string): Promise<Outcome> {
    for (;;) {
      const outcome = await operations.status(ref);
      if (!outcome.ok || !WORTH_WAITING.has(outcome.data.state as BatchState)) return outcome;
      await deps.rest(POLL_MS);
    }
  }

  async function batch(
    action: string | undefined,
    args: string[],
    values: ReturnType<typeof read>['values'],
  ): Promise<number> {
    if (action === 'list') {
      noMore(args);
      return report(await operations.list());
    }
    const [first, ...rest] = args;
    if (action === 'new') {
      noMore(rest);
      const name = need(first, 'what the batch is about');
      return report(await operations.create(name, values.as ?? deps.agent));
    }

    const ref = need(first, 'the name of the batch');
    switch (action) {
      case 'add': {
        need(rest[0], 'the file of a draft');
        if (rest.includes('-') && rest.length > 1) {
          throw new UsageError('Standard input holds one draft. Add files in another command.');
        }
        const files =
          rest[0] === '-'
            ? [
                {
                  name: need(values.name, '--name, for a draft from standard input'),
                  text: await deps.readInput(),
                },
              ]
            : rest.map((path) => ({ name: basename(path), text: deps.readFile(path) }));
        return report(await operations.add(ref, files));
      }
      case 'remove': {
        const [draft, ...more] = rest;
        noMore(more);
        return report(await operations.remove(ref, need(draft, 'the name of the draft')));
      }
      case 'check':
      case 'test':
      case 'stop':
        noMore(rest);
        return report(await operations[action](ref));
      case 'review':
      case 'send': {
        noMore(rest);
        const outcome = await operations[action](ref);
        if (!outcome.ok || !values.wait) return report(outcome);
        if (!json) deps.err(`${outcome.text}\n`);
        return report(await untilOver(ref));
      }
      case 'status':
        noMore(rest);
        return report(await (values.wait ? untilOver(ref) : operations.status(ref)));
      default:
        throw new UsageError(`There is no "ehlo batch ${action ?? ''}".`);
    }
  }

  try {
    const { values, positionals } = read(argv);
    const [command, ...rest] = positionals;
    if (values.version) {
      deps.out(`${deps.version}\n`);
      return EXIT.ok;
    }
    if (values.help || command === undefined) {
      deps.out(HELP);
      return values.help ? EXIT.ok : EXIT.usage;
    }
    switch (command) {
      case 'setup': {
        noMore(rest);
        const paths = values.remove ? deps.takeDown() : deps.setUp(values.extension);
        const text = values.remove
          ? 'Chrome can no longer start the ehlo command. Your batches are still there.'
          : 'Chrome can now start the ehlo command. Next, turn on Agents in ehlo’s options.';
        return report({ ok: true, text, data: { paths } });
      }
      case 'addresses':
        noMore(rest);
        return report(await operations.addresses());
      case 'guide':
        noMore(rest);
        deps.out(AGENT_GUIDE);
        return EXIT.ok;
      case 'batch':
        return await batch(rest[0], rest.slice(1), values);
      default:
        throw new UsageError(`There is no "ehlo ${command}".`);
    }
  } catch (error) {
    if (error instanceof SetupError) {
      return report({ ok: false, code: 'refused', text: error.message });
    }
    if (error instanceof UsageError || (error as NodeJS.ErrnoException).code === 'ENOENT') {
      const { message } = error as Error;
      if (json) deps.out(`${JSON.stringify({ ok: false, code: 'usage', error: message })}\n`);
      else deps.err(`${message}\nSee: ehlo --help\n`);
      return EXIT.usage;
    }
    // Such as a folder a sandbox does not let the command write to.
    if (error instanceof Error && 'code' in error) {
      return report({ ok: false, code: 'refused', text: error.message });
    }
    throw error;
  }
}
