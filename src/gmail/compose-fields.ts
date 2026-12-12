import type { AttachmentRef, Contact } from '../types';

const MAX_SHOWN_TEXT = 60;

export interface AttachmentScan {
  attachments: AttachmentRef[];
  pendingUploads: number;
}

export interface GmailContact {
  emailAddress: string;
  name?: string | null;
}

function fieldValue(root: ParentNode, name: string): string {
  return root.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value ?? '';
}

function withoutHash(value: string): string | null {
  const stripped = value.replace(/^#/, '');
  return stripped === '' ? null : stripped;
}

export function draftIdOf(root: ParentNode): string | null {
  return withoutHash(fieldValue(root, 'draft'));
}

export function repliedMessageIdOf(root: ParentNode): string | null {
  return withoutHash(fieldValue(root, 'rm'));
}

export function quotedHtmlOf(root: ParentNode): string {
  return fieldValue(root, 'uet');
}

export function scanAttachments(root: ParentNode): AttachmentScan {
  const attachments: AttachmentRef[] = [];
  let pendingUploads = root.querySelectorAll('[role="progressbar"]').length;

  root.querySelectorAll<HTMLInputElement>('input[name="attach"]').forEach((input, index) => {
    const link = input.parentElement?.querySelector<HTMLAnchorElement>('a[href*="view=att"]');
    if (!link) {
      pendingUploads += 1;
      return;
    }
    const shownName = link.firstElementChild?.textContent?.trim();
    attachments.push({ filename: shownName || `attachment-${index + 1}`, url: link.href });
  });

  return { attachments, pendingUploads };
}

export function unfinishedRecipientText(root: ParentNode): string | null {
  for (const input of root.querySelectorAll<HTMLInputElement>('input[role="combobox"]')) {
    const text = input.value.trim();
    if (text !== '') return text.slice(0, MAX_SHOWN_TEXT);
  }
  return null;
}

export function toContacts(contacts: GmailContact[]): Contact[] {
  return contacts.map((contact) => ({ name: contact.name ?? '', address: contact.emailAddress }));
}
