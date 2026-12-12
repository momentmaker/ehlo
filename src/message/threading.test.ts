import { describe, expect, it } from 'vitest';
import { buildThreadingHeaders } from './threading';

describe('buildThreadingHeaders', () => {
  it('returns no headers for a new message', () => {
    expect(buildThreadingHeaders(null)).toEqual({});
  });

  it('references only the original when it starts the conversation', () => {
    expect(
      buildThreadingHeaders({ messageId: '<b@x>', inReplyTo: null, references: null }),
    ).toEqual({ 'In-Reply-To': '<b@x>', References: '<b@x>' });
  });

  it('falls back to In-Reply-To when the original has no References', () => {
    expect(
      buildThreadingHeaders({ messageId: '<b@x>', inReplyTo: '<a@x>', references: null }),
    ).toEqual({ 'In-Reply-To': '<b@x>', References: '<a@x> <b@x>' });
  });

  it('appends the original to its References and unfolds them', () => {
    expect(
      buildThreadingHeaders({
        messageId: '<c@x>',
        inReplyTo: '<b@x>',
        references: '<a@x>\n <b@x>',
      }),
    ).toEqual({ 'In-Reply-To': '<c@x>', References: '<a@x> <b@x> <c@x>' });
  });
});
