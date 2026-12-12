import type { Contact } from '../types';

const NEEDS_QUOTING = /[()<>[\]:;@\\,."]/;

export function formatAddress(contact: Contact): string {
  const name = contact.name.replace(/[\r\n]+/g, ' ').trim();
  if (name === '' || name === contact.address) return contact.address;
  if (!NEEDS_QUOTING.test(name)) return `${name} <${contact.address}>`;
  const escaped = name.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `"${escaped}" <${contact.address}>`;
}
