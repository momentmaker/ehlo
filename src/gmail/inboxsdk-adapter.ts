import type { ComposeView } from '@inboxsdk/core';
import type { ComposeViewLike } from './compose-handle';

export function adaptComposeView(view: ComposeView): ComposeViewLike {
  return {
    getElement: () => view.getElement(),
    getBodyElement: () => view.getBodyElement(),
    isReply: () => view.isReply(),
    getSubject: () => view.getSubject(),
    getToRecipients: () => view.getToRecipients(),
    getCcRecipients: () => view.getCcRecipients(),
    getBccRecipients: () => view.getBccRecipients(),
    addRecipientRow: (options) => view.addRecipientRow(options),
    addComposeNotice: () => view.addComposeNotice(),
    send: () => view.send(),
    discard: () => view.discard(),
    onPresending: (handler) => {
      view.on('presending', handler);
    },
    onScheduleMenuOpening: (handler) => {
      view.on('scheduleSendMenuOpening', handler);
    },
    onDestroy: (handler) => {
      view.on('destroy', () => handler());
    },
    getFromContactChoices: () => view.getFromContactChoices(),
    getFromContact: () => view.getFromContact(),
    setFromEmail: (email) => view.setFromEmail(email),
    onFromContactChanged: (handler) => {
      view.on('fromContactChanged', (data) => handler(data.contact));
    },
  };
}
