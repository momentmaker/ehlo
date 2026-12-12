import { bytesToBase64 } from '../message/base64';
import type { AttachmentRef, OutgoingAttachment } from '../types';

const GMAIL_ORIGIN = 'https://mail.google.com';
const SIGN_IN_PREFIX = 'https://accounts.google.com/';

export function createAttachmentFetcher(
  fetchFn: typeof fetch,
): (ref: AttachmentRef) => Promise<OutgoingAttachment> {
  return async (ref) => {
    if (new URL(ref.url).origin !== GMAIL_ORIGIN) {
      throw new Error(`Refusing to download an attachment from outside Gmail: ${ref.filename}`);
    }

    const response = await fetchFn(ref.url, { credentials: 'include' });
    if (response.url.startsWith(SIGN_IN_PREFIX)) {
      throw new Error(`Gmail asked to sign in again while downloading ${ref.filename}`);
    }
    if (!response.ok) {
      throw new Error(`Gmail answered ${response.status} for ${ref.filename}`);
    }

    const declaredType = response.headers.get('content-type') ?? 'application/octet-stream';
    const bytes = new Uint8Array(await response.arrayBuffer());
    return {
      filename: ref.filename,
      contentType: declaredType.split(';')[0]?.trim() || 'application/octet-stream',
      base64: bytesToBase64(bytes),
      contentId: null,
    };
  };
}
