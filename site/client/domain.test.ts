import { describe, expect, it } from 'vitest';
import { createDomainStore, DEFAULT_DOMAIN, readDomain, withDomain } from './domain';

describe('readDomain', () => {
  it.each([
    ['example.org', 'example.org'],
    ['  Example.ORG  ', 'example.org'],
    ['mail.example.co.uk', 'mail.example.co.uk'],
    ['ada@example.org', 'example.org'],
    ['https://example.org/pricing?x=1#top', 'example.org'],
    ['example.org.', 'example.org'],
    ['xn--bcher-kva.example', 'xn--bcher-kva.example'],
  ])('reads %j as %j', (typed, domain) => {
    expect(readDomain(typed)).toBe(domain);
  });

  it.each([
    [''],
    ['   '],
    ['localhost'],
    ['example'],
    ['-bad.example.org'],
    ['bad-.example.org'],
    ['exa mple.org'],
    ['example..org'],
    ['<b>example.org</b>'],
    ['"><img src=x onerror=alert(1)>.org'],
    ['192.168.1.1'],
    ['bücher.example'],
    [`${'a'.repeat(64)}.example.org`],
    [`${'a.'.repeat(130)}org`],
  ])('does not take %j for a domain', (typed) => {
    expect(readDomain(typed)).toBeNull();
  });
});

describe('createDomainStore', () => {
  it('starts with the example domain', () => {
    expect(createDomainStore().get()).toBe(DEFAULT_DOMAIN);
  });

  it('takes a domain and tells whoever listens, once per change', () => {
    const store = createDomainStore();
    const heard: string[] = [];
    store.onChange((domain) => heard.push(domain));
    expect(store.set('example.org')).toBe(true);
    store.set('EXAMPLE.org');
    expect(store.get()).toBe('example.org');
    expect(heard).toEqual(['example.org']);
  });

  it('goes back to the example for an empty box, which is not a mistake', () => {
    const store = createDomainStore();
    store.set('example.org');
    expect(store.set('')).toBe(true);
    expect(store.get()).toBe(DEFAULT_DOMAIN);
  });

  it('goes back to the example for something that is not a domain, and says so', () => {
    const store = createDomainStore();
    store.set('example.org');
    expect(store.set('not a domain')).toBe(false);
    expect(store.get()).toBe(DEFAULT_DOMAIN);
  });
});

describe('withDomain', () => {
  it('puts the domain wherever the template asks for it', () => {
    expect(withDomain('ada@% (%)', 'example.org')).toBe('ada@example.org (example.org)');
  });
});
