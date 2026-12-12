import { describe, expect, it } from 'vitest';
import { GMAIL, WORK } from '../testing/fixtures';
import { pickInitialFrom } from './pick-from';

const OTHER = { ...WORK, id: 'id-other', address: 'sales@example.com' };

describe('pickInitialFrom', () => {
  it('picks the Gmail address when nothing else applies', () => {
    expect(
      pickInitialFrom({ identities: [WORK], gmailAccount: GMAIL, originalRecipients: [] }),
    ).toBe(GMAIL);
  });

  it('picks the default identity', () => {
    const identities = [WORK, { ...OTHER, isDefault: true }];
    expect(pickInitialFrom({ identities, gmailAccount: GMAIL, originalRecipients: [] })).toBe(
      'sales@example.com',
    );
  });

  it('prefers the identity the original message was sent to over the default', () => {
    const identities = [WORK, { ...OTHER, isDefault: true }];
    expect(
      pickInitialFrom({
        identities,
        gmailAccount: GMAIL,
        originalRecipients: ['someone@example.org', 'ME@example.com'],
      }),
    ).toBe('me@example.com');
  });
});
