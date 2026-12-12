import { bytesToBase64 } from '../message/base64';
import type { AttachmentRef, OutgoingAttachment } from '../types';

const GMAIL_HOST = 'mail.google.com';
const SIGN_IN_PREFIX = 'https://accounts.google.com/';
const DOWNLOAD_TIMEOUT_MS = 120_000;

export function createAttachmentFetcher(
  fetchFn: typeof fetch,
): (ref: AttachmentRef) => Promise<OutgoingAttachment> {
  return async (ref) => {
    const url = new URL(ref.url);
    if (url.protocol !== 'https:' || url.hostname !== GMAIL_HOST) {
      throw new Error(`Refusing to download an attachment from outside Gmail: ${ref.filename}`);
    }

    const response = await fetchFn(ref.url, {
      credentials: 'include',
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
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
