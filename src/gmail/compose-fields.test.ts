// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  draftIdOf,
  quotedHtmlOf,
  repliedMessageIdOf,
  scanAttachments,
  toContacts,
  unfinishedRecipientText,
} from './compose-fields';

const UPLOADED_CHIP = `<div class="dL" tabindex="-1"><input name="attach" type="hidden" value="#msg-a:r629_#msg-a:r629_null_-1" checked=""><a class="dO" href="https://mail.google.com/mail/u/0/?ui=2&amp;ik=abc123&amp;attid=0.1&amp;permmsgid=msg-a:r629&amp;view=att&amp;disp=safe&amp;realattid=f_1&amp;zw" target="_blank"><div class="vI">Report (final).pdf</div> <div class="vJ">(6,823K)</div></a> <div role="button" aria-label="Remove attachment" class="vq" tabindex="-1"></div></div>`;

const FORWARDED_CHIP = `<div class="dL" tabindex="-1"><input name="attach" type="hidden" value="#msg-a:r706_#msg-a:r706_0.2_-1" checked=""><a class="dO" href="https://mail.google.com/mail/u/0/?ui=2&amp;ik=abc123&amp;attid=0.2&amp;permmsgid=msg-f:1883&amp;th=1a24&amp;view=att&amp;disp=safe&amp;realattid=f_2&amp;zw" target="_blank"><div class="vI">Minutes.pdf</div> <div class="vJ">(185K)</div></a> <div role="button" aria-label="Remove attachment" class="vq" tabindex="-1"></div></div>`;

const UPLOADING_CHIP = `<div class="dL" tabindex="-1" aria-label="Uploading attachment: Big.pdf. Press delete to cancel"><table cellpadding="0" class="cf ec"><tbody><tr><td class="vW"><span class="dT"><div class="vI">Big.pdf</div> <div class="vJ">(13,431K)</div></span> </td><td class="vW"><div><div><div class="dQ"><div role="progressbar" aria-label="Uploading Big.pdf ..." aria-valuemin="0" aria-valuemax="100" aria-valuenow="19" class="dR" style="width: 19%;"></div></div></div></div></td></tr></tbody></table></div>`;

const SAVED_CHIP_WITHOUT_LINK = `<div class="dL" tabindex="-1" aria-label="Attachment: Big.pdf. Press enter to view the attachment and delete to remove it"><input name="attach" type="hidden" value="#msg-a:r423_#msg-a:r423_null_-1" checked=""><div class="vI">Big.pdf</div> <div class="vJ">(13,431K)</div> <div role="button" aria-label="Remove attachment" class="vq" tabindex="-1" data-tooltip="Remove attachment"></div></div>`;

function compose(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
}

function field(name: string, value: string): string {
  const input = document.createElement('input');
  input.type = 'hidden';
  input.name = name;
  input.setAttribute('value', value);
  return input.outerHTML;
}

describe('draftIdOf', () => {
  it('reads the draft field without its leading hash', () => {
    expect(draftIdOf(compose(field('draft', '#msg-a:r-1544103672996127426')))).toBe(
      'msg-a:r-1544103672996127426',
    );
  });

  it('is null when the field is empty or missing', () => {
    expect(draftIdOf(compose(field('draft', '')))).toBeNull();
    expect(draftIdOf(compose(''))).toBeNull();
  });
});

describe('repliedMessageIdOf', () => {
  it('reads the message a reply or forward targets', () => {
    expect(repliedMessageIdOf(compose(field('rm', '#msg-f:1883663319791684249')))).toBe(
      'msg-f:1883663319791684249',
    );
  });

  it('is null for a new message', () => {
    expect(repliedMessageIdOf(compose(field('rm', '')))).toBeNull();
  });
});

describe('quotedHtmlOf', () => {
  const QUOTE = '<div class="gmail_quote"><blockquote>Earlier</blockquote></div>';

  it('returns the collapsed quote', () => {
    expect(quotedHtmlOf(compose(field('uet', QUOTE)))).toBe(QUOTE);
  });

  it('is empty when there is no quote, or once Gmail has moved it into the body', () => {
    expect(quotedHtmlOf(compose(field('uet', '')))).toBe('');
    expect(quotedHtmlOf(compose(''))).toBe('');
  });
});

describe('scanAttachments', () => {
  it('lists each finished attachment with its file name and download link', () => {
    expect(scanAttachments(compose(UPLOADED_CHIP + FORWARDED_CHIP))).toEqual({
      attachments: [
        {
          filename: 'Report (final).pdf',
          url: 'https://mail.google.com/mail/u/0/?ui=2&ik=abc123&attid=0.1&permmsgid=msg-a:r629&view=att&disp=safe&realattid=f_1&zw',
        },
        {
          filename: 'Minutes.pdf',
          url: 'https://mail.google.com/mail/u/0/?ui=2&ik=abc123&attid=0.2&permmsgid=msg-f:1883&th=1a24&view=att&disp=safe&realattid=f_2&zw',
        },
      ],
      pendingUploads: 0,
    });
  });

  it('counts a chip that is still uploading', () => {
    const scan = scanAttachments(compose(UPLOADED_CHIP + UPLOADING_CHIP));
    expect(scan.attachments).toHaveLength(1);
    expect(scan.pendingUploads).toBe(1);
  });

  it('counts a saved chip whose download link has not appeared yet', () => {
    const scan = scanAttachments(compose(SAVED_CHIP_WITHOUT_LINK));
    expect(scan.attachments).toEqual([]);
    expect(scan.pendingUploads).toBe(1);
  });

  it('names an attachment whose chip shows no file name', () => {
    const chip =
      '<div><input name="attach" type="hidden" value="x"><a href="https://mail.google.com/mail/u/0/?view=att&amp;attid=0.1"></a></div>';
    expect(scanAttachments(compose(chip)).attachments[0]?.filename).toBe('attachment-1');
  });

  it('ignores a link in the message body that points at an attachment', () => {
    const body =
      '<div class="body"><a href="https://mail.google.com/mail/u/0/?view=att">x</a></div>';
    expect(scanAttachments(compose(body))).toEqual({ attachments: [], pendingUploads: 0 });
  });
});

describe('unfinishedRecipientText', () => {
  it('is null when every recipient field is empty', () => {
    const root = compose('<input role="combobox" value=""><input role="combobox" value="  ">');
    expect(unfinishedRecipientText(root)).toBeNull();
  });

  it('returns text that has not become an address chip yet', () => {
    const root = compose(
      '<input role="combobox" value=""><input role="combobox" value=" bob@exam ">',
    );
    expect(unfinishedRecipientText(root)).toBe('bob@exam');
  });

  it('shortens very long text', () => {
    const root = compose('<input role="combobox">');
    (root.querySelector('input') as HTMLInputElement).value = 'x'.repeat(200);
    expect(unfinishedRecipientText(root)).toHaveLength(60);
  });
});

describe('toContacts', () => {
  it('maps InboxSDK contacts, with an empty name when none is known', () => {
    expect(
      toContacts([
        { emailAddress: 'bob@example.org', name: 'Bob' },
        { emailAddress: 'cy@example.org' },
        { emailAddress: 'di@example.org', name: null },
      ]),
    ).toEqual([
      { name: 'Bob', address: 'bob@example.org' },
      { name: '', address: 'cy@example.org' },
      { name: '', address: 'di@example.org' },
    ]);
  });
});
