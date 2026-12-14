import { describe, expect, it } from 'vitest';
import { providerLabel, PROVIDERS } from './registry';
import { RESEND_DNS_RULES } from './resend-dns';

describe('provider registry', () => {
  it('names Resend', () => {
    expect(providerLabel('resend')).toBe('Resend');
  });

  it('builds a provider that can send', () => {
    const provider = PROVIDERS.resend.create(async () => new Response('{}'));
    expect(typeof provider.send).toBe('function');
  });

  it('knows which DNS records each provider needs', () => {
    expect(PROVIDERS.resend.dnsRules).toBe(RESEND_DNS_RULES);
  });
});
