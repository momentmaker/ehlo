import { describe, expect, it } from 'vitest';
import { readProposal } from './proposal';

const MESSAGE = {
  id: '01-grace',
  from: 'me@example.com',
  to: [{ name: 'Grace', address: 'grace@example.org' }],
  subject: 'Hello',
  body: 'Hi Grace',
};
const PROPOSAL = {
  id: '3f0c1d3e-1111-4222-8333-444455556666',
  name: 'project',
  agent: 'Claude',
  messages: [MESSAGE],
};

describe('readProposal', () => {
  it('reads a batch', () => {
    expect(readProposal(PROPOSAL)).toEqual(PROPOSAL);
  });

  it('keeps nothing it was not asked for', () => {
    const read = readProposal({ ...PROPOSAL, approved: true, state: 'sending' });
    expect(read).toEqual(PROPOSAL);
  });

  it('puts a subject and a name on one line, so neither can carry a mail header', () => {
    const read = readProposal({
      ...PROPOSAL,
      messages: [
        {
          ...MESSAGE,
          subject: 'Hi\r\nBcc: x@example.org',
          to: [{ name: 'G\nH', address: 'g@e.org' }],
        },
      ],
    });
    expect(read?.messages[0]?.subject).toBe('Hi Bcc: x@example.org');
    expect(read?.messages[0]?.to[0]?.name).toBe('G H');
  });

  it.each([
    null,
    'text',
    {},
    { ...PROPOSAL, id: '../../etc' },
    { ...PROPOSAL, name: 7 },
    { ...PROPOSAL, name: 'x'.repeat(121) },
    { ...PROPOSAL, messages: 'none' },
    { ...PROPOSAL, messages: [null] },
    { ...PROPOSAL, messages: [{ ...MESSAGE, id: 'a/b' }] },
    { ...PROPOSAL, messages: [{ ...MESSAGE, to: 'grace@example.org' }] },
    { ...PROPOSAL, messages: [{ ...MESSAGE, to: [{ address: 'grace@example.org' }] }] },
    { ...PROPOSAL, messages: [{ ...MESSAGE, body: null }] },
    { ...PROPOSAL, messages: [MESSAGE, MESSAGE] },
  ])('refuses something else (%#)', (value) => {
    expect(readProposal(value)).toBeNull();
  });
});
