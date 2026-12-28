import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pathsIn } from './paths';
import { setUp, takeDown } from './setup';
import type { SetupInput } from './setup';

let home = '';
beforeEach(() => {
  home = realpathSync(mkdtempSync(join(tmpdir(), "it's ")));
  writeFileSync(join(home, 'cli.mjs'), 'process.stdout.write(process.argv.slice(2).join(" "));');
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

function input(overrides: Partial<SetupInput> = {}): SetupInput {
  return {
    platform: 'darwin',
    userHome: home,
    paths: pathsIn({ EHLO_HOME: join(home, '.ehlo') }),
    script: join(home, 'cli.mjs'),
    node: process.execPath,
    searchPath: '',
    extensionId: undefined,
    ehloHome: undefined,
    ...overrides,
  };
}

const CHROME =
  'Library/Application Support/Google/Chrome/NativeMessagingHosts/com.orchurate.ehlo.json';

function manifest(path = CHROME): { path: string; allowed_origins: string[] } {
  return JSON.parse(readFileSync(join(home, path), 'utf8'));
}

describe('ehlo setup', () => {
  it('tells Chrome what to start, for ehlo from the store only', () => {
    expect(setUp(input())).toEqual([join(home, CHROME)]);
    expect(manifest()).toMatchObject({
      name: 'com.orchurate.ehlo',
      path: join(home, '.ehlo', 'ehlo-host'),
      type: 'stdio',
      allowed_origins: ['chrome-extension://inbkimnoaijaphbghaplhkanjdbeenbp/'],
    });
  });

  it('writes a launcher that works without a PATH, whatever is in the folder names', () => {
    setUp(input());
    const said = execFileSync(manifest().path, ['chrome-extension://x/'], {
      env: {},
      encoding: 'utf8',
    });
    expect(said).toBe('host chrome-extension://x/');
  });

  it('prefers the Node on PATH, which stays in place when Node is updated', () => {
    const bin = join(home, 'bin');
    mkdirSync(bin);
    symlinkSync(process.execPath, join(bin, 'node'));
    setUp(input({ searchPath: `relative:${join(home, 'none')}:${bin}` }));
    expect(readFileSync(manifest().path, 'utf8')).toContain('/bin/node');
    expect(readFileSync(manifest().path, 'utf8')).not.toContain(process.execPath);
  });

  it('passes over a folder that a version manager makes for one shell', () => {
    const shell = join(home, 'fnm_multishells/123/bin');
    mkdirSync(shell, { recursive: true });
    symlinkSync(process.execPath, join(shell, 'node'));
    setUp(input({ searchPath: shell }));
    expect(readFileSync(manifest().path, 'utf8')).not.toContain('fnm_multishells');
  });

  it('sets up other browsers only when they are there', () => {
    mkdirSync(join(home, '.config/chromium'), { recursive: true });
    expect(setUp(input({ platform: 'linux' }))).toEqual([
      join(home, '.config/google-chrome/NativeMessagingHosts/com.orchurate.ehlo.json'),
      join(home, '.config/chromium/NativeMessagingHosts/com.orchurate.ehlo.json'),
    ]);
  });

  it('also lets in a copy of ehlo that is not from the store', () => {
    setUp(input({ extensionId: 'abcdefghijklmnopabcdefghijklmnop' }));
    expect(manifest().allowed_origins).toEqual([
      'chrome-extension://inbkimnoaijaphbghaplhkanjdbeenbp/',
      'chrome-extension://abcdefghijklmnopabcdefghijklmnop/',
    ]);
  });

  it('refuses something that is not an ID', () => {
    expect(() => setUp(input({ extensionId: '*' }))).toThrow('not the ID');
  });

  it('refuses a copy that npx will throw away', () => {
    mkdirSync(join(home, '_npx/1'), { recursive: true });
    const script = join(home, '_npx/1/cli.mjs');
    writeFileSync(script, '');
    expect(() => setUp(input({ script }))).toThrow('npm install -g ehlo-cli');
  });

  it('refuses a folder whose name is too long to connect through', () => {
    const paths = pathsIn({ EHLO_HOME: join(home, 'x'.repeat(100)) });
    expect(() => setUp(input({ paths }))).toThrow('EHLO_HOME');
  });

  it('says that Windows is not supported yet', () => {
    expect(() => setUp(input({ platform: 'win32' }))).toThrow('macOS and Linux');
  });

  it('removes what it made, and leaves the batches', () => {
    setUp(input());
    mkdirSync(join(home, '.ehlo/batches/one'), { recursive: true });
    takeDown(input());
    expect(existsSync(join(home, CHROME))).toBe(false);
    expect(existsSync(join(home, '.ehlo/ehlo-host'))).toBe(false);
    expect(existsSync(join(home, '.ehlo/batches/one'))).toBe(true);
  });
});
