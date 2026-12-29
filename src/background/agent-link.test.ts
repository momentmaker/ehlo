import { describe, expect, it, vi } from 'vitest';
import { createAgentLink } from './agent-link';
import type { HostPort } from './agent-link';

function fakePort() {
  const heard: ((message: unknown) => void)[] = [];
  const closed: (() => void)[] = [];
  return {
    sent: [] as unknown[],
    disconnected: false,
    postMessage(message: unknown) {
      this.sent.push(message);
    },
    disconnect() {
      this.disconnected = true;
    },
    onMessage: { addListener: (listener: (message: unknown) => void) => void heard.push(listener) },
    onDisconnect: { addListener: (listener: () => void) => void closed.push(listener) },
    say: (message: unknown) => heard.forEach((listener) => listener(message)),
    drop: () => closed.forEach((listener) => listener()),
  };
}

function setup() {
  const ports: ReturnType<typeof fakePort>[] = [];
  const retries: { run: () => void; ms: number }[] = [];
  const control = { wanted: true, canConnect: true, reason: '' };
  const answer = vi.fn(async (request: unknown) => ({ ok: true as const, value: request }));
  const link = createAgentLink({
    wanted: async () => control.wanted,
    connector: () =>
      control.canConnect
        ? () => {
            const port = fakePort();
            ports.push(port);
            return port satisfies HostPort;
          }
        : null,
    whyDisconnected: () => control.reason,
    hello: async () => ({ instance: 'ab12cd34', version: '1.1.0' }),
    answer,
    later: (run, ms) => void retries.push({ run, ms }),
  });
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  return { link, ports, retries, control, answer, settle };
}

describe('the link to the command', () => {
  it('is not opened while agents are turned off', async () => {
    const t = setup();
    t.control.wanted = false;
    expect(await t.link.sync()).toBe('off');
    expect(t.ports).toHaveLength(0);
  });

  it('says hello, and is connected once the command has answered', async () => {
    const t = setup();
    expect(await t.link.sync()).toBe('connecting');
    expect(t.ports[0]?.sent).toEqual([{ kind: 'hello', instance: 'ab12cd34', version: '1.1.0' }]);
    t.ports[0]?.say({ kind: 'ready', version: '1.1.0' });
    expect(t.link.state()).toBe('connected');
  });

  it('is opened once, however often it is asked for', async () => {
    const t = setup();
    await Promise.all([t.link.sync(), t.link.sync()]);
    await t.link.sync();
    expect(t.ports).toHaveLength(1);
  });

  it('answers each request under its own number', async () => {
    const t = setup();
    await t.link.sync();
    t.ports[0]?.say({ kind: 'request', id: 7, request: { type: 'addresses' } });
    await t.settle();
    expect(t.ports[0]?.sent.at(-1)).toEqual({
      kind: 'reply',
      id: 7,
      reply: { ok: true, value: { type: 'addresses' } },
    });
  });

  it('answers with the error when one is thrown', async () => {
    const t = setup();
    t.answer.mockRejectedValueOnce(new Error('boom'));
    await t.link.sync();
    t.ports[0]?.say({ kind: 'request', id: 1, request: {} });
    await t.settle();
    expect(t.ports[0]?.sent.at(-1)).toMatchObject({ reply: { ok: false, error: 'Error: boom' } });
  });

  it('hangs up when agents are turned off, because Chrome does not', async () => {
    const t = setup();
    await t.link.sync();
    t.control.wanted = false;
    expect(await t.link.sync()).toBe('off');
    expect(t.ports[0]?.disconnected).toBe(true);
  });

  it('takes nothing more from a connection it has closed', async () => {
    const t = setup();
    await t.link.sync();
    t.link.close();
    t.ports[0]?.say({ kind: 'request', id: 1, request: { type: 'send' } });
    expect(t.answer).not.toHaveBeenCalled();
  });

  it.each([
    ['Specified native messaging host not found.', 'no-command'],
    ['Access to the specified native messaging host is forbidden.', 'other-copy'],
  ])('does not keep trying after "%s"', async (reason, state) => {
    const t = setup();
    await t.link.sync();
    t.control.reason = reason;
    t.ports[0]?.drop();
    expect(t.link.state()).toBe(state);
    expect(t.retries).toHaveLength(0);
  });

  it.each([
    ['Specified native messaging host not found.', 'no-command'],
    ['Access to the specified native messaging host is forbidden.', 'other-copy'],
    ['Native host has exited.', 'lost'],
  ])('keeps saying what is wrong while it tries again after "%s"', async (reason, state) => {
    // #given
    const t = setup();
    await t.link.sync();
    t.control.reason = reason;
    t.ports[0]?.drop();

    // #when
    const said = await t.link.sync();

    // #then
    expect(said).toBe(state);
  });

  it('is connected when a later try gets through', async () => {
    // #given
    const t = setup();
    await t.link.sync();
    t.control.reason = 'Specified native messaging host not found.';
    t.ports[0]?.drop();
    await t.link.sync();

    // #when
    t.ports[1]?.say({ kind: 'ready', version: '1.1.0' });

    // #then
    expect(t.link.state()).toBe('connected');
  });

  it('tries again a few times when the program ended, then waits to be asked', async () => {
    const t = setup();
    t.control.reason = 'Native host has exited.';
    await t.link.sync();
    for (const ms of [1_000, 5_000, 30_000]) {
      t.ports.at(-1)?.drop();
      expect(t.retries.at(-1)?.ms).toBe(ms);
      t.retries.at(-1)?.run();
      await t.settle();
    }
    t.ports.at(-1)?.drop();
    expect(t.retries).toHaveLength(3);
    expect(t.link.state()).toBe('lost');
  });

  it('says so when this worker was started without the permission', async () => {
    const t = setup();
    t.control.canConnect = false;
    expect(await t.link.sync()).toBe('needs-restart');
  });
});
