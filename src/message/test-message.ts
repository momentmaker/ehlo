import type { Identity, OutgoingMessage } from '../types';
import { formatAddress } from './format-address';

export function buildTestMessage(identity: Identity): OutgoingMessage {
  const line = `This is a test from ehlo, sent as ${identity.address} through Resend.`;
  const outcome = 'If it arrived, sending is set up correctly.';
  return {
    from: formatAddress({ name: identity.displayName, address: identity.address }),
    to: [identity.gmailAccount],
    cc: [],
    bcc: [],
    replyTo: identity.replyTo,
    subject: 'ehlo test message',
    html: `<p>${line}</p><p>${outcome}</p>`,
    text: `${line}\n\n${outcome}`,
    headers: {},
    attachments: [],
  };
}
