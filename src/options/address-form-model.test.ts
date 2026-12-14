import { describe, expect, it } from 'vitest';
import type { Connection, Identity } from '../types';
import {
  applyAddressForm,
  blankForm,
  formValuesFor,
  NEW_KEY,
  suggestedColor,
  validateAddressForm,
} from './address-form-model';
import type { AddressFormValues, Stored } from './address-form-model';

const KEY: Connection = { id: 'c1', provider: 'resend', label: 'one.example', apiKey: 're_1' };
const FIRST: Identity = {
  id: 'i1',
  gmailAccount: 'me@gmail.com',
  address: 'me@one.example',
  displayName: 'Me One',
  replyTo: null,
  isDefault: true,
  connectionId: 'c1',
  color: '#1a73e8',
};
const STORED: Stored = { identities: [FIRST], connections: [KEY] };
const IDS = { identity: 'new-identity', connection: 'new-connection' };

function values(overrides: Partial<AddressFormValues> = {}): AddressFormValues {
  return {
    gmailAccount: 'me@gmail.com',
    address: 'me@two.example',
    displayName: 'Me Two',
    replyTo: '',
    color: '#d93025',
    isDefault: false,
    connectionId: 'c1',
    newKey: '',
    signatureHtml: '',
    ...overrides,
  };
}

describe('blankForm', () => {
  it('asks for a new key when there is no connection yet', () => {
    expect(blankForm({ identities: [], connections: [] }).connectionId).toBe(NEW_KEY);
  });

  it('offers the first connection and a color the account does not use yet', () => {
    const form = blankForm(STORED, { gmailAccount: 'me@gmail.com' });
    expect(form.connectionId).toBe('c1');
    expect(form.color).toBe('#d93025');
  });

  it('carries what Gmail already knows about an alias', () => {
    const form = blankForm(STORED, {
      gmailAccount: 'me@gmail.com',
      address: 'a@b.example',
      displayName: 'A',
    });
    expect(form).toMatchObject({ address: 'a@b.example', displayName: 'A', isDefault: false });
  });
});

describe('formValuesFor', () => {
  it('fills the form from a stored address', () => {
    expect(formValuesFor({ ...FIRST, replyTo: 'r@one.example' })).toEqual({
      gmailAccount: 'me@gmail.com',
      address: 'me@one.example',
      displayName: 'Me One',
      replyTo: 'r@one.example',
      color: '#1a73e8',
      isDefault: true,
      connectionId: 'c1',
      newKey: '',
      signatureHtml: '',
    });
  });
});

describe('validateAddressForm', () => {
  it('accepts a complete form', () => {
    expect(validateAddressForm(values(), STORED, null)).toBeNull();
  });

  it('reports what the address rules report', () => {
    expect(validateAddressForm(values({ address: 'nope' }), STORED, null)).toBe(
      'Enter a valid sending address.',
    );
  });

  it('refuses an address the account already has', () => {
    expect(validateAddressForm(values({ address: 'ME@one.example' }), STORED, null)).toBe(
      'That address is already set up for this Gmail account.',
    );
  });

  it('lets an address keep its own address when edited', () => {
    expect(validateAddressForm(values({ address: 'me@one.example' }), STORED, 'i1')).toBeNull();
  });

  it('refuses an edit of an address that no longer exists', () => {
    expect(validateAddressForm(values(), STORED, 'gone')).toBe(
      'This address was removed in another tab. Close this form and add it again.',
    );
  });

  it('refuses a color outside the palette', () => {
    expect(validateAddressForm(values({ color: 'red' }), STORED, null)).toBe(
      'Choose one of the colors.',
    );
  });

  it('asks for the key when a new key was chosen and left empty', () => {
    expect(validateAddressForm(values({ connectionId: NEW_KEY, newKey: '  ' }), STORED, null)).toBe(
      'Enter the Resend API key for this address.',
    );
  });

  it('refuses a connection that no longer exists', () => {
    expect(validateAddressForm(values({ connectionId: 'gone' }), STORED, null)).toBe(
      'That key is no longer in ehlo. Choose another, or enter a new key.',
    );
  });
});

describe('applyAddressForm', () => {
  it('adds an address that uses an existing connection', () => {
    const next = applyAddressForm(values({ replyTo: ' r@two.example ' }), STORED, null, IDS);
    expect(next.connections).toEqual([KEY]);
    expect(next.identities[1]).toEqual({
      id: 'new-identity',
      gmailAccount: 'me@gmail.com',
      address: 'me@two.example',
      displayName: 'Me Two',
      replyTo: 'r@two.example',
      isDefault: false,
      connectionId: 'c1',
      color: '#d93025',
      signatureHtml: null,
    });
    expect(next.identities[0]).toEqual(FIRST);
  });

  it('creates a connection for a new key, labeled with the domain', () => {
    const next = applyAddressForm(
      values({ connectionId: NEW_KEY, newKey: ' re_2 ' }),
      STORED,
      null,
      IDS,
    );
    expect(next.connections[1]).toEqual({
      id: 'new-connection',
      provider: 'resend',
      label: 'two.example',
      apiKey: 're_2',
    });
    expect(next.identities[1]?.connectionId).toBe('new-connection');
  });

  it('stores the Gmail account in lower case', () => {
    const next = applyAddressForm(values({ gmailAccount: ' Me@Gmail.com ' }), STORED, null, IDS);
    expect(next.identities[1]?.gmailAccount).toBe('me@gmail.com');
  });

  it('makes the new address the only default of its account', () => {
    const next = applyAddressForm(values({ isDefault: true }), STORED, null, IDS);
    expect(next.identities.map((identity) => identity.isDefault)).toEqual([false, true]);
  });

  it('changes an existing address in place, keeping its id', () => {
    const next = applyAddressForm(
      values({
        address: 'me@one.example',
        displayName: 'Renamed',
        color: '#188038',
        isDefault: false,
      }),
      STORED,
      'i1',
      IDS,
    );
    expect(next.identities).toEqual([
      {
        ...FIRST,
        displayName: 'Renamed',
        color: '#188038',
        isDefault: false,
        signatureHtml: null,
      },
    ]);
  });
});

describe('suggestedColor', () => {
  it('is the first color the account does not use yet, whatever the letter case', () => {
    expect(suggestedColor([FIRST], 'ME@gmail.com')).toBe('#d93025');
  });

  it("does not count another account's colors", () => {
    expect(suggestedColor([FIRST], 'other@gmail.com')).toBe('#1a73e8');
  });
});

describe('the signature of an address', () => {
  it('fills the form with the stored signature, and with none for an older address', () => {
    expect(formValuesFor({ ...FIRST, signatureHtml: '<div>Me</div>' }).signatureHtml).toBe(
      '<div>Me</div>',
    );
    expect(formValuesFor({ ...FIRST, signatureHtml: null }).signatureHtml).toBe('');
    expect(formValuesFor(FIRST).signatureHtml).toBe('');
  });

  it('starts a new address without a signature', () => {
    expect(blankForm(STORED).signatureHtml).toBe('');
  });

  it('refuses a signature too long to keep', () => {
    expect(validateAddressForm(values({ signatureHtml: 'x'.repeat(20_001) }), STORED, null)).toBe(
      'That signature is too long for ehlo to keep. Shorten it and save again.',
    );
  });

  it('stores the signature with a new address', () => {
    const next = applyAddressForm(values({ signatureHtml: '<div>Me</div>' }), STORED, null, IDS);
    expect(next.identities[1]?.signatureHtml).toBe('<div>Me</div>');
  });

  it('changes and removes the signature of an existing address', () => {
    const signed: Stored = {
      ...STORED,
      identities: [{ ...FIRST, signatureHtml: '<div>Old</div>' }],
    };
    const edit = (signatureHtml: string) =>
      applyAddressForm(
        values({ address: FIRST.address, displayName: FIRST.displayName, signatureHtml }),
        signed,
        FIRST.id,
        IDS,
      ).identities[0]?.signatureHtml;
    expect(edit('<div>New</div>')).toBe('<div>New</div>');
    expect(edit('')).toBeNull();
  });
});
