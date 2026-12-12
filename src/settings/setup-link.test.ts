import { describe, expect, it } from 'vitest';
import { parseSetupFragment, setupFragment } from './setup-link';

const REQUEST = { gmailAccount: 'me@gmail.com', address: 'old@elsewhere.org', name: 'Me & Old' };

describe('setup link', () => {
  it('survives the round trip, including awkward characters in the name', () => {
    expect(parseSetupFragment(setupFragment(REQUEST))).toEqual(REQUEST);
  });

  it('starts with a hash so it can be appended to the options page address', () => {
    expect(setupFragment(REQUEST).startsWith('#setup=1&')).toBe(true);
  });

  it.each(['', '#', '#other=1', '#setup=1&account=nope&address=old@elsewhere.org'])(
    'reads %j as no request',
    (fragment) => {
      expect(parseSetupFragment(fragment)).toBeNull();
    },
  );
});
