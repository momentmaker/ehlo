import { describe, expect, it } from 'vitest';
import { providerLabel, PROVIDERS } from './registry';

describe('provider registry', () => {
  it('names Resend', () => {
    expect(providerLabel('resend')).toBe('Resend');
  });

  it('builds a provider that can send', () => {
    const provider = PROVIDERS.resend.create(async () => new Response('{}'));
    expect(typeof provider.send).toBe('function');
  });
});
