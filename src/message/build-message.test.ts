import { describe, expect, it } from 'vitest';
import { draftWith, GMAIL, WORK } from '../testing/fixtures';
import type { OutgoingAttachment } from '../types';
import { buildMessage, MessageBuildError } from './build-message';

const base = { identity: WORK, reply: null, copyFor: null, attachments: [] };
const COPY = 'me+ehlo@gmail.com';

const INLINE = {
  contentId: 'ii_1',
  blobUrl: 'blob:https://mail.google.com/abc',
  filename: 'a.jpg',
  contentType: 'image/jpeg',
  base64: 'AAAA',
};

const PDF: OutgoingAttachment = {
  filename: 'a.pdf',
  contentType: 'application/pdf',
  base64: 'BBBB',
  contentId: null,
};

describe('buildMessage', () => {
  it('sets From to the identity display name and address', () => {
    expect(buildMessage({ ...base, draft: draftWith() }).from).toBe('Me Example <me@example.com>');
  });

  it('formats recipients with their names', () => {
    const draft = draftWith({ cc: [{ name: '', address: 'carol@example.org' }] });
    const message = buildMessage({ ...base, draft });
    expect(message.to).toEqual(['Bob <bob@example.org>']);
    expect(message.cc).toEqual(['carol@example.org']);
  });

  it('adds the blind copy to Bcc, addressed to the +ehlo address', () => {
    const message = buildMessage({ ...base, draft: draftWith(), copyFor: GMAIL });
    expect(message.bcc).toEqual([COPY]);
  });

  it('keeps the draft Bcc recipients ahead of the blind copy', () => {
    const draft = draftWith({ bcc: [{ name: '', address: 'dan@example.org' }] });
    const message = buildMessage({ ...base, draft, copyFor: GMAIL });
    expect(message.bcc).toEqual(['dan@example.org', COPY]);
  });

  it('does not add a blind copy when the Gmail address is already a recipient', () => {
    const draft = draftWith({ to: [{ name: 'Me', address: 'ME@gmail.com' }] });
    const message = buildMessage({ ...base, draft, copyFor: GMAIL });
    expect(message.bcc).toEqual([]);
  });

  it('does not add a blind copy when the Gmail address is already in Cc', () => {
    const draft = draftWith({ cc: [{ name: '', address: GMAIL }] });
    const message = buildMessage({ ...base, draft, copyFor: GMAIL });
    expect(message.bcc).toEqual([]);
  });

  it('does not add a second copy when the Gmail address is already in Bcc', () => {
    const draft = draftWith({ bcc: [{ name: '', address: GMAIL }] });
    const message = buildMessage({ ...base, draft, copyFor: GMAIL });
    expect(message.bcc).toEqual([GMAIL]);
  });

  it('does not add a second copy when the +ehlo address is already a recipient', () => {
    const draft = draftWith({ bcc: [{ name: '', address: 'Me+Ehlo@gmail.com' }] });
    const message = buildMessage({ ...base, draft, copyFor: GMAIL });
    expect(message.bcc).toEqual(['Me+Ehlo@gmail.com']);
  });

  it('appends the collapsed quote to the body', () => {
    const draft = draftWith({
      bodyHtml: '<div>Reply</div>',
      quotedHtml: '<div class="gmail_quote">Earlier</div>',
    });
    expect(buildMessage({ ...base, draft }).html).toBe(
      '<div>Reply</div><div class="gmail_quote">Earlier</div>',
    );
  });

  it('renders a plain-text alternative', () => {
    expect(buildMessage({ ...base, draft: draftWith() }).text).toBe('Hi Bob');
  });

  it('passes the reply-to address through', () => {
    const identity = { ...WORK, replyTo: 'help@example.com' };
    expect(buildMessage({ ...base, identity, draft: draftWith() }).replyTo).toBe(
      'help@example.com',
    );
  });

  it('has no headers on a new message', () => {
    expect(buildMessage({ ...base, draft: draftWith() }).headers).toEqual({});
  });

  it('adds threading headers on a reply', () => {
    const reply = { messageId: '<b@x>', inReplyTo: null, references: '<a@x>' };
    expect(buildMessage({ ...base, reply, draft: draftWith() }).headers).toEqual({
      'In-Reply-To': '<b@x>',
      References: '<a@x> <b@x>',
    });
  });

  it('turns inline images into cid attachments', () => {
    const draft = draftWith({
      bodyHtml:
        '<div><img data-surl="cid:ii_1" src="blob:https://mail.google.com/abc" alt="a.jpg"></div>',
      inlineImages: [INLINE],
    });
    const message = buildMessage({ ...base, draft });
    expect(message.html).toBe('<div><img src="cid:ii_1" alt="a.jpg"></div>');
    expect(message.attachments).toEqual([
      { filename: 'a.jpg', contentType: 'image/jpeg', base64: 'AAAA', contentId: 'ii_1' },
    ]);
  });

  it('lists inline images before file attachments', () => {
    const draft = draftWith({
      bodyHtml: '<img src="blob:https://mail.google.com/abc">',
      inlineImages: [INLINE],
    });
    const message = buildMessage({ ...base, draft, attachments: [PDF] });
    expect(message.attachments.map((attachment) => attachment.filename)).toEqual([
      'a.jpg',
      'a.pdf',
    ]);
  });

  it('refuses a body that still points at an unread inline image', () => {
    const draft = draftWith({ bodyHtml: '<img src="blob:https://mail.google.com/missing">' });
    expect(() => buildMessage({ ...base, draft })).toThrow(MessageBuildError);
  });

  it('refuses a recipient address that could break out of its header', () => {
    const draft = draftWith({ to: [{ name: 'x', address: 'a@b.co>\r\nBcc: evil@x.co' }] });
    expect(() => buildMessage({ ...base, draft })).toThrow(MessageBuildError);
  });
});
