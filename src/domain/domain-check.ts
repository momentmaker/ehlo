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
  // What to say when the record turned up at a later name than the first.
  foundElsewhere?(domain: string, name: string): string;
}

export interface CheckLine {
  key: CheckKey;
  label: string;
  state: CheckState;
  // Where the record was found, or the first place it was looked for.
  name: string;
  advice: string | null;
  // False when the DNS service had no answer for a name and the record was not found elsewhere.
  answered: boolean;
}

export interface DomainCheck {
  at: number;
  domain: string;
  lines: CheckLine[];
}

const KEYS: readonly string[] = ['dkim', 'spf', 'dmarc'];
const STATES: readonly string[] = ['found', 'missing', 'unclear'];

function isCheckLine(value: unknown): value is CheckLine {
  if (typeof value !== 'object' || value === null) return false;
  const line = value as Record<string, unknown>;
  return (
    typeof line.key === 'string' &&
    KEYS.includes(line.key) &&
    typeof line.state === 'string' &&
    STATES.includes(line.state) &&
    typeof line.label === 'string' &&
    typeof line.name === 'string' &&
    (line.advice === null || typeof line.advice === 'string') &&
    typeof line.answered === 'boolean'
  );
}

// Stored checks outlive the version that wrote them, so what is read back is not taken on trust.
export function isDomainCheck(value: unknown): value is DomainCheck {
  if (typeof value !== 'object' || value === null) return false;
  const check = value as Record<string, unknown>;
  return (
    typeof check.at === 'number' &&
    Number.isFinite(check.at) &&
    typeof check.domain === 'string' &&
    Array.isArray(check.lines) &&
    check.lines.every(isCheckLine)
  );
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
  // Without the list of public suffixes ehlo cannot tell "example.com" from "uk.com", so it says
  // where the record was found and leaves the judgment to the person who knows.
  foundElsewhere: (domain, name) => {
    const parent = name.replace(/^_dmarc\./, '');
    return `Found at ${parent}, not at ${domain} itself. That covers ${domain} only if ${parent} is your own domain. If it is not, add a TXT record at _dmarc.${domain} with the value v=DMARC1; p=none;`;
  },
};

const NO_ANSWER = 'The DNS service had no answer for this name. Try again in a minute.';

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
      const elsewhere = name !== names[0] && rule.foundElsewhere;
      return {
        key: rule.key,
        label: rule.label,
        state: 'found',
        name,
        advice: elsewhere ? elsewhere(domain, name) : null,
        answered: true,
      };
    }
  }
  return {
    key: rule.key,
    label: rule.label,
    state: unanswered ? 'unclear' : rule.whenAbsent,
    name: names[0] ?? domain,
    advice: unanswered ? NO_ANSWER : rule.advice(domain),
    answered: !unanswered,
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
