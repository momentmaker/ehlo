import { DraftReadError } from '../send/compose-handle';
import type { ComposeHandle } from '../send/compose-handle';
import { sameAddress } from '../settings/schema';
import type { Draft, GmailAlias } from '../types';
import {
  draftIdOf,
  quotedHtmlOf,
  repliedMessageIdOf,
  scanAttachments,
  toContacts,
  unfinishedRecipientText,
} from './compose-fields';
import type { GmailContact } from './compose-fields';
import { createOverlay, fillNotice } from './compose-ui';
import { createFromMenu } from './from-menu';
import type { FromMenu } from './from-menu';
import { placeFromRow } from './from-row';
import { createImageReader } from './inline-images';
import type { OriginalMessage } from './original-message';
import type { FetchedBytes } from './page-fetch';
import { createSendingChip } from './sending-chip';
import { createSignatureBlock } from './signature-block';
import { withTimeout } from './with-timeout';

const READ_DRAFT_TIMEOUT_MS = 60_000;
const ORIGINAL_MESSAGE_TIMEOUT_MS = 30_000;
const REPLY_TARGET_CHECKS = 10;
const REPLY_TARGET_WAIT_MS = 200;
const GMAIL_SEND_GRACE_MS = 1_000;

interface Cancellable {
  cancel(): void;
}

interface PlacedElement {
  el: HTMLElement;
  destroy(): void;
}

export interface ComposeViewLike {
  getElement(): HTMLElement;
  getBodyElement(): HTMLElement;
  isReply(): boolean;
  getSubject(): string;
  getToRecipients(): GmailContact[];
  getCcRecipients(): GmailContact[];
  getBccRecipients(): GmailContact[];
  addRecipientRow(options: { labelText: string; el: HTMLElement }): { destroy(): void };
  addComposeNotice(): PlacedElement;
  send(): void;
  discard(): void;
  onPresending(handler: (event: Cancellable) => void): void;
  onScheduleMenuOpening(handler: (event: Cancellable) => void): void;
  onDestroy(handler: () => void): void;
  getFromContactChoices(): GmailContact[];
  getFromContact(): GmailContact;
  setFromEmail(email: string): void;
  onFromContactChanged(handler: (contact: GmailContact) => void): void;
}

export interface ComposeHandleDeps {
  view: ComposeViewLike;
  gmailAccount: string;
  baseUrl: string;
  loadOriginal(messageId: string): Promise<OriginalMessage>;
  fetchBytes(url: string): Promise<FetchedBytes>;
  setBusy(busy: boolean): void;
  // Gmail put this signature in a message for this address.
  reportGmailSignature(address: string, html: string): void;
}

function reading<T>(part: string, read: () => T): T {
  try {
    return read();
  } catch {
    throw new DraftReadError(part);
  }
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export function createComposeHandle(deps: ComposeHandleDeps): ComposeHandle {
  const { view } = deps;
  const root = view.getElement();
  const overlay = createOverlay(root);
  const chip = createSendingChip(root);
  const signature = createSignatureBlock({
    body: () => view.getBodyElement(),
    gmailFrom,
    onGmailSignature: deps.reportGmailSignature,
    now: () => Date.now(),
  });
  view.onFromContactChanged(() => signature.gmailActed());
  let fromMenu: FromMenu | null = null;
  let notice: PlacedElement | null = null;
  let letNextSendThrough = false;
  let typedWhenSendWasPressed: string | null = null;

  function gmailFromChoices(): GmailAlias[] {
    try {
      return view.getFromContactChoices().map((contact) => ({
        address: contact.emailAddress,
        name: contact.name ?? '',
      }));
    } catch {
      return [];
    }
  }

  function gmailFrom(): string {
    try {
      return view.getFromContact().emailAddress;
    } catch {
      return deps.gmailAccount;
    }
  }

  function setGmailFrom(address: string): boolean {
    if (sameAddress(gmailFrom(), address)) return true;
    const offered = gmailFromChoices().find((choice) => sameAddress(choice.address, address));
    if (!offered) return false;
    try {
      signature.whileGmailActs(() => view.setFromEmail(offered.address));
      return true;
    } catch {
      return false;
    }
  }

  async function repliedMessageId(): Promise<string | null> {
    for (let check = 0; check < REPLY_TARGET_CHECKS; check += 1) {
      const messageId = repliedMessageIdOf(root);
      if (messageId !== null || !view.isReply()) return messageId;
      await pause(REPLY_TARGET_WAIT_MS);
    }
    return repliedMessageIdOf(root);
  }

  async function readDraftNow(): Promise<Draft> {
    const unfinished = typedWhenSendWasPressed ?? unfinishedRecipientText(root);
    typedWhenSendWasPressed = null;
    if (unfinished !== null) {
      throw new DraftReadError(`the recipients, because "${unfinished}" is still being typed`);
    }

    const body = reading('the message body', () => view.getBodyElement());
    const recipients = reading('the recipients', () => ({
      to: toContacts(view.getToRecipients()),
      cc: toContacts(view.getCcRecipients()),
      bcc: toContacts(view.getBccRecipients()),
    }));
    const subject = reading('the subject', () => view.getSubject());
    const bodyAsShown = body.innerHTML;
    const quoteAsStored = quotedHtmlOf(root);
    const { attachments, pendingUploads } = scanAttachments(root);
    const draftId = draftIdOf(root);

    const images = createImageReader(deps.baseUrl, deps.fetchBytes);
    const bodyHtml = await images.inline(bodyAsShown);
    const quotedHtml = await images.inline(quoteAsStored);

    return {
      draftId,
      ...recipients,
      subject,
      bodyHtml,
      quotedHtml,
      inlineImages: images.images(),
      attachments,
      pendingUploads,
    };
  }

  function clearError(): void {
    if (notice === null) return;
    notice.destroy();
    notice.el.remove();
    notice = null;
  }

  return {
    isReply: () => repliedMessageIdOf(root) !== null || view.isReply(),

    async originalRecipients() {
      const part = 'the original message';
      const messageId = await repliedMessageId();
      if (messageId === null) {
        if (view.isReply()) throw new DraftReadError(part);
        return [];
      }
      const original = await withTimeout(
        deps.loadOriginal(messageId),
        ORIGINAL_MESSAGE_TIMEOUT_MS,
        part,
      );
      if (original.reply === null) throw new DraftReadError(part);
      return original.recipients;
    },

    readDraft: () => withTimeout(readDraftNow(), READ_DRAFT_TIMEOUT_MS, 'the draft'),

    async replyContext() {
      const part = 'the original message headers';
      const messageId = repliedMessageIdOf(root);
      if (messageId === null) throw new DraftReadError(part);
      const original = await withTimeout(
        deps.loadOriginal(messageId),
        ORIGINAL_MESSAGE_TIMEOUT_MS,
        part,
      );
      if (original.reply === null) throw new DraftReadError(part);
      return original.reply;
    },

    onSendRequested(handler) {
      view.onPresending((event) => {
        if (letNextSendThrough) {
          letNextSendThrough = false;
          return;
        }
        typedWhenSendWasPressed = unfinishedRecipientText(root);
        handler({ kind: 'send', cancel: () => event.cancel() });
      });
      view.onScheduleMenuOpening((event) => {
        handler({ kind: 'schedule', cancel: () => event.cancel() });
      });
    },

    showFromControl(entries, selected, handlers) {
      fromMenu ??= createFromMenu(root.ownerDocument);
      if (!fromMenu.element.isConnected) {
        root.querySelector('.ehlo-from-row')?.remove();
        if (placeFromRow(root, fromMenu.element) === null) {
          try {
            view.addRecipientRow({ labelText: 'From', el: fromMenu.element });
          } catch {
            root.classList.remove('ehlo-compose');
          }
        }
        if (!fromMenu.element.isConnected) throw new Error('From control could not be placed');
        root.classList.add('ehlo-compose');
      }
      fromMenu.update(entries, selected, handlers);
    },

    gmailFromChoices,
    gmailFrom,
    setGmailFrom,

    onGmailFromChanged(handler) {
      view.onFromContactChanged((contact) => handler(contact.emailAddress));
    },

    showSendingAs(cue) {
      if (cue === null) chip.hide();
      else chip.show(cue);
    },

    knowSignatures: (known) => signature.know(known),
    setSignature: (html) => signature.set(html),

    showOverlay(state) {
      if (state === null) overlay.hide();
      else overlay.show(state);
      deps.setBusy(state !== null);
    },

    showError(message, actions) {
      clearError();
      const placed = view.addComposeNotice();
      fillNotice(placed.el, message, actions);
      if (!placed.el.isConnected) root.prepend(placed.el);
      notice = placed;
    },

    clearError,

    sendWithGmail() {
      letNextSendThrough = true;
      setTimeout(() => {
        letNextSendThrough = false;
      }, GMAIL_SEND_GRACE_MS);
      view.send();
    },

    discardAndClose() {
      view.discard();
    },

    onClosed(handler) {
      view.onDestroy(() => {
        overlay.hide();
        deps.setBusy(false);
        fromMenu?.close();
        chip.hide();
        handler();
      });
    },
  };
}
