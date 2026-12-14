import type {
  Contact,
  Draft,
  Identity,
  OutgoingAttachment,
  OutgoingMessage,
  ReplyContext,
} from '../types';
import { blindCopyAddress } from './blind-copy';
import { formatAddress } from './format-address';
import { htmlToPlainText } from './plain-text';
import { buildThreadingHeaders } from './threading';

export class MessageBuildError extends Error {}

export interface BuildMessageInput {
  draft: Draft;
  identity: Identity;
  reply: ReplyContext | null;
  // The Gmail account that gets a blind copy, at its +ehlo address. Null for no copy.
  copyFor: string | null;
  attachments: OutgoingAttachment[];
}

const UNUSABLE_IN_ADDRESS = /[\s<>]/;

function formatRecipients(contacts: Contact[]): string[] {
  return contacts.map((contact) => {
    if (contact.address === '' || UNUSABLE_IN_ADDRESS.test(contact.address)) {
      throw new MessageBuildError(`"${contact.address}" is not a usable recipient address.`);
    }
    return formatAddress(contact);
  });
}

function isRecipient(draft: Draft, address: string): boolean {
  const wanted = address.toLowerCase();
  return [...draft.to, ...draft.cc, ...draft.bcc].some(
    (contact) => contact.address.toLowerCase() === wanted,
  );
}

function rewriteInlineImages(html: string, draft: Draft): string {
  let rewritten = html;
  for (const image of draft.inlineImages) {
    rewritten = rewritten.split(image.blobUrl).join(`cid:${image.contentId}`);
  }
  rewritten = rewritten.replace(/\sdata-surl="[^"]*"/g, '');
  if (/src="blob:/.test(rewritten)) {
    throw new MessageBuildError('The message contains an inline image ehlo could not read.');
  }
  return rewritten;
}

export function buildMessage(input: BuildMessageInput): OutgoingMessage {
  const { draft, identity, reply, copyFor, attachments } = input;
  const html = rewriteInlineImages(draft.bodyHtml + draft.quotedHtml, draft);

  const bcc = formatRecipients(draft.bcc);
  if (copyFor !== null) {
    const copyAddress = blindCopyAddress(copyFor);
    if (!isRecipient(draft, copyFor) && !isRecipient(draft, copyAddress)) bcc.push(copyAddress);
  }

  const inline: OutgoingAttachment[] = draft.inlineImages.map((image) => ({
    filename: image.filename,
    contentType: image.contentType,
    base64: image.base64,
    contentId: image.contentId,
  }));

  return {
    from: formatAddress({ name: identity.displayName, address: identity.address }),
    to: formatRecipients(draft.to),
    cc: formatRecipients(draft.cc),
    bcc,
    replyTo: identity.replyTo,
    subject: draft.subject,
    html,
    text: htmlToPlainText(html),
    headers: buildThreadingHeaders(reply),
    attachments: [...inline, ...attachments],
  };
}
