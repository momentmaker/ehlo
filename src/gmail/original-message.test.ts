import { describe, expect, it, vi } from 'vitest';
import { DraftReadError } from '../send/compose-handle';
import {
  createOriginalMessageLoader,
  originalMessageUrl,
  parseOriginalMessage,
} from './original-message';

const PAGE = `<html><body>
<table><tr><th>Message ID</th><td>&lt;orig@mail.example&gt;</td></tr><tr><th>To:</th><td class="toRecipientsSelector">Me Work &lt;me@example.com&gt;</td></tr><tr><th>Subject:</th><td>Ask summary-decoy@example.com</td></tr></table>
<pre class="raw_message_text" id="raw_message_text">Delivered-To: me@gmail.com
Received: by 2002:a05 with SMTP id x1;
        Fri, 11 Dec 2026 10:00:00 -0800 (PST)
Message-ID: &lt;orig@mail.example&gt;
In-Reply-To: &lt;parent@mail.example&gt;
References: &lt;root@mail.example&gt;
 &lt;parent@mail.example&gt;
From: Ann &lt;ann@example.org&gt;
Reply-To: Ann Elsewhere &lt;ann@elsewhere.example&gt;
To: Me Work &lt;ME@example.com&gt;, "Lee, Bo" &lt;bo@example.net&gt;
Cc: Team &lt;team@example.org&gt;
Subject: Hello &amp; welcome

To: decoy@example.com
References: &lt;decoy@body.example&gt;
</pre></body></html>`;

describe('parseOriginalMessage', () => {
  it('reads the recipients from To and Cc, lower-cased and without repeats', () => {
    expect(parseOriginalMessage(PAGE).recipients).toEqual([
      'me@example.com',
      'bo@example.net',
      'team@example.org',
    ]);
  });

  it('reads the threading headers, joining folded lines', () => {
    expect(parseOriginalMessage(PAGE).reply).toEqual({
      messageId: '<orig@mail.example>',
      inReplyTo: '<parent@mail.example>',
      references: '<root@mail.example> <parent@mail.example>',
    });
  });

  it('ignores lines in the message body that look like headers', () => {
    const parsed = parseOriginalMessage(PAGE);
    expect(parsed.recipients).not.toContain('decoy@example.com');
    expect(parsed.reply?.references).not.toContain('decoy');
  });

  it("ignores the page's summary table, whose To row shares a line with the subject", () => {
    expect(parseOriginalMessage(PAGE).recipients).not.toContain('summary-decoy@example.com');
  });

  it('reads a message whose first header is To', () => {
    const page =
      '<pre id="raw_message_text">To: me@example.com\nMessage-ID: &lt;a@b.example&gt;\n\nBody</pre>';
    expect(parseOriginalMessage(page).recipients).toEqual(['me@example.com']);
  });

  it('does not treat Reply-To or Delivered-To as To', () => {
    const recipients = parseOriginalMessage(PAGE).recipients;
    expect(recipients).not.toContain('ann@elsewhere.example');
    expect(recipients).not.toContain('me@gmail.com');
  });

  it('reads a message that starts a conversation', () => {
    const page = 'Message-Id: &lt;first@mail.example&gt;\r\nTo: me@example.com\r\n\r\nBody';
    expect(parseOriginalMessage(page)).toEqual({
      recipients: ['me@example.com'],
      reply: { messageId: '<first@mail.example>', inReplyTo: null, references: null },
    });
  });

  it('has no threading when the page holds no Message-ID', () => {
    expect(parseOriginalMessage('<html><body>Something else</body></html>')).toEqual({
      recipients: [],
      reply: null,
    });
  });

  it('never returns a message ID containing white space or markup', () => {
    const page = 'Message-ID: &lt;a@b.example&gt;</pre><script>x</script>\n\nBody';
    expect(parseOriginalMessage(page).reply?.messageId).toBe('<a@b.example>');
  });
});

describe('originalMessageUrl', () => {
  it('builds the Show original address for a message', () => {
    expect(
      originalMessageUrl(
        'https://mail.google.com/mail/u/0/',
        'abc123',
        'msg-f:1883663319791684249',
      ),
    ).toBe(
      'https://mail.google.com/mail/u/0/?ik=abc123&permmsgid=msg-f%3A1883663319791684249&view=om',
    );
  });
});

describe('original message loader', () => {
  function setup(overrides: { ik?: string | null; fetchText?: (url: string) => Promise<string> }) {
    const fetchText = vi.fn(overrides.fetchText ?? (async () => PAGE));
    const readIk = vi.fn(async () => (overrides.ik === undefined ? 'abc123' : overrides.ik));
    const load = createOriginalMessageLoader({
      base: 'https://mail.google.com/mail/u/0/',
      readIk,
      fetchText,
    });
    return { load, fetchText, readIk };
  }

  it('fetches the Show original page and parses it', async () => {
    const { load, fetchText } = setup({});
    const message = await load('msg-f:1');
    expect(fetchText).toHaveBeenCalledWith(
      'https://mail.google.com/mail/u/0/?ik=abc123&permmsgid=msg-f%3A1&view=om',
    );
    expect(message.reply?.messageId).toBe('<orig@mail.example>');
  });

  it('fetches a message once however often it is asked for', async () => {
    const { load, fetchText } = setup({});
    await Promise.all([load('msg-f:1'), load('msg-f:1')]);
    await load('msg-f:1');
    expect(fetchText).toHaveBeenCalledTimes(1);
  });

  it('tries again after a failed fetch', async () => {
    let calls = 0;
    const { load } = setup({
      fetchText: async () => {
        calls += 1;
        if (calls === 1) throw new Error('offline');
        return PAGE;
      },
    });
    await expect(load('msg-f:1')).rejects.toThrow('offline');
    expect((await load('msg-f:1')).recipients).toContain('me@example.com');
  });

  it('fails with a read error when the account key cannot be found', async () => {
    const { load, fetchText } = setup({ ik: null });
    await expect(load('msg-f:1')).rejects.toBeInstanceOf(DraftReadError);
    expect(fetchText).not.toHaveBeenCalled();
  });
});
