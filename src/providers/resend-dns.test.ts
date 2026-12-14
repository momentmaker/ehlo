import { describe, expect, it } from 'vitest';
import { RESEND_DNS_RULES } from './resend-dns';

const [dkim, spf] = RESEND_DNS_RULES;

describe('the records Resend needs', () => {
  it('are the signing record and the bounce record, in that order', () => {
    expect(RESEND_DNS_RULES.map((rule) => rule.key)).toEqual(['dkim', 'spf']);
  });

  it('looks for the signing record where Resend puts it', () => {
    expect(dkim?.names('example.com')).toEqual(['resend._domainkey.example.com']);
    expect(dkim?.matches('p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCB')).toBe(true);
    expect(dkim?.matches('v=DKIM1; k=rsa; p=MIGfMA0GCSqGSIb3')).toBe(true);
    expect(dkim?.matches('v=spf1 include:amazonses.com ~all')).toBe(false);
    expect(dkim?.whenAbsent).toBe('missing');
  });

  it('looks for the bounce record under send, and treats its absence as unclear', () => {
    expect(spf?.names('example.com')).toEqual(['send.example.com', 'rsend.example.com']);
    expect(spf?.matches('v=spf1 include:amazonses.com ~all')).toBe(true);
    expect(spf?.matches('V=SPF1 ip4:192.0.2.1 ~all')).toBe(true);
    expect(spf?.matches('p=MIGfMA0G')).toBe(false);
    expect(spf?.whenAbsent).toBe('unclear');
  });

  it('does not take a policy record for a signing key', () => {
    expect(dkim?.matches('v=DMARC1; p=none;')).toBe(false);
    expect(dkim?.matches(' v=dmarc1; p=reject; rua=mailto:a@example.com')).toBe(false);
  });

  it('names the domain in its advice', () => {
    expect(dkim?.advice('example.com')).toContain('example.com');
    expect(spf?.advice('example.com')).toContain('send.example.com');
  });
});
