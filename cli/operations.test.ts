import { existsSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readProposal } from '../src/batch/proposal';
import type { TestBench } from './testing';
import { DRAFT, INFO, testBench } from './testing';

let t: TestBench;
beforeEach(() => (t = testBench()));
afterEach(() => t.cleanUp());

async function batchOf(...drafts: string[]): Promise<string> {
  await t.operations.create('Project news', 'Claude');
  const files = drafts.map((text, n) => ({ name: `d${n}.md`, text }));
  if (files.length > 0) await t.operations.add('project-news', files);
  return 'project-news';
}

describe('a batch on disk', () => {
  it('is named after what it is about, and a second one gets a number', async () => {
    expect(await t.operations.create('Projekt Ångström!', 'A')).toMatchObject({
      data: { batch: 'projekt-angstrom' },
    });
    expect(await t.operations.create('Projekt Ångström!', 'A')).toMatchObject({
      data: { batch: 'projekt-angstrom-2' },
    });
  });

  it('can be read by nobody else on the computer', async () => {
    const ref = await batchOf(DRAFT);
    expect(statSync(t.batches).mode & 0o777).toBe(0o700);
    expect(statSync(join(t.batches, ref)).mode & 0o777).toBe(0o700);
    expect(statSync(join(t.batches, ref, 'd0.md')).mode & 0o777).toBe(0o600);
  });

  it.each(['../secrets', '..', '/etc', 'a/b', '', 'Project-News'])(
    'is not looked for outside its folder ("%s")',
    async (ref) => {
      await batchOf();
      expect(await t.operations.check(ref)).toMatchObject({ ok: false, code: 'refused' });
    },
  );

  it('does not let a draft be written outside its folder', async () => {
    const ref = await batchOf();
    await t.operations.add(ref, [{ name: '../../escaped.md', text: DRAFT }]);
    expect(existsSync(join(t.batches, ref, 'escaped.md'))).toBe(true);
    expect(await t.operations.remove(ref, '../batch')).toMatchObject({ ok: false });
  });

  it('replaces a draft of the same name', async () => {
    const ref = await batchOf(DRAFT);
    const again = await t.operations.add(ref, [{ name: 'd0.txt', text: DRAFT }]);
    expect(again).toMatchObject({ ok: true, text: 'Replaced d0' });
    expect(t.folder.read(t.folder.open(ref)).drafts).toHaveLength(1);
  });

  it('tells names with a dot in them apart', async () => {
    const ref = await batchOf();
    const names = ['ann.lee', 'ann.kim', 'info@acme.com', 'info@acme.org'];
    for (const name of names) await t.operations.add(ref, [{ name, text: DRAFT }]);
    expect(t.folder.read(t.folder.open(ref)).drafts.map(({ id }) => id)).toEqual([
      'ann-kim',
      'ann-lee',
      'info-acme-com',
      'info-acme-org',
    ]);
  });

  it('takes none of the files when two would become the same draft, or one is wrong', async () => {
    const ref = await batchOf();
    const same = await t.operations.add(ref, [
      { name: 'grace.md', text: DRAFT },
      { name: 'Grace.txt', text: DRAFT },
    ]);
    expect(same.ok === false && same.text).toContain('grace.md and Grace.txt');
    const wrong = await t.operations.add(ref, [
      { name: 'ada.md', text: DRAFT },
      { name: 'x.md', text: 'Hi' },
    ]);
    expect(wrong.ok).toBe(false);
    expect(t.folder.read(t.folder.open(ref)).drafts).toEqual([]);
  });

  it('can be used when its long name was taken already', async () => {
    const name = 'a very long name for a batch that goes on and on until it is cut';
    await t.operations.create(name, 'A');
    const second = await t.operations.create(name, 'A');
    const ref = second.ok ? String(second.data.batch) : '';
    expect(ref).toMatch(/-2$/);
    expect(await t.operations.add(ref, [{ name: 'g.md', text: DRAFT }])).toMatchObject({
      ok: true,
    });
    expect((await t.operations.list()).text).toContain(ref);
  });

  it('keeps its name and the name of the agent as short as the extension takes them', async () => {
    const made = await t.operations.create('word '.repeat(60), 'agent '.repeat(30));
    const batch = t.folder.open(made.ok ? String(made.data.batch) : '');
    const proposal = { id: batch.id, name: batch.name, agent: batch.agent, messages: [] };
    expect(readProposal(proposal)).not.toBeNull();
  });

  it('says what is wrong with a file and does not take it', async () => {
    const ref = await batchOf();
    const added = await t.operations.add(ref, [{ name: 'x.md', text: 'Hi' }]);
    expect(added.ok).toBe(false);
    expect(t.folder.read(t.folder.open(ref)).drafts).toHaveLength(0);
  });
});

describe('check', () => {
  it('counts what a batch will use', async () => {
    const ref = await batchOf(DRAFT);
    const checked = await t.operations.check(ref);
    expect(checked).toMatchObject({ ok: true, data: { messages: 1, recipients: 2, asked: true } });
    expect(checked.text).toBe('1 message ready.\nThis counts as 2 recipients. 80 are left today.');
  });

  it('looks at what it can when Chrome is closed, and says what it could not', async () => {
    const ref = await batchOf(DRAFT.replace('Hi Grace', 'Hi [NAME]'));
    t.control.reachable = false;
    const checked = await t.operations.check(ref);
    expect(checked).toMatchObject({ ok: false, code: 'refused', data: { asked: false } });
    expect(checked.text).toContain('[NAME]');
    expect(checked.text).toContain('could not be asked');
  });

  it('finds a file that somebody edited into something unreadable', async () => {
    const ref = await batchOf(DRAFT);
    writeFileSync(join(t.batches, ref, 'd0.md'), 'gone');
    const checked = await t.operations.check(ref);
    expect(checked.ok).toBe(false);
    expect(checked.text).toContain('d0: A draft has to start');
    expect(checked.text).not.toContain('There is no message');
  });
});

describe('review', () => {
  it('hands the drafts over with the name of the agent', async () => {
    const ref = await batchOf(DRAFT);
    expect(await t.operations.review(ref)).toMatchObject({ ok: true, data: { state: 'review' } });
    expect(t.asked).toMatchObject([
      { request: { type: 'review', batch: { agent: 'Claude', name: 'Project news' } } },
    ]);
  });

  it('does not say the page is open when it is not', async () => {
    // #given
    const ref = await batchOf(DRAFT);
    t.control.opened = false;
    // #when
    const { text } = await t.operations.review(ref);
    // #then
    expect(text).toContain('did not open');
  });

  it('hands nothing over that has a mistake in it', async () => {
    const ref = await batchOf(DRAFT, DRAFT);
    const outcome = await t.operations.review(ref);
    expect(outcome.ok === false && outcome.text).toContain('already written to in d0');
    expect(t.asked).toEqual([]);
  });

  it('stays with the Chrome profile that took the batch', async () => {
    const ref = await batchOf(DRAFT);
    await t.operations.review(ref);
    t.control.instance = 'bbbbbbbb';
    await t.operations.send(ref);
    await t.operations.status(ref);
    expect(t.asked.map(({ instance }) => instance)).toEqual(['aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa']);
  });

  it('is told apart from Chrome not being there', async () => {
    const ref = await batchOf(DRAFT);
    t.control.reachable = false;
    expect(await t.operations.review(ref)).toMatchObject({ ok: false, code: 'unreachable' });
    t.control.reachable = true;
    t.control.refusal = 'Agents are turned off.';
    expect(await t.operations.review(ref)).toMatchObject({ code: 'refused' });
  });

  it('passes a warning on without stopping', async () => {
    const ref = await batchOf(
      ...['a', 'b', 'c'].map((who) => DRAFT.replaceAll(/grace/gi, who) + 'Come and see it soon.'),
    );
    const outcome = await t.operations.review(ref);
    expect(outcome.ok).toBe(true);
    expect(outcome.text).toContain('nearly the same');
  });
});

describe('the rest', () => {
  it('has no status for a batch ehlo has not been given', async () => {
    const ref = await batchOf(DRAFT);
    expect((await t.operations.status(ref)).text).toContain('ehlo batch review');
    expect(t.asked).toEqual([]);
  });

  it('says when no address was chosen for the command', async () => {
    t.control.info = { ...INFO, addresses: [] };
    expect((await t.operations.addresses()).text).toContain('has not chosen any address');
  });

  it('lists the newest batch first', async () => {
    await t.operations.create('First', 'A');
    await t.operations.create('Second', 'A');
    expect((await t.operations.list()).text).toBe('second  0 drafts\nfirst  0 drafts');
  });
});
