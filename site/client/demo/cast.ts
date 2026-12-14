import { buildFromEntries, type FromEntry } from '../../../src/send/from-entries';
import type { ComposeIdentity } from '../../../src/types';

export interface Cast {
  gmailAccount: string;
  identities: ComposeIdentity[];
  gmailSignature: string;
  entries: FromEntry[];
}

const GMAIL_ACCOUNT = 'you@gmail.com';

function identity(
  id: string,
  address: string,
  displayName: string,
  color: string,
  signatureHtml: string,
): ComposeIdentity {
  return {
    id,
    gmailAccount: GMAIL_ACCOUNT,
    address,
    displayName,
    replyTo: null,
    isDefault: id === 'ada',
    connectionId: 'demo',
    color,
    signatureHtml,
    providerLabel: 'Resend',
    ready: true,
  };
}

// The domain comes from readDomain, so it holds nothing that could be markup.
export function demoCast(domain: string, now: number): Cast {
  const identities = [
    identity(
      'ada',
      `ada@${domain}`,
      'Ada Lovelace',
      '#ff5a36',
      `<div><b>Ada Lovelace</b><br>${domain}</div>`,
    ),
    identity(
      'engines',
      `hello@${domain}`,
      'Analytical Engines',
      '#188038',
      `<div><b>Analytical Engines</b><br>Numbers, woven.<br>hello@${domain}</div>`,
    ),
  ];
  return {
    gmailAccount: GMAIL_ACCOUNT,
    identities,
    gmailSignature: '<div>Ada<br>Sent from Gmail</div>',
    entries: buildFromEntries({
      gmailAccount: GMAIL_ACCOUNT,
      identities,
      gmailAliases: [{ address: GMAIL_ACCOUNT, name: 'Ada Lovelace' }],
      now,
    }),
  };
}
