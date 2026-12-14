// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DraftReadError } from '../send/compose-handle';
import type { SendRequest } from '../send/compose-handle';
import type { FromEntry } from '../send/from-entries';
import type { GmailContact } from './compose-fields';
import { createComposeHandle } from './compose-handle';
import type { ComposeViewLike } from './compose-handle';
import type { OriginalMessage } from './original-message';
import type { FetchedBytes } from './page-fetch';

const GMAIL = 'me@gmail.com';
const BASE = 'https://mail.google.com/mail/u/0/';
const BLOB = 'blob:https://mail.google.com/1f0e';
const PNG: FetchedBytes = { bytes: new TextEncoder().encode('ehlo'), contentType: 'image/png' };
const QUOTE = '<div class="gmail_quote"><blockquote>Earlier</blockquote></div>';
const ORIGINAL: OriginalMessage = {
  recipients: ['me@example.com'],
  reply: { messageId: '<orig@x>', inReplyTo: null, references: null },
};
const UPLOADED_CHIP =
  '<div><input name="attach" type="hidden" value="a"><a href="https://mail.google.com/mail/u/0/?view=att&amp;attid=0.1"><div>a.pdf</div></a></div>';
const UPLOADING_CHIP = '<div><input name="attach" type="hidden" value="b"><div>b.zip</div></div>';
const ENTRIES: FromEntry[] = [
  { address: GMAIL, name: 'Me', route: 'gmail', color: null, marker: 'Gmail', offersSetup: false },
  {
    address: 'me@example.com',
    name: 'Me Example',
    route: 'ehlo',
    color: '#1a73e8',
    marker: 'ehlo · Resend',
    offersSetup: false,
  },
];
const NO_HANDLERS = { onChange: () => undefined, onSetup: () => undefined };
const RECIPIENT_TABLE =
  '<table class="GS"><tbody><tr class="bzf zm"><td class="ok az4"><label class="gO zl">From</label></td><td class="az3"><div role="button" aria-haspopup="true">me</div></td></tr><tr class="bzf"><td class="ok">To</td><td class="az3"></td></tr></tbody></table>';
const SEND_ROW =
  '<div class="IZ"><div class="Up"><div><div role="button">Send</div><div role="button" aria-haspopup="true">more</div></div></div></div>';
const GMAIL_CHOICES: GmailContact[] = [
  { emailAddress: GMAIL, name: 'Me' },
  { emailAddress: 'Old@Elsewhere.org', name: 'Me Old' },
];

interface Parts {
  reply?: boolean;
  rm?: string;
  uet?: string;
  body?: string;
  chips?: string;
  typing?: string;
  noticeAttaches?: boolean;
  table?: boolean;
  sendRow?: boolean;
  gmailChoices?: GmailContact[] | 'throws';
  // What Gmail does to the message when its From is changed.
  onSetFrom?: (body: HTMLElement) => void;
}

type CancellableHandler = (event: { cancel(): void }) => void;

function build(parts: Parts = {}) {
  const root = document.createElement('div');
  root.innerHTML =
    '<form><input role="combobox"><input type="hidden" name="draft" value="#msg-a:r123">' +
    '<input type="hidden" name="rm"><input type="hidden" name="uet"></form>' +
    '<div class="body"></div><div class="chips"></div>';
  document.body.append(root);

  const input = (selector: string) => root.querySelector(selector) as HTMLInputElement;
  const body = root.querySelector('.body') as HTMLElement;
  input('[role="combobox"]').value = parts.typing ?? '';
  input('[name="rm"]').value = parts.rm ?? '';
  input('[name="uet"]').value = parts.uet ?? '';
  body.innerHTML = parts.body ?? '<div>Hi Bob</div>';
  (root.querySelector('.chips') as HTMLElement).innerHTML = parts.chips ?? '';
  if (parts.table) root.insertAdjacentHTML('afterbegin', RECIPIENT_TABLE);
  if (parts.sendRow) root.insertAdjacentHTML('beforeend', SEND_ROW);

  let gmailFromNow = GMAIL;
  const fromChanged: ((contact: GmailContact) => void)[] = [];
  const setFromEmail = vi.fn((email: string) => {
    const offered = parts.gmailChoices === 'throws' ? [] : (parts.gmailChoices ?? GMAIL_CHOICES);
    if (!offered.some((choice) => choice.emailAddress === email)) {
      throw new Error('Chosen email from choice was not found');
    }
    gmailFromNow = email;
    parts.onSetFrom?.(body);
  });

  const presending: CancellableHandler[] = [];
  const scheduling: CancellableHandler[] = [];
  const destroying: (() => void)[] = [];
  const raise = (handlers: CancellableHandler[]) => {
    const event = { cancel: vi.fn() };
    handlers.forEach((handler) => handler(event));
    return event;
  };

  const addRecipientRow = vi.fn((options: { labelText: string; el: HTMLElement }) => {
    root.prepend(options.el);
    return { destroy: () => options.el.remove() };
  });
  const send = vi.fn();
  const discard = vi.fn();
  const view: ComposeViewLike = {
    getElement: () => root,
    getBodyElement: () => body,
    isReply: () => parts.reply ?? false,
    getSubject: () => 'Hello',
    getToRecipients: () => [{ emailAddress: 'bob@example.org', name: 'Bob' }],
    getCcRecipients: () => [{ emailAddress: 'cy@example.org' }],
    getBccRecipients: () => [],
    addRecipientRow,
    addComposeNotice: () => {
      const el = document.createElement('div');
      if (parts.noticeAttaches ?? true) root.append(el);
      return { el, destroy: () => el.remove() };
    },
    send,
    discard,
    onPresending: (handler) => {
      presending.push(handler);
    },
    onScheduleMenuOpening: (handler) => {
      scheduling.push(handler);
    },
    onDestroy: (handler) => {
      destroying.push(handler);
    },
    getFromContactChoices: () => {
      if (parts.gmailChoices === 'throws') throw new Error('no From menu');
      return parts.gmailChoices ?? GMAIL_CHOICES;
    },
    getFromContact: () => ({ emailAddress: gmailFromNow, name: 'Me' }),
    setFromEmail,
    onFromContactChanged: (handler) => {
      fromChanged.push(handler);
    },
  };

  const loadOriginal = vi.fn<(messageId: string) => Promise<OriginalMessage>>(async () => ORIGINAL);
  const fetchBytes = vi.fn<(url: string) => Promise<FetchedBytes>>(async () => PNG);
  const setBusy = vi.fn<(busy: boolean) => void>();
  const reportGmailSignature = vi.fn<(address: string, html: string) => void>();
  const handle = createComposeHandle({
    view,
    gmailAccount: GMAIL,
    baseUrl: BASE,
    loadOriginal,
    fetchBytes,
    setBusy,
    reportGmailSignature,
  });

  return {
    root,
    body,
    view,
    handle,
    loadOriginal,
    fetchBytes,
    setBusy,
    reportGmailSignature,
    addRecipientRow,
    send,
    discard,
    setFromEmail,
    gmailChanges: (emailAddress: string) =>
      fromChanged.forEach((handler) => handler({ emailAddress, name: 'Me' })),
    setField: (name: string, value: string) => {
      input(`[name="${name}"]`).value = value;
    },
    setTyping: (text: string) => {
      input('[role="combobox"]').value = text;
    },
    pressSend: () => raise(presending),
    openScheduleMenu: () => raise(scheduling),
    close: () => destroying.forEach((handler) => handler()),
  };
}

async function failureOf(work: Promise<unknown>): Promise<DraftReadError> {
  const failure = await work.then(
    () => new Error('expected a failure'),
    (error: unknown) => error,
  );
  expect(failure).toBeInstanceOf(DraftReadError);
  return failure as DraftReadError;
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('reading a draft', () => {
  it('reads a new message', async () => {
    expect(await build().handle.readDraft()).toEqual({
      draftId: 'msg-a:r123',
      to: [{ name: 'Bob', address: 'bob@example.org' }],
      cc: [{ name: '', address: 'cy@example.org' }],
      bcc: [],
      subject: 'Hello',
      bodyHtml: '<div>Hi Bob</div>',
      quotedHtml: '',
      inlineImages: [],
      attachments: [],
      pendingUploads: 0,
    });
  });

  it('carries the collapsed quote', async () => {
    expect((await build({ uet: QUOTE }).handle.readDraft()).quotedHtml).toBe(QUOTE);
  });

  it('reads an expanded quote as part of the body', async () => {
    const draft = await build({ uet: '', body: `<div>Hi</div>${QUOTE}` }).handle.readDraft();
    expect(draft.bodyHtml).toBe(`<div>Hi</div>${QUOTE}`);
    expect(draft.quotedHtml).toBe('');
  });

  it('attaches a pasted picture without changing what is on screen', async () => {
    const { handle, body } = build({
      body: `<div><img src="${BLOB}" data-surl="cid:ii_abc" alt="photo.png"></div>`,
    });
    const draft = await handle.readDraft();
    expect(draft.bodyHtml).toBe('<div><img src="cid:ii_abc" alt="photo.png"></div>');
    expect(draft.inlineImages.map((image) => image.contentId)).toEqual(['ii_abc']);
    expect(body.querySelector('img')?.getAttribute('src')).toBe(BLOB);
  });

  it('attaches a picture inside the collapsed quote', async () => {
    const { handle } = build({
      uet: '<div class="gmail_quote"><img src="?view=fimg&amp;attid=0.1"></div>',
    });
    const draft = await handle.readDraft();
    expect(draft.quotedHtml).toBe('<div class="gmail_quote"><img src="cid:ehlo-inline-1"></div>');
    expect(draft.inlineImages).toHaveLength(1);
  });

  it('lists finished attachments and counts uploads in progress', async () => {
    const draft = await build({ chips: UPLOADED_CHIP + UPLOADING_CHIP }).handle.readDraft();
    expect(draft.attachments).toEqual([
      { filename: 'a.pdf', url: 'https://mail.google.com/mail/u/0/?view=att&attid=0.1' },
    ]);
    expect(draft.pendingUploads).toBe(1);
  });

  it('returns identical data when the same draft is read twice', async () => {
    const { handle } = build({ uet: QUOTE, body: `<div><img src="${BLOB}"></div>` });
    expect(await handle.readDraft()).toEqual(await handle.readDraft());
  });

  it('refuses while an address is still being typed', async () => {
    const failure = await failureOf(build({ typing: 'bob@exam' }).handle.readDraft());
    expect(failure.part).toBe('the recipients, because "bob@exam" is still being typed');
  });

  it("names the body when Gmail's body element cannot be found", async () => {
    const built = build();
    built.view.getBodyElement = () => {
      throw new Error('Could not find body element');
    };
    expect((await failureOf(built.handle.readDraft())).part).toBe('the message body');
  });

  it('fails the read when a picture cannot be downloaded', async () => {
    const built = build({ body: `<img src="${BLOB}">` });
    built.fetchBytes.mockRejectedValue(new Error('offline'));
    expect((await failureOf(built.handle.readDraft())).part).toContain('a picture in the message');
  });

  it('refuses on what was typed when Send was pressed, even if the field is empty by the time it reads', async () => {
    const built = build({ typing: 'bob@exam' });
    built.handle.onSendRequested(() => built.setTyping(''));
    built.pressSend();
    const failure = await failureOf(built.handle.readDraft());
    expect(failure.part).toBe('the recipients, because "bob@exam" is still being typed');
  });

  it('reads normally on the next Send once the address is finished', async () => {
    const built = build({ typing: 'bob@exam' });
    built.handle.onSendRequested(() => undefined);
    built.pressSend();
    await failureOf(built.handle.readDraft());
    built.setTyping('');
    built.pressSend();
    expect((await built.handle.readDraft()).subject).toBe('Hello');
  });
});

describe('the original message', () => {
  it('is not a reply and has no original recipients for a new message', async () => {
    const { handle, loadOriginal } = build();
    expect(handle.isReply()).toBe(false);
    expect(await handle.originalRecipients()).toEqual([]);
    expect(loadOriginal).not.toHaveBeenCalled();
  });

  it('treats a reply or forward as a reply and reads who the original was sent to', async () => {
    const { handle, loadOriginal } = build({ reply: true, rm: '#msg-f:1' });
    expect(handle.isReply()).toBe(true);
    expect(await handle.originalRecipients()).toEqual(['me@example.com']);
    expect(loadOriginal).toHaveBeenCalledWith('msg-f:1');
  });

  it('is a reply as soon as the form names a message, whatever InboxSDK says', () => {
    expect(build({ reply: false, rm: '#msg-f:1' }).handle.isReply()).toBe(true);
  });

  it('waits for Gmail to name the message being replied to', async () => {
    vi.useFakeTimers();
    const { handle, setField } = build({ reply: true });
    const pending = handle.originalRecipients();
    await vi.advanceTimersByTimeAsync(450);
    setField('rm', '#msg-f:1');
    await vi.advanceTimersByTimeAsync(200);
    expect(await pending).toEqual(['me@example.com']);
  });

  it('fails when a reply never names its message', async () => {
    vi.useFakeTimers();
    const failure = failureOf(build({ reply: true }).handle.originalRecipients());
    await vi.advanceTimersByTimeAsync(2000);
    expect((await failure).part).toBe('the original message');
  });

  it('does not guess the recipients when the original could not be understood', async () => {
    const built = build({ reply: true, rm: '#msg-f:1' });
    built.loadOriginal.mockResolvedValue({ recipients: [], reply: null });
    expect((await failureOf(built.handle.originalRecipients())).part).toBe('the original message');
  });

  it('returns the threading headers', async () => {
    expect(await build({ rm: '#msg-f:1' }).handle.replyContext()).toEqual(ORIGINAL.reply);
  });

  it('fails when the original has no Message-ID', async () => {
    const built = build({ rm: '#msg-f:1' });
    built.loadOriginal.mockResolvedValue({ recipients: [], reply: null });
    expect((await failureOf(built.handle.replyContext())).part).toBe(
      'the original message headers',
    );
  });

  it('fails when the compose window names no message', async () => {
    expect((await failureOf(build().handle.replyContext())).part).toBe(
      'the original message headers',
    );
  });
});

describe('send requests', () => {
  function listening(parts: Parts = {}) {
    const built = build(parts);
    const requests: SendRequest[] = [];
    built.handle.onSendRequested((request) => requests.push(request));
    return { ...built, requests };
  }

  it('raises a send request whose cancel stops Gmail', () => {
    const { requests, pressSend } = listening();
    const event = pressSend();
    expect(requests.map((request) => request.kind)).toEqual(['send']);
    expect(event.cancel).not.toHaveBeenCalled();
    requests[0]?.cancel();
    expect(event.cancel).toHaveBeenCalledTimes(1);
  });

  it('raises a schedule request when the schedule menu is opening', () => {
    const { requests, openScheduleMenu } = listening();
    const event = openScheduleMenu();
    expect(requests.map((request) => request.kind)).toEqual(['schedule']);
    requests[0]?.cancel();
    expect(event.cancel).toHaveBeenCalledTimes(1);
  });

  it('lets exactly one Gmail send through after sendWithGmail', () => {
    vi.useFakeTimers();
    const { handle, requests, pressSend, send } = listening();
    handle.sendWithGmail();
    expect(send).toHaveBeenCalledTimes(1);
    pressSend();
    expect(requests).toHaveLength(0);
    pressSend();
    expect(requests).toHaveLength(1);
  });

  it("drops the permission if Gmail's Send button was never pressed", () => {
    vi.useFakeTimers();
    const { handle, requests, pressSend } = listening();
    handle.sendWithGmail();
    vi.advanceTimersByTime(1000);
    pressSend();
    expect(requests).toHaveLength(1);
  });
});

describe('what it shows', () => {
  it("puts the From control in a row of Gmail's own table and marks the window as ehlo's", () => {
    const { handle, root, addRecipientRow } = build({ table: true });
    handle.showFromControl(ENTRIES, GMAIL, NO_HANDLERS);
    handle.showFromControl(ENTRIES, 'me@example.com', NO_HANDLERS);
    expect(root.querySelectorAll('.ehlo-from-row')).toHaveLength(1);
    expect(root.querySelector('.ehlo-from-row .ehlo-from-text')?.textContent).toBe(
      'Me Example <me@example.com>',
    );
    expect(root.classList.contains('ehlo-compose')).toBe(true);
    expect(addRecipientRow).not.toHaveBeenCalled();
  });

  it("falls back to InboxSDK's row when Gmail's table is not found", () => {
    const { handle, root, addRecipientRow } = build();
    handle.showFromControl(ENTRIES, GMAIL, NO_HANDLERS);
    expect(addRecipientRow).toHaveBeenCalledTimes(1);
    expect(addRecipientRow.mock.calls[0]?.[0].labelText).toBe('From');
    expect(root.querySelector('.ehlo-from-button')).not.toBeNull();
  });

  it('shows the chip beside Send, and takes it away', () => {
    const { handle, root } = build({ sendRow: true });
    handle.showSendingAs({
      address: 'me@example.com',
      name: 'Me Example',
      via: 'Resend',
      color: '#1a73e8',
    });
    expect(root.querySelector('.ehlo-chip-text')?.textContent).toBe('as me@example.com');
    handle.showSendingAs(null);
    expect(root.querySelector('.ehlo-chip')).toBeNull();
  });

  it('closes an open From list when the compose window goes away', () => {
    const { handle, root, close } = build({ table: true });
    handle.onClosed(() => undefined);
    handle.showFromControl(ENTRIES, GMAIL, NO_HANDLERS);
    (root.querySelector('.ehlo-from-button') as HTMLButtonElement).click();
    expect(document.querySelector('.ehlo-from-list')).not.toBeNull();
    close();
    expect(document.querySelector('.ehlo-from-list')).toBeNull();
  });

  it('shows an error with its actions, then clears it', () => {
    const { handle, root } = build();
    const retry = vi.fn();
    handle.showError('Could not reach Resend.', [{ label: 'Retry', run: retry }]);
    expect(root.querySelector('.ehlo-notice-text')?.textContent).toBe('Could not reach Resend.');
    (root.querySelector('.ehlo-notice button') as HTMLButtonElement).click();
    expect(retry).toHaveBeenCalledTimes(1);
    handle.clearError();
    expect(root.querySelector('.ehlo-notice')).toBeNull();
  });

  it('replaces an earlier error', () => {
    const { handle, root } = build();
    handle.showError('First', []);
    handle.showError('Second', []);
    expect(root.querySelectorAll('.ehlo-notice')).toHaveLength(1);
    expect(root.querySelector('.ehlo-notice-text')?.textContent).toBe('Second');
  });

  it('still shows an error when Gmail gives the notice no place', () => {
    const { handle, root } = build({ noticeAttaches: false });
    handle.showError('Problem', []);
    expect(root.querySelector('.ehlo-notice')).not.toBeNull();
  });

  it('shows and hides the overlay, reporting when the window is busy', () => {
    const { handle, root, setBusy } = build();
    handle.showOverlay({ text: 'Sending…', onCancel: null });
    expect(root.querySelector('.ehlo-overlay')).not.toBeNull();
    expect(setBusy).toHaveBeenLastCalledWith(true);
    handle.showOverlay(null);
    expect(root.querySelector('.ehlo-overlay')).toBeNull();
    expect(setBusy).toHaveBeenLastCalledWith(false);
  });

  it('discards the draft through Gmail', () => {
    const { handle, discard } = build();
    handle.discardAndClose();
    expect(discard).toHaveBeenCalledTimes(1);
  });

  it('tidies up and reports when the compose window closes', () => {
    const { handle, root, setBusy, close } = build();
    const onClosed = vi.fn();
    handle.onClosed(onClosed);
    handle.showOverlay({ text: 'Sending…', onCancel: null });
    close();
    expect(root.querySelector('.ehlo-overlay')).toBeNull();
    expect(setBusy).toHaveBeenLastCalledWith(false);
    expect(onClosed).toHaveBeenCalledTimes(1);
  });
});

describe("Gmail's own From", () => {
  it('lists the addresses Gmail offers', () => {
    expect(build().handle.gmailFromChoices()).toEqual([
      { address: GMAIL, name: 'Me' },
      { address: 'Old@Elsewhere.org', name: 'Me Old' },
    ]);
  });

  it('lists nothing when Gmail’s menu cannot be read', () => {
    expect(build({ gmailChoices: 'throws' }).handle.gmailFromChoices()).toEqual([]);
  });

  it('reports the address Gmail is set to', () => {
    expect(build().handle.gmailFrom()).toBe(GMAIL);
  });

  it('sets it, matching the address whatever its letter case', () => {
    const { handle, setFromEmail } = build();
    expect(handle.setGmailFrom('old@elsewhere.org')).toBe(true);
    expect(setFromEmail).toHaveBeenCalledWith('Old@Elsewhere.org');
    expect(handle.gmailFrom()).toBe('Old@Elsewhere.org');
  });

  it('does nothing when Gmail is already set to that address', () => {
    const { handle, setFromEmail } = build();
    expect(handle.setGmailFrom('ME@gmail.com')).toBe(true);
    expect(setFromEmail).not.toHaveBeenCalled();
  });

  it('says no when Gmail does not offer the address', () => {
    const { handle, setFromEmail } = build();
    expect(handle.setGmailFrom('gone@elsewhere.org')).toBe(false);
    expect(setFromEmail).not.toHaveBeenCalled();
  });

  it('passes on a change Gmail makes', () => {
    const { handle, gmailChanges } = build();
    const heard: string[] = [];
    handle.onGmailFromChanged((address) => heard.push(address));
    gmailChanges('Old@Elsewhere.org');
    expect(heard).toEqual(['Old@Elsewhere.org']);
  });
});

describe('keeping the From control on screen', () => {
  it('puts the row back when Gmail has dropped it from its table', () => {
    const { handle, root } = build({ table: true });
    handle.showFromControl(ENTRIES, GMAIL, NO_HANDLERS);
    root.querySelector('.ehlo-from-row')?.remove();
    handle.showFromControl(ENTRIES, GMAIL, NO_HANDLERS);
    expect(root.querySelectorAll('.ehlo-from-row')).toHaveLength(1);
    expect(root.querySelectorAll('.ehlo-from-button')).toHaveLength(1);
  });
});

describe('when the From control has nowhere to go', () => {
  it('says so instead of hiding Gmail’s own From row', () => {
    const { handle, root, view } = build();
    view.addRecipientRow = () => {
      throw new Error('no recipient rows');
    };
    expect(() => handle.showFromControl(ENTRIES, GMAIL, NO_HANDLERS)).toThrow(
      'From control could not be placed',
    );
    expect(root.classList.contains('ehlo-compose')).toBe(false);
  });
});

describe('the signature', () => {
  const FROM_GMAIL = '<div dir="ltr">Ada, from Gmail</div>';
  const WORK_SIGNATURE = '<div>Ada at Work</div>';
  const SIGNED = `<div><br></div><div class="gmail_signature" data-smartmail="gmail_signature">${FROM_GMAIL}</div>`;
  const KNOWN = { ehlo: [WORK_SIGNATURE], gmail: [] };
  const block = (body: HTMLElement) =>
    body.querySelector('[data-smartmail="gmail_signature"]') as HTMLElement;

  it('is put into the message, and what was there is put back', () => {
    const { handle, body } = build({ body: SIGNED });
    handle.knowSignatures(KNOWN);
    handle.setSignature(WORK_SIGNATURE);
    expect(block(body).innerHTML).toBe(WORK_SIGNATURE);
    handle.setSignature(null);
    expect(block(body).innerHTML).toBe(FROM_GMAIL);
  });

  it('goes out with the message', async () => {
    const { handle } = build({ body: SIGNED });
    handle.knowSignatures(KNOWN);
    handle.setSignature(WORK_SIGNATURE);
    expect((await handle.readDraft()).bodyHtml).toContain('Ada at Work');
  });

  it('is reported when Gmail put it in a window nobody has written in', () => {
    const { handle, reportGmailSignature } = build({ body: SIGNED });
    handle.knowSignatures(KNOWN);
    expect(reportGmailSignature).toHaveBeenCalledWith(GMAIL, FROM_GMAIL);
  });

  it('is seen as Gmail’s when Gmail swaps it as its From changes', () => {
    const { handle, body, reportGmailSignature } = build({
      body: SIGNED,
      onSetFrom: (message) => {
        block(message).innerHTML = '<div>Old alias</div>';
      },
    });
    handle.knowSignatures(KNOWN);
    expect(handle.setGmailFrom('old@elsewhere.org')).toBe(true);
    expect(reportGmailSignature).toHaveBeenLastCalledWith(
      'Old@Elsewhere.org',
      '<div>Old alias</div>',
    );
    handle.setSignature(WORK_SIGNATURE);
    expect(block(body).innerHTML).toBe(WORK_SIGNATURE);
  });

  it('is seen as Gmail’s when Gmail swaps it a moment after its From changed', () => {
    const { handle, body, reportGmailSignature, gmailChanges } = build({ body: SIGNED });
    handle.knowSignatures(KNOWN);
    handle.setGmailFrom('old@elsewhere.org');
    handle.setSignature(WORK_SIGNATURE);
    block(body).innerHTML = '<div>Old alias</div>';
    gmailChanges('Old@Elsewhere.org');
    expect(reportGmailSignature).toHaveBeenLastCalledWith(
      'Old@Elsewhere.org',
      '<div>Old alias</div>',
    );
  });

  it('still changes Gmail’s From when the message body cannot be read', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { handle, view, setFromEmail } = build({ body: SIGNED });
    view.getBodyElement = () => {
      throw new Error('no body');
    };
    expect(handle.setGmailFrom('old@elsewhere.org')).toBe(true);
    expect(setFromEmail).toHaveBeenCalledWith('Old@Elsewhere.org');
    expect(() => handle.setSignature(WORK_SIGNATURE)).not.toThrow();
    expect(warned).toHaveBeenCalled();
    warned.mockRestore();
  });
});
