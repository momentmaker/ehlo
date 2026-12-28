import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { setTimeout as rest } from 'node:timers/promises';
import { createBrowser } from './browser';
import { createFolder } from './folder';
import { runHost } from './host';
import { main } from './main';
import { serveMcp } from './mcp';
import { createOperations } from './operations';
import { pathsIn } from './paths';
import { setUp, takeDown } from './setup';

// Filled in by the build.
declare const EHLO_VERSION: string;

const { argv, env, platform, stdin, stdout, stderr } = process;
const paths = pathsIn(env);
const operations = createOperations({
  folder: createFolder(paths.batches),
  browser: createBrowser(paths.run),
  now: () => new Date(),
  newId: randomUUID,
});

async function readInput(): Promise<string> {
  const parts: Buffer[] = [];
  for await (const part of stdin) parts.push(part as Buffer);
  return Buffer.concat(parts).toString('utf8');
}

const [command] = argv.slice(2);
if (command === 'host') {
  runHost({
    input: stdin,
    output: stdout,
    run: paths.run,
    version: EHLO_VERSION,
    onEnd: () => process.exit(0),
  });
} else if (command === 'mcp') {
  serveMcp({ operations, version: EHLO_VERSION, input: stdin, output: stdout });
} else {
  const setup = { platform, userHome: homedir(), paths };
  process.exitCode = await main(argv.slice(2), {
    operations,
    version: EHLO_VERSION,
    agent: env.EHLO_AGENT ?? 'The command line',
    setUp: (extensionId) =>
      setUp({
        ...setup,
        script: argv[1] ?? '',
        node: process.execPath,
        searchPath: env.PATH ?? '',
        extensionId,
        ehloHome: env.EHLO_HOME,
      }),
    takeDown: () => takeDown(setup),
    readFile: (path) => readFileSync(path, 'utf8'),
    readInput,
    out: (text) => void stdout.write(text),
    err: (text) => void stderr.write(text),
    rest,
  });
}
