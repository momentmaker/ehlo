import {
  ADDRESS_COLORS,
  createConnection,
  createIdentity,
  markDefault,
  pickColor,
  sameAddress,
  validateIdentity,
} from '../settings/schema';
import type { IdentityInput } from '../settings/schema';
import type { Connection, Identity } from '../types';

// The "Send through" choice that means a key typed into this form.
export const NEW_KEY = '';

export interface AddressFormValues {
  gmailAccount: string;
  address: string;
  displayName: string;
  replyTo: string;
  color: string;
  isDefault: boolean;
  connectionId: string;
  newKey: string;
  // Cleaned HTML, or '' for no signature.
  signatureHtml: string;
}

export interface Stored {
  identities: Identity[];
  connections: Connection[];
}

function domainOf(address: string): string {
  return address.slice(address.lastIndexOf('@') + 1);
}

function identityInput(values: AddressFormValues): IdentityInput {
  const replyTo = values.replyTo.trim();
  return {
    gmailAccount: values.gmailAccount.trim().toLowerCase(),
    address: values.address.trim(),
    displayName: values.displayName.trim(),
    replyTo: replyTo === '' ? null : replyTo,
    signatureHtml: values.signatureHtml === '' ? null : values.signatureHtml,
  };
}

export function suggestedColor(identities: Identity[], gmailAccount: string): string {
  return pickColor(
    identities
      .filter((identity) => sameAddress(identity.gmailAccount, gmailAccount))
      .map((identity) => identity.color),
  );
}

export function blankForm(
  stored: Stored,
  prefill: Partial<AddressFormValues> = {},
): AddressFormValues {
  const gmailAccount = prefill.gmailAccount ?? '';
  return {
    gmailAccount,
    address: '',
    displayName: '',
    replyTo: '',
    color: suggestedColor(stored.identities, gmailAccount),
    isDefault: false,
    connectionId: stored.connections[0]?.id ?? NEW_KEY,
    newKey: '',
    signatureHtml: '',
    ...prefill,
  };
}

export function formValuesFor(identity: Identity): AddressFormValues {
  return {
    gmailAccount: identity.gmailAccount,
    address: identity.address,
    displayName: identity.displayName,
    replyTo: identity.replyTo ?? '',
    color: identity.color,
    isDefault: identity.isDefault,
    connectionId: identity.connectionId,
    newKey: '',
    signatureHtml: identity.signatureHtml ?? '',
  };
}

export function validateAddressForm(
  values: AddressFormValues,
  stored: Stored,
  editingId: string | null,
): string | null {
  if (editingId !== null && !stored.identities.some((identity) => identity.id === editingId)) {
    return 'This address was removed in another tab. Close this form and add it again.';
  }
  const others = stored.identities.filter((identity) => identity.id !== editingId);
  const problem = validateIdentity(identityInput(values), others);
  if (problem !== null) return problem;
  if (!(ADDRESS_COLORS as readonly string[]).includes(values.color)) {
    return 'Choose one of the colors.';
  }
  if (values.connectionId === NEW_KEY) {
    return values.newKey.trim() === '' ? 'Enter the Resend API key for this address.' : null;
  }
  return stored.connections.some((connection) => connection.id === values.connectionId)
    ? null
    : 'That key is no longer in ehlo. Choose another, or enter a new key.';
}

// Call only with values that validateAddressForm accepted against the same stored data.
export function applyAddressForm(
  values: AddressFormValues,
  stored: Stored,
  editingId: string | null,
  ids: { identity: string; connection: string },
): Stored {
  const input = identityInput(values);
  let connections = stored.connections;
  let connectionId = values.connectionId;
  if (connectionId === NEW_KEY) {
    const created = createConnection(
      { label: domainOf(input.address), apiKey: values.newKey },
      ids.connection,
    );
    connections = [...connections, created];
    connectionId = created.id;
  }

  const link = { connectionId, color: values.color };
  const identities =
    editingId === null
      ? [...stored.identities, createIdentity(input, ids.identity, link)]
      : stored.identities.map((identity) =>
          identity.id === editingId ? { ...identity, ...input, ...link } : identity,
        );
  return {
    identities: markDefault(identities, editingId ?? ids.identity, values.isDefault),
    connections,
  };
}
