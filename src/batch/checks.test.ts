import { describe, expect, it } from 'vitest';
import type { BatchDraft } from './types';
import { checkBatch, checkSize, MAX_BATCH_BYTES } from './checks';
import type { CheckContext } from './checks';

const FROM = 'you@yourdomain.com';
const CONTEXT: CheckContext = { from: [FROM], copies: true, leftToday: 80 };
const BODIES = [
  'Hi Grace, the compiler course we talked about in May has a date now. Come and heckle.',
  'Ada, you asked how the engine turned out. It runs! I would love your notes on part two.',
  'Dear Alan, thank you for the puzzle. My answer is on the back of this message, upside down.',
];

function draft(overrides: Partial<BatchDraft> = {}, n = 0): BatchDraft {
  return {
    id: `m${n}`,
    from: FROM,
    to: [{ name: '', address: `person${n}@example.org` }],
    subject: 'Hello',
    body: BODIES[n % BODIES.length] as string,
    ...overrides,
  };
}

function errors(drafts: BatchDraft[], context = CONTEXT): string[] {
  return checkBatch(drafts, context)
    .filter((problem) => problem.level === 'error')
    .map((problem) => problem.message);
}

describe('checkBatch', () => {
  it('has nothing to say about a good batch', () => {
    expect(checkBatch([draft({}, 0), draft({}, 1), draft({}, 2)], CONTEXT)).toEqual([]);
  });

  it('refuses a batch with no message in it', () => {
    expect(errors([])).toEqual(['There is no message in this batch.']);
  });

  it.each([
    'Hi [NAME],',
    'Hi [First Name],',
    'Hi [your name here],',
    'Hi [insert greeting],',
    'Hi {{name}},',
    'Hi {{ first_name }},',
    'Hi {name},',
    'Hi <name>,',
    'Hi <FIRST NAME>,',
    'Hi %NAME%,',
    'TODO: say something nice',
    'It costs XXX a month',
    'Lorem ipsum dolor sit amet',
  ])('finds the placeholder in "%s"', (body) => {
    expect(errors([draft({ body })])[0]).toContain('left to fill in');
  });

  it('finds a placeholder in the subject', () => {
    expect(errors([draft({ subject: 'For [NAME]' })])).toEqual([
      'The subject still has something left to fill in: "[NAME]".',
    ]);
  });

  it.each([
    'See [the site](https://example.org/).',
    'As he wrote [1], it works.',
    '- [x] done\n- [ ] not done',
    'My TODO app is finished.',
    'Write to <grace@example.org> or <https://example.org>.',
    'if (x) { return }',
    'It grew 5% and then 6% more',
  ])('leaves ordinary writing alone: "%s"', (body) => {
    expect(errors([draft({ body })])).toEqual([]);
  });

  it('finds the same person twice, whatever the case of the address', () => {
    const twice = [
      draft({ to: [{ name: 'Grace', address: 'grace@example.org' }] }, 0),
      draft({ to: [{ name: '', address: 'Grace@Example.org' }] }, 1),
    ];
    expect(errors(twice)).toEqual(['Grace@Example.org is already written to in m0.']);
  });

  it('refuses a From the command may not use, and names those it may', () => {
    expect(errors([draft({ from: 'boss@yourdomain.com' })])).toEqual([
      'boss@yourdomain.com is not an address the command may send from. It may use: you@yourdomain.com.',
    ]);
  });

  it('accepts a From written in another case', () => {
    expect(errors([draft({ from: 'You@YourDomain.com' })])).toEqual([]);
  });

  it('says nothing about From when it could not ask which are allowed', () => {
    expect(errors([draft({ from: 'any@example.net' })], { ...CONTEXT, from: null })).toEqual([]);
  });

  it('refuses a From that is not an address even then', () => {
    expect(errors([draft({ from: 'me' })], { ...CONTEXT, from: null })).toEqual([
      'from is not an address: "me".',
    ]);
  });

  it('refuses an empty subject and an empty message', () => {
    expect(errors([draft({ subject: ' ', body: '\n' })])).toEqual([
      'The subject is empty.',
      'The message is empty.',
    ]);
  });

  it('refuses a subject longer than the extension takes', () => {
    expect(errors([draft({ subject: 'x'.repeat(1_001) })])[0]).toContain('subject is too long');
  });

  it('refuses more than three people on one message', () => {
    const to = [0, 1, 2, 3].map((n) => ({ name: '', address: `p${n}@example.org` }));
    expect(errors([draft({ to })])).toEqual([
      'A message goes to at most 3 people, and this one has 4.',
    ]);
  });

  it('refuses a recipient that is not an address', () => {
    expect(errors([draft({ to: [{ name: '', address: 'grace' }] })])).toEqual([
      '"grace" is not an address.',
    ]);
  });

  it('counts the copy kept in Gmail against the day', () => {
    const two = [draft({}, 0), draft({}, 1)];
    expect(errors(two, { ...CONTEXT, leftToday: 4 })).toEqual([]);
    expect(errors(two, { ...CONTEXT, leftToday: 3 })[0]).toContain(
      'counts as 4 recipients with the copies kept in Gmail, and 3 are left',
    );
    expect(errors(two, { ...CONTEXT, leftToday: 3, copies: false })).toEqual([]);
  });

  it('warns about messages that are nearly the same, once', () => {
    const same = [0, 1, 2].map((n) =>
      draft({ body: `Hi friend${n}, I built a thing and I want you to see it before June.` }, n),
    );
    const found = checkBatch(same, CONTEXT);
    expect(found).toHaveLength(1);
    expect(found[0]?.level).toBe('warning');
    expect(found[0]?.message).toContain('3 of these messages are nearly the same');
  });

  it('does not warn about two short notes', () => {
    const notes = [draft({ body: 'Thank you!' }, 0), draft({ body: 'Thank you!' }, 1)];
    expect(checkBatch(notes, CONTEXT)).toEqual([]);
  });
});

describe('checkSize', () => {
  it('lets a large but passable batch through and stops one Chrome would drop', () => {
    const letter = (length: number) => [draft({ body: 'é'.repeat(length) })];
    expect(checkSize(letter(1000))).toBeNull();
    expect(checkSize(letter(MAX_BATCH_BYTES / 2))).toContain('too large');
  });
});
