export const DEFAULT_DOMAIN = 'yourdomain.com';

const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const LONGEST_NAME = 253;

// The only way typed text becomes part of the page. What comes out holds nothing but lowercase
// letters, digits, hyphens and dots, so it is safe wherever an address is written.
export function readDomain(typed: string): string | null {
  const name = typed
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/^[^@\s]*@/, '')
    .replace(/\.$/, '');
  const labels = name.split('.');
  if (name.length > LONGEST_NAME || labels.length < 2) return null;
  if (!labels.every((label) => LABEL.test(label))) return null;
  // All digits at the end is an IP address, not a name.
  return /^\d+$/.test(labels[labels.length - 1] ?? '') ? null : name;
}

export interface DomainStore {
  get(): string;
  // False when the text was neither empty nor a domain. The example domain is used either way.
  set(typed: string): boolean;
  onChange(listener: (domain: string) => void): void;
}

// Memory only: nothing here is stored, put in the address bar or sent anywhere.
export function createDomainStore(): DomainStore {
  let current = DEFAULT_DOMAIN;
  const listeners: ((domain: string) => void)[] = [];
  return {
    get: () => current,
    set(typed) {
      const read = readDomain(typed);
      const next = read ?? DEFAULT_DOMAIN;
      if (next !== current) {
        current = next;
        for (const listener of listeners) listener(current);
      }
      return read !== null || typed.trim() === '';
    },
    onChange(listener) {
      listeners.push(listener);
    },
  };
}

export function withDomain(template: string, domain: string): string {
  return template.replaceAll('%', domain);
}
