export type CheckKey = 'dkim' | 'spf' | 'dmarc';
export type CheckState = 'found' | 'missing' | 'unclear';

export interface DnsRule {
  key: CheckKey;
  label: string;
  // The names to try, in order. The first that holds a matching record wins.
  names(domain: string): string[];
  matches(record: string): boolean;
  // 'unclear' is for a record a provider lets the user put elsewhere.
  whenAbsent: 'missing' | 'unclear';
  advice(domain: string): string;
}

export interface CheckLine {
  key: CheckKey;
  label: string;
  state: CheckState;
  // Where the record was found, or the first place it was looked for.
  name: string;
  advice: string | null;
}

export interface DomainCheck {
  at: number;
  domain: string;
  lines: CheckLine[];
}

// Resolves to the TXT records at a name, or null when the DNS service had no usable answer.
// Rejects when the service could not be reached.
export type TxtLookup = (name: string) => Promise<string[] | null>;

export function domainOf(address: string): string {
  return address
    .slice(address.lastIndexOf('@') + 1)
    .trim()
    .toLowerCase();
}

function withParents(domain: string): string[] {
  const labels = domain.split('.');
  const domains: string[] = [];
  for (let from = 0; labels.length - from >= 2; from += 1)
    domains.push(labels.slice(from).join('.'));
  return domains;
}

// A subdomain without a record of its own takes its parent's, so each parent is tried in turn.
export const DMARC_RULE: DnsRule = {
  key: 'dmarc',
  label: 'DMARC',
  names: (domain) => withParents(domain).map((parent) => `_dmarc.${parent}`),
  matches: (record) => /^v=DMARC1\b/i.test(record.trim()),
  whenAbsent: 'missing',
  advice: (domain) => `Add a TXT record at _dmarc.${domain} with the value v=DMARC1; p=none;`,
};

async function checkRule(rule: DnsRule, domain: string, lookup: TxtLookup): Promise<CheckLine> {
  const names = rule.names(domain);
  let unanswered = false;
  for (const name of names) {
    const records = await lookup(name);
    if (records === null) {
      unanswered = true;
      continue;
    }
    if (records.some((record) => rule.matches(record))) {
      return { key: rule.key, label: rule.label, state: 'found', name, advice: null };
    }
  }
  return {
    key: rule.key,
    label: rule.label,
    state: unanswered ? 'unclear' : rule.whenAbsent,
    name: names[0] ?? domain,
    advice: rule.advice(domain),
  };
}

export async function checkDomain(
  domain: string,
  rules: DnsRule[],
  lookup: TxtLookup,
  now: number,
): Promise<DomainCheck> {
  const lines: CheckLine[] = [];
  for (const rule of rules) lines.push(await checkRule(rule, domain, lookup));
  return { at: now, domain, lines };
}
