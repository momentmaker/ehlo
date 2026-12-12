import type { Identity, SendFailure } from '../types';

function domainOf(address: string): string {
  return address.slice(address.lastIndexOf('@') + 1);
}

export function describeFailure(failure: SendFailure, identity: Identity): string {
  switch (failure.kind) {
    case 'auth':
      return "Resend rejected the API key. Check it in ehlo's options.";
    case 'domain':
      return `Resend says ${domainOf(identity.address)} is not verified for sending.`;
    case 'rejected':
      return `Resend rejected the message: ${failure.detail}`;
    case 'rate_limited':
      return "Resend's sending limit was reached. Try again shortly.";
    case 'network':
      return 'Could not reach Resend. Nothing was sent as far as ehlo can tell.';
    case 'too_large':
      return 'Attachments total more than 25 MB, so nothing was sent.';
    case 'attachment_read':
      return `ehlo could not download an attachment from Gmail, so nothing was sent. ${failure.detail}`;
    case 'invalid_draft':
      return `ehlo could not assemble this message, so nothing was sent. ${failure.detail}`;
    case 'not_configured':
      return "This address or the Resend key is no longer set up in ehlo's options.";
  }
}
