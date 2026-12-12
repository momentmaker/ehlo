import { base64ByteLength } from './base64';

export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

export function totalAttachmentBytes(parts: { base64: string }[]): number {
  return parts.reduce((total, part) => total + base64ByteLength(part.base64), 0);
}
