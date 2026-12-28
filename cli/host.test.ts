import { chmodSync, existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import type { AddressesValue, AgentReply } from '../src/batch/bridge';
import { createBrowser, NotReachable } from './browser';
import { createFrameReader, encodeFrame } from './frames';
import { runHost } from './host';

const cleanUp: (() => void)[] = [];
afterEach(() => cleanUp.splice(0).forEach((work) => work()));

function runDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'ehlo-'));
  cleanUp.push(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function info(...addresses: string[]): AddressesValue {
  return {
    addresses: addresses.map((address) => ({ address, name: '' })),
    copies: true,
    leftToday: 80,
    dailyLimit: 80,
    pauseSeconds: 30,
    terminal: false,
  };
}

// Plays the part of Chrome and the extension for one profile.
async function profile(
  run: string,
  instance: string,
  answer: (request: { type: string }) => AgentReply,
) {
  const input = new PassThrough();
  const output = new PassThrough();
  const heard: unknown[] = [];
  let ended = false;
  const ready = new Promise<void>((resolve) => {
    output.on(
      'data',
      createFrameReader((message) => {
        const said = message as { kind: string; id: number; request: { type: string } };
        if (said.kind === 'ready') resolve();
        if (said.kind !== 'request') return;
        heard.push(said.request);
        input.write(encodeFrame({ kind: 'reply', id: said.id, reply: answer(said.request) }));
      }),
    );
  });
  runHost({ input, output, run, version: '1.1.0', onEnd: () => (ended = true) });
  input.write(encodeFrame({ kind: 'hello', instance, version: '1.1.0' }));
  await ready;
  const close = async (): Promise<void> => {
    input.end();
    await new Promise((resolve) => setTimeout(resolve, 5));
  };
  cleanUp.push(() => input.end());
  return { heard, close, ended: () => ended };
}

const yes = (value: unknown): AgentReply => ({ ok: true, value });

describe('the host and the command', () => {
  it('pass a question to the extension and its answer back', async () => {
    const run = runDirectory();
    const chrome = await profile(run, 'aaaaaaaa', () => yes(info('me@example.com')));
    const chosen = await createBrowser(run).choose([]);
    expect(chosen).toEqual({ instance: 'aaaaaaaa', info: info('me@example.com') });
    expect(chrome.heard).toEqual([{ type: 'addresses' }]);
  });

  it('keep answers apart when several questions are asked at once', async () => {
    const run = runDirectory();
    await profile(run, 'aaaaaaaa', (request) => yes(request));
    const browser = createBrowser(run);
    const asked = ['one', 'two', 'three'].map((id) => ({ type: 'status' as const, id }));
    const replies = await Promise.all(asked.map((request) => browser.ask('aaaaaaaa', request)));
    expect(replies).toEqual(asked.map(yes));
  });

  it('let nobody else on the computer listen in', async () => {
    const run = runDirectory();
    await profile(run, 'aaaaaaaa', yes);
    expect(statSync(run).mode & 0o777).toBe(0o700);
    expect(statSync(join(run, 'aaaaaaaa.sock')).mode & 0o777).toBe(0o600);
  });

  it('say so when Chrome is not there', async () => {
    const run = runDirectory();
    await expect(createBrowser(run).choose([])).rejects.toThrow(NotReachable);
    await expect(createBrowser(join(run, 'missing')).choose([])).rejects.toThrow(NotReachable);
  });

  it('say so when the system does not let them connect, and go on to the next', async () => {
    const run = runDirectory();
    const blocked = join(run, 'aaaaaaaa.sock');
    await profile(run, 'aaaaaaaa', yes);
    chmodSync(blocked, 0);
    await expect(createBrowser(run).choose([])).rejects.toThrow(/EACCES|EPERM/);
    await expect(createBrowser(run).choose([])).rejects.toThrow(NotReachable);
    await profile(run, 'bbbbbbbb', () => yes(info('me@example.com')));
    expect((await createBrowser(run).choose([])).instance).toBe('bbbbbbbb');
    expect(existsSync(blocked)).toBe(true);
  });

  it('name the block, not another profile, when the one with the address cannot be asked', async () => {
    // #given a profile the system blocks, and one that has other addresses
    const run = runDirectory();
    await profile(run, 'aaaaaaaa', yes);
    chmodSync(join(run, 'aaaaaaaa.sock'), 0);
    await profile(run, 'bbbbbbbb', () => yes(info('me@example.com')));
    // #when
    const choosing = createBrowser(run).choose(['work@example.com']);
    // #then
    await expect(choosing).rejects.toThrow(/EACCES|EPERM/);
  });

  it('clear away what a crash left behind', async () => {
    const run = runDirectory();
    writeFileSync(join(run, 'aaaaaaaa.sock'), '');
    await expect(createBrowser(run).choose([])).rejects.toThrow(NotReachable);
    expect(existsSync(join(run, 'aaaaaaaa.sock'))).toBe(false);
  });

  it('end with Chrome and leave nothing behind', async () => {
    const run = runDirectory();
    const chrome = await profile(run, 'aaaaaaaa', yes);
    await chrome.close();
    expect(chrome.ended()).toBe(true);
    expect(existsSync(join(run, 'aaaaaaaa.sock'))).toBe(false);
  });

  it('keep the new connection when the old one ends after it has started', async () => {
    const run = runDirectory();
    const old = await profile(run, 'aaaaaaaa', () => yes(info('old@example.com')));
    await profile(run, 'aaaaaaaa', () => yes(info('new@example.com')));
    await old.close();
    const chosen = await createBrowser(run).choose([]);
    expect(chosen.info.addresses[0]?.address).toBe('new@example.com');
  });

  it('find the Chrome profile that has the address', async () => {
    const run = runDirectory();
    await profile(run, 'aaaaaaaa', () => yes(info('one@example.com')));
    await profile(run, 'bbbbbbbb', () => yes(info('two@example.com')));
    const browser = createBrowser(run);
    expect((await browser.choose(['Two@example.com'])).instance).toBe('bbbbbbbb');
    expect((await browser.choose(['three@example.com'])).instance).toBe('aaaaaaaa');
  });

  it('never offer a batch to another profile when its own is closed', async () => {
    const run = runDirectory();
    const other = await profile(run, 'bbbbbbbb', yes);
    await expect(createBrowser(run).ask('aaaaaaaa', { type: 'status', id: 'x' })).rejects.toThrow(
      'not open',
    );
    expect(other.heard).toEqual([]);
  });

  it('refuse what Chrome would choke on', async () => {
    const run = runDirectory();
    const chrome = await profile(run, 'aaaaaaaa', yes);
    const reply = await createBrowser(run).ask('aaaaaaaa', { type: 'status', id: 'x'.repeat(1e6) });
    expect(reply).toMatchObject({ ok: false });
    expect(chrome.heard).toEqual([]);
  });
});
