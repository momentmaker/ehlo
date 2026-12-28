import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AGENT_GUIDE } from './guide';
import { HELP, main } from './main';
import { SetupError } from './setup';
import type { TestBench } from './testing';
import { DRAFT, testBench } from './testing';

let t: TestBench;
beforeEach(() => (t = testBench()));
afterEach(() => t.cleanUp());

async function run(...argv: string[]) {
  let out = '';
  let err = '';
  const rest = vi.fn(async () => undefined);
  const setUp = vi.fn<(id: string | undefined) => string[]>(() => ['/manifest.json']);
  const code = await main(argv, {
    operations: t.operations,
    version: '1.1.0',
    agent: 'The command line',
    setUp,
    takeDown: () => ['/manifest.json'],
    readFile: (path) => {
      if (path.includes('missing')) {
        throw Object.assign(new Error(`no such file: ${path}`), { code: 'ENOENT' });
      }
      return DRAFT;
    },
    readInput: async () => DRAFT,
    out: (text) => (out += text),
    err: (text) => (err += text),
    rest,
  });
  return { code, out, err, rest, setUp };
}

describe('the command', () => {
  it('goes from an idea to the review page', async () => {
    expect((await run('batch', 'new', 'Project news', '--as', 'Claude')).out).toContain(
      'project-news\n',
    );
    expect((await run('batch', 'add', 'project-news', 'some/where/grace.md')).out).toBe(
      'Added grace\n',
    );
    expect((await run('batch', 'check', 'project-news')).code).toBe(0);
    const review = await run('batch', 'review', 'project-news');
    expect(review.code).toBe(0);
    expect(review.out).toContain('Nothing is sent until the person approves');
    expect(t.asked[0]?.request).toMatchObject({ batch: { agent: 'Claude' } });
  });

  it('answers with data when asked to', async () => {
    const { out } = await run('batch', 'new', 'News', '--json');
    expect(JSON.parse(out)).toMatchObject({ ok: true, batch: 'news' });
    const refused = await run('batch', 'check', 'news', '--json');
    expect(refused.code).toBe(1);
    expect(JSON.parse(refused.out)).toMatchObject({ ok: false, code: 'refused', messages: 0 });
    expect(refused.err).toBe('');
  });

  it('reads a draft from standard input', async () => {
    await run('batch', 'new', 'News');
    expect((await run('batch', 'add', 'news', '-', '--name', 'Grace H')).out).toBe(
      'Added grace-h\n',
    );
    expect((await run('batch', 'add', 'news', '-')).code).toBe(2);
  });

  it.each([
    [['nonsense']],
    [['batch', 'nonsense', 'news']],
    [['batch', 'approve', 'news']],
    [['batch', 'new']],
    [['batch', 'check']],
    [['batch', 'check', 'a', 'b']],
    [['batch', 'add', 'news']],
    [['batch', 'add', 'news', 'missing.md']],
    [['addresses', '--no-such-option']],
  ])('ends with 2 when it does not understand %j', async (argv) => {
    await run('batch', 'new', 'News');
    const { code, err } = await run(...argv);
    expect(code).toBe(2);
    expect(err).toContain('ehlo --help');
  });

  it('ends with 3 when Chrome is not there', async () => {
    t.control.reachable = false;
    expect((await run('addresses')).code).toBe(3);
  });

  it('says so in data too when the system stops it', async () => {
    await run('batch', 'new', 'News');
    const { operations } = t;
    const stopped = Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' });
    vi.spyOn(operations, 'check').mockRejectedValue(stopped);
    const { code, out } = await run('batch', 'check', 'news', '--json');
    expect(code).toBe(1);
    expect(JSON.parse(out)).toMatchObject({ ok: false, error: 'EACCES: permission denied' });
  });

  it('waits for the end when asked to', async () => {
    await run('batch', 'new', 'News');
    await run('batch', 'add', 'news', 'grace.md');
    t.control.states = ['review', 'review', 'sending', 'done'];
    const { code, out, rest } = await run('batch', 'review', 'news', '--wait');
    expect(code).toBe(0);
    expect(rest).toHaveBeenCalledTimes(2);
    expect(out).toContain('finished');
  });

  it('does not wait forever for a batch only the person can go on with', async () => {
    await run('batch', 'new', 'News');
    await run('batch', 'add', 'news', 'grace.md');
    t.control.states = ['review', 'paused'];
    expect((await run('batch', 'review', 'news', '--wait')).out).toContain('paused');
  });

  it('passes the ID of an unpacked copy to setup', async () => {
    const { setUp } = await run('setup', '--extension', 'abc');
    expect(setUp).toHaveBeenCalledWith('abc');
  });

  it('shows why setup was refused', async () => {
    const { code, err } = await (async () => {
      let shown = '';
      const result = await main(['setup'], {
        setUp: () => {
          throw new SetupError('Not here.');
        },
        err: (text: string) => (shown += text),
      } as unknown as Parameters<typeof main>[1]);
      return { code: result, err: shown };
    })();
    expect(code).toBe(1);
    expect(err).toBe('Not here.\n');
  });

  it('prints help, the version and the guide', async () => {
    expect(await run('--help')).toMatchObject({ code: 0, out: HELP });
    expect((await run()).code).toBe(2);
    expect((await run('--version')).out).toBe('1.1.0\n');
    expect((await run('guide')).out).toBe(AGENT_GUIDE);
  });

  it('never tells anyone to run the npm package that is not ours', () => {
    expect(HELP + AGENT_GUIDE).not.toMatch(/npx ehlo(?!-cli)|install (-g )?ehlo(?!-cli)/);
  });
});
