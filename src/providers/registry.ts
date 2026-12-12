import type { ProviderName } from '../types';
import type { Provider } from './provider';
import { createResendProvider } from './resend';

export interface ProviderEntry {
  label: string;
  create(fetchFn: typeof fetch): Provider;
}

export const PROVIDERS: Record<ProviderName, ProviderEntry> = {
  resend: { label: 'Resend', create: createResendProvider },
};

export function providerLabel(name: ProviderName): string {
  return PROVIDERS[name].label;
}
