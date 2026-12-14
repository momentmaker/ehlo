import { describe, expect, it } from 'vitest';
import type { Identity } from '../types';
import { groupByAccount } from './groups';

const BEFORE_CUTOFF = Date.UTC(2026, 11, 13);
const AFTER_CUTOFF = Date.UTC(2027, 1, 2);

function identity(id: string, gmailAccount: string, address: string): Identity {
  return {
    id,
    gmailAccount,
    address,
    displayName: 'Me',
    replyTo: null,
    isDefault: false,
    connectionId: 'c1',
    color: '#1a73e8',
  };
}

describe('groupByAccount', () => {
  it('is empty when nothing is set up and nothing was found', () => {
    expect(groupByAccount({ identities: [], aliases: {}, now: BEFORE_CUTOFF })).toEqual([]);
  });

  it('groups addresses under their Gmail account, in the order first seen', () => {
    const a1 = identity('1', 'a@gmail.com', 'a@one.example');
    const b1 = identity('2', 'b@gmail.com', 'b@two.example');
    const a2 = identity('3', 'A@gmail.com', 'a@three.example');
    const groups = groupByAccount({ identities: [a1, b1, a2], aliases: {}, now: BEFORE_CUTOFF });
    expect(groups.map((group) => group.gmailAccount)).toEqual(['a@gmail.com', 'b@gmail.com']);
    expect(groups[0]?.identities).toEqual([a1, a2]);
  });

  it('lists the aliases Gmail still sends that ehlo does not have', () => {
    const groups = groupByAccount({
      identities: [identity('1', 'a@gmail.com', 'a@one.example')],
      aliases: {
        'a@gmail.com': [
          { address: 'a@gmail.com', name: 'A' },
          { address: 'A@One.example', name: 'A' },
          { address: 'old@two.example', name: 'Old' },
        ],
      },
      now: BEFORE_CUTOFF,
    });
    expect(groups[0]?.awaiting).toEqual([{ address: 'old@two.example', name: 'Old' }]);
  });

  it('includes an account that has only aliases waiting', () => {
    const groups = groupByAccount({
      identities: [],
      aliases: { 'b@gmail.com': [{ address: 'b@two.example', name: 'B' }] },
      now: BEFORE_CUTOFF,
    });
    expect(groups).toEqual([
      {
        gmailAccount: 'b@gmail.com',
        identities: [],
        awaiting: [{ address: 'b@two.example', name: 'B' }],
      },
    ]);
  });

  it('leaves out an account with nothing to show', () => {
    const groups = groupByAccount({
      identities: [],
      aliases: { 'b@gmail.com': [{ address: 'b@gmail.com', name: 'B' }] },
      now: BEFORE_CUTOFF,
    });
    expect(groups).toEqual([]);
  });

  it('stops offering aliases once Gmail has stopped sending them', () => {
    const groups = groupByAccount({
      identities: [],
      aliases: { 'b@gmail.com': [{ address: 'b@two.example', name: 'B' }] },
      now: AFTER_CUTOFF,
    });
    expect(groups).toEqual([]);
  });
});
