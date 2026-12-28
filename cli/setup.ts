import { chmodSync, existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join, sep } from 'node:path';
import { HOST_NAME, STORE_EXTENSION_ID } from '../src/batch/bridge';
import type { Paths } from './paths';

export class SetupError extends Error {}

export interface SetupInput {
  platform: NodeJS.Platform;
  userHome: string;
  paths: Paths;
  // The program itself, as it was started.
  script: string;
  node: string;
  searchPath: string;
  // The ID of a copy of ehlo that is not the store's.
  extensionId: string | undefined;
  // Set when the person keeps ehlo's folder somewhere else.
  ehloHome: string | undefined;
}

// Where each browser looks for programs it may start. Chrome is always set up, and the others
// when they are there.
const BROWSERS: Partial<Record<NodeJS.Platform, string[]>> = {
  darwin: [
    'Library/Application Support/Google/Chrome',
    'Library/Application Support/Google/ChromeForTesting',
    'Library/Application Support/Chromium',
  ],
  linux: ['.config/google-chrome', '.config/google-chrome-for-testing', '.config/chromium'],
};

// What macOS allows for the name of a socket. Linux allows a little more.
const MOST_SOCKET_BYTES = 103;

function manifestPaths(platform: NodeJS.Platform, userHome: string): string[] {
  const browsers = BROWSERS[platform];
  if (browsers === undefined) {
    throw new SetupError('The ehlo command works on macOS and Linux so far.');
  }
  return browsers
    .map((folder) => join(userHome, folder))
    .filter((folder, index) => index === 0 || existsSync(folder))
    .map((folder) => join(folder, 'NativeMessagingHosts', `${HOST_NAME}.json`));
}

// fnm links Node into a folder that is gone when the shell is closed.
const FOR_ONE_SHELL = /fnm_multishells/;

// Chrome starts the program without the person's PATH, so it needs the whole path of Node. The
// one on PATH is preferred to the running one: a package manager keeps it in place when it
// updates Node, where the real path has a version number in it.
function lastingNode(node: string, searchPath: string): string {
  const real = realpathSync(node);
  const stable = searchPath
    .split(delimiter)
    .filter((folder) => folder.startsWith(sep) && !FOR_ONE_SHELL.test(folder))
    .map((folder) => join(folder, 'node'))
    .find((candidate) => existsSync(candidate) && realpathSync(candidate) === real);
  return stable ?? real;
}

function quoted(text: string): string {
  return `'${text.replaceAll("'", "'\\''")}'`;
}

export function setUp(input: SetupInput): string[] {
  const { paths, extensionId } = input;
  if (extensionId !== undefined && !/^[a-p]{32}$/.test(extensionId)) {
    throw new SetupError(`"${extensionId}" is not the ID of an extension.`);
  }
  const script = realpathSync(input.script);
  if (script.includes(`${sep}_npx${sep}`)) {
    throw new SetupError(
      'npx keeps this copy only for a while, and Chrome needs one that stays. Install it first: npm install -g ehlo-cli',
    );
  }
  const manifests = manifestPaths(input.platform, input.userHome);
  const socket = Buffer.byteLength(join(paths.run, '00000000.sock'));
  if (socket > MOST_SOCKET_BYTES) {
    throw new SetupError(
      `${paths.home} is too long a name for the system to connect through. Choose a shorter folder with EHLO_HOME.`,
    );
  }

  mkdirSync(paths.home, { recursive: true, mode: 0o700 });
  const home = input.ehloHome === undefined ? '' : `EHLO_HOME=${quoted(input.ehloHome)} `;
  const node = quoted(lastingNode(input.node, input.searchPath));
  writeFileSync(paths.launcher, `#!/bin/sh\n${home}exec ${node} ${quoted(script)} host "$@"\n`);
  chmodSync(paths.launcher, 0o700);

  const ids = [...new Set([STORE_EXTENSION_ID, ...(extensionId ? [extensionId] : [])])];
  const manifest = {
    name: HOST_NAME,
    description: 'Hands ehlo the drafts of the ehlo command',
    path: paths.launcher,
    type: 'stdio',
    allowed_origins: ids.map((id) => `chrome-extension://${id}/`),
  };
  for (const path of manifests) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
  }
  return manifests;
}

// Batches are the person's own files and stay.
export function takeDown(input: Pick<SetupInput, 'platform' | 'userHome' | 'paths'>): string[] {
  const removed = [...manifestPaths(input.platform, input.userHome), input.paths.launcher].filter(
    (path) => existsSync(path),
  );
  for (const path of removed) rmSync(path);
  return removed;
}
