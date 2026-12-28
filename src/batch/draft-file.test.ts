import { describe, expect, it } from 'vitest';
import { formatDraftFile, parseContacts, parseDraftFile } from './draft-file';

const GOOD = `---
from: you@yourdomain.com
to: Grace Hopper <grace@example.org>
subject: Something I have been building
---

Hi Grace,

It is about compilers.
`;

function problemsOf(text: string): string[] {
  const parsed = parseDraftFile(text);
  return parsed.ok ? [] : parsed.problems;
}

describe('parseDraftFile', () => {
  it('reads the fields and the message', () => {
    expect(parseDraftFile(GOOD)).toEqual({
      ok: true,
      draft: {
        from: 'you@yourdomain.com',
        to: [{ name: 'Grace Hopper', address: 'grace@example.org' }],
        subject: 'Something I have been building',
        body: 'Hi Grace,\n\nIt is about compilers.',
      },
    });
  });

  it('reads a file with Windows line endings and a byte order mark', () => {
    const parsed = parseDraftFile(`\uFEFF${GOOD.replaceAll('\n', '\r\n')}`);
    expect(parsed.ok && parsed.draft.body).toBe('Hi Grace,\n\nIt is about compilers.');
  });

  it('keeps a colon in the subject', () => {
    const parsed = parseDraftFile(GOOD.replace('Something I', 'ehlo: something I'));
    expect(parsed.ok && parsed.draft.subject).toBe('ehlo: something I have been building');
  });

  it('takes off quotes put around a whole subject, as YAML would', () => {
    const parsed = parseDraftFile(GOOD.replace(/subject: .*/, 'subject: "Re: \\"hello\\""'));
    expect(parsed.ok && parsed.draft.subject).toBe('Re: "hello"');
  });

  it('keeps a line of dashes in the message', () => {
    const parsed = parseDraftFile(`${GOOD}\n---\n\nP.S. More.`);
    expect(parsed.ok && parsed.draft.body).toContain('---\n\nP.S. More.');
  });

  it('refuses a file without the fields at the top', () => {
    expect(problemsOf('Hi Grace')[0]).toContain('has to start with a line of ---');
  });

  it('refuses fields that are never closed', () => {
    expect(problemsOf('---\nfrom: a@b.example\n')[0]).toContain('never closed');
  });

  it('names a field it does not know, so a misspelled one is not lost', () => {
    expect(problemsOf(GOOD.replace('subject:', 'subjet:'))).toEqual([
      'There is no field "subjet". A draft has from, to and subject.',
      'subject is missing.',
    ]);
  });

  it.each(['cc', 'bcc', 'attachments'])('says that %s is not supported', (field) => {
    expect(problemsOf(GOOD.replace('---\nfrom', `---\n${field}: x@example.org\nfrom`))).toEqual([
      `There is no field "${field}". A draft has from, to and subject.`,
    ]);
  });

  it('refuses a field given twice', () => {
    expect(problemsOf(GOOD.replace('to: ', 'to: a@example.org\nto: '))).toEqual([
      'to is given twice.',
    ]);
  });

  it('refuses recipients it cannot read', () => {
    expect(problemsOf(GOOD.replace('grace@example.org', 'grace'))).toEqual([
      'to is not an address ehlo can read: "Grace Hopper <grace>".',
    ]);
  });

  it('reads back what it writes', () => {
    const draft = {
      from: 'you@yourdomain.com',
      to: [
        { name: 'Hopper, Grace', address: 'grace@example.org' },
        { name: '', address: 'ada@example.org' },
      ],
      subject: '"Quoted" and: colon',
      body: 'One\n\nTwo',
    };
    expect(parseDraftFile(formatDraftFile(draft))).toEqual({ ok: true, draft });
  });

  it('writes a subject on one line, so it cannot add a field', () => {
    const text = formatDraftFile({
      from: 'a@b.example',
      to: [{ name: '', address: 'c@d.example' }],
      subject: 'Hello\nto: evil@example.org',
      body: 'x',
    });
    const parsed = parseDraftFile(text);
    expect(parsed.ok && parsed.draft.to).toEqual([{ name: '', address: 'c@d.example' }]);
  });
});

describe('parseContacts', () => {
  it('reads several, with a comma inside a quoted name', () => {
    expect(parseContacts('"Hopper, Grace" <grace@example.org>, ada@example.org')).toEqual([
      { name: 'Hopper, Grace', address: 'grace@example.org' },
      { name: '', address: 'ada@example.org' },
    ]);
  });

  it.each(['', '  ', 'a@example.org,', 'not an address', 'A <a@example.org> trailing'])(
    'refuses "%s"',
    (value) => {
      expect(parseContacts(value)).toBeNull();
    },
  );
});
