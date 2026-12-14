import type { DnsRule } from '../domain/domain-check';
import type { ProviderName } from '../types';
import type { Provider } from './provider';
import { createResendProvider } from './resend';
import { RESEND_DNS_RULES } from './resend-dns';

export interface ProviderEntry {
  label: string;
  create(fetchFn: typeof fetch): Provider;
  // The DNS records this provider needs before it can send for a domain.
  dnsRules: DnsRule[];
}

export const PROVIDERS: Record<ProviderName, ProviderEntry> = {
  resend: { label: 'Resend', create: createResendProvider, dnsRules: RESEND_DNS_RULES },
};

export function providerLabel(name: ProviderName): string {
  return PROVIDERS[name].label;
}
