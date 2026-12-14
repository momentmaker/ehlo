import type { DnsRule } from '../domain/domain-check';

// From Resend's documentation, read on 2026-12-13. Resend lets the "send" name be changed, so a
// record that is not there may simply live elsewhere.
// A DMARC record carries p= as well, and a wildcard TXT record would put one at the signing name.
function isSigningKey(record: string): boolean {
  const text = record.trim();
  if (/^v=/i.test(text) && !/^v=DKIM1\b/i.test(text)) return false;
  return /(^|;)\s*p=[A-Za-z0-9+/]/.test(text);
}

export const RESEND_DNS_RULES: DnsRule[] = [
  {
    key: 'dkim',
    label: 'DKIM',
    names: (domain) => [`resend._domainkey.${domain}`],
    matches: isSigningKey,
    whenAbsent: 'missing',
    advice: (domain) =>
      `Resend's Domains page lists a TXT record named resend._domainkey for ${domain}. Add it where the domain's DNS is managed.`,
  },
  {
    key: 'spf',
    label: 'SPF',
    // Domains added to Resend more recently use rsend as well as send.
    names: (domain) => [`send.${domain}`, `rsend.${domain}`],
    matches: (record) => /^v=spf1\b/i.test(record.trim()),
    whenAbsent: 'unclear',
    advice: (domain) =>
      `No SPF record was found at send.${domain} or rsend.${domain}. That is fine if Resend's Domains page shows another name for it. Otherwise add the records listed there.`,
  },
];
