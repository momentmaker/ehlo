import { sameAddress } from '../settings/schema';
import type { Connection, Identity, TestOutcome } from '../types';

export type HealthLevel = 'ok' | 'bad' | 'none';

export interface Health {
  level: HealthLevel;
  // A word or two, for a chip in the panel.
  label: string;
  // The longer form, for the address card.
  detail: string;
  needsAttention: boolean;
}

export interface HealthInput {
  connection: Connection | undefined;
  lastTest: TestOutcome | undefined;
  now: number;
}

export interface AccountHealthInput {
  gmailAccount: string;
  identities: Identity[];
  connections: Connection[];
  lastTests: Record<string, TestOutcome>;
  now: number;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function counted(amount: number, unit: string): string {
  return `${amount} ${unit}${amount === 1 ? '' : 's'} ago`;
}

export function ago(at: number, now: number): string {
  const elapsed = Math.max(0, now - at);
  if (elapsed < MINUTE) return 'just now';
  if (elapsed < HOUR) return counted(Math.floor(elapsed / MINUTE), 'minute');
  if (elapsed < DAY) return counted(Math.floor(elapsed / HOUR), 'hour');
  return counted(Math.floor(elapsed / DAY), 'day');
}

// A test that Resend accepted is "sent", not "passed": whether it reached the inbox or the spam
// folder is the receiving side's decision, and ehlo cannot see it.
export function addressHealth({ connection, lastTest, now }: HealthInput): Health {
  if (!connection || connection.apiKey === '') {
    return { level: 'bad', label: 'no key', detail: 'no key', needsAttention: true };
  }
  if (!lastTest) {
    return { level: 'none', label: 'not tested', detail: 'not tested yet', needsAttention: false };
  }
  const when = ago(lastTest.at, now);
  return lastTest.ok
    ? { level: 'ok', label: 'ready', detail: `test sent · ${when}`, needsAttention: false }
    : { level: 'bad', label: 'test failed', detail: `test failed · ${when}`, needsAttention: true };
}

export function accountNeedsAttention(input: AccountHealthInput): boolean {
  return input.identities
    .filter((identity) => sameAddress(identity.gmailAccount, input.gmailAccount))
    .some(
      (identity) =>
        addressHealth({
          connection: input.connections.find(
            (connection) => connection.id === identity.connectionId,
          ),
          lastTest: input.lastTests[identity.id],
          now: input.now,
        }).needsAttention,
    );
}
