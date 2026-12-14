import { readTxtAnswer } from './dns-answer';
import type { TxtLookup } from './domain-check';

const ENDPOINT = 'https://dns.google/resolve';
const ANSWER_WITHIN_MS = 10_000;

// Google's public DNS service answers requests from any page, so ehlo needs no permission for
// it. The request carries a domain name and nothing else.
export function createTxtLookup(fetchFn: typeof fetch): TxtLookup {
  return async (name) => {
    const response = await fetchFn(`${ENDPOINT}?name=${encodeURIComponent(name)}&type=TXT`, {
      signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
    });
    if (!response.ok) throw new Error(`The DNS service answered with status ${response.status}.`);
    return readTxtAnswer(await response.json());
  };
}
