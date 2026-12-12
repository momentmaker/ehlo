import { bytesToBase64 } from '../message/base64';
import { DraftReadError } from '../send/compose-handle';
import type { InlineImage } from '../types';
import type { FetchedBytes } from './page-fetch';

const GMAIL_ORIGIN = 'https://mail.google.com';
const SAFE_CONTENT_ID = /^[\w.@-]+$/;
const FILE_NAME = /^[^\\/\r\n"]{1,100}\.[a-z0-9]{2,5}$/i;

export interface ImageReader {
  inline(html: string): Promise<string>;
  images(): InlineImage[];
}

function resolve(source: string | null, baseUrl: string): URL | null {
  if (source === null || source === '') return null;
  try {
    return new URL(source, baseUrl);
  } catch {
    return null;
  }
}

const UNREADABLE_PICTURE =
  'a picture in the message (remove it, or the quoted text that holds it, to send without it)';

function isGmailMadePicture(url: URL, accountPath: string): boolean {
  if (url.protocol === 'blob:') return true;
  const view = url.searchParams.get('view');
  return (
    url.origin === GMAIL_ORIGIN &&
    url.pathname === accountPath &&
    (view === 'fimg' || view === 'att')
  );
}

function contentIdFor(declared: string | null, number: number): string {
  const candidate = declared?.startsWith('cid:') ? declared.slice(4) : '';
  return SAFE_CONTENT_ID.test(candidate) ? candidate : `ehlo-inline-${number}`;
}

function filenameFor(description: string | null, number: number, contentType: string): string {
  const candidate = description?.trim() ?? '';
  if (FILE_NAME.test(candidate)) return candidate;
  const subtype = contentType.split('/')[1]?.split('+')[0] ?? 'bin';
  return `image-${number}.${subtype}`;
}

export function createImageReader(
  baseUrl: string,
  fetchBytes: (url: string) => Promise<FetchedBytes>,
): ImageReader {
  const byUrl = new Map<string, InlineImage>();
  const accountPath = new URL(baseUrl).pathname;

  async function read(url: string, img: Element): Promise<InlineImage> {
    const known = byUrl.get(url);
    if (known) return known;

    let fetched: FetchedBytes;
    try {
      fetched = await fetchBytes(url);
    } catch {
      throw new DraftReadError(UNREADABLE_PICTURE);
    }
    if (!fetched.contentType.startsWith('image/')) throw new DraftReadError(UNREADABLE_PICTURE);

    const number = byUrl.size + 1;
    const image: InlineImage = {
      contentId: contentIdFor(img.getAttribute('data-surl'), number),
      blobUrl: url,
      filename: filenameFor(img.getAttribute('alt'), number, fetched.contentType),
      contentType: fetched.contentType,
      base64: bytesToBase64(fetched.bytes),
    };
    byUrl.set(url, image);
    return image;
  }

  return {
    async inline(html) {
      if (!/<img/i.test(html)) return html;
      const parsed = new DOMParser().parseFromString(html, 'text/html');
      let changed = false;
      for (const img of parsed.body.querySelectorAll('img')) {
        const url = resolve(img.getAttribute('src'), baseUrl);
        if (url === null || !isGmailMadePicture(url, accountPath)) continue;
        const image = await read(url.href, img);
        img.setAttribute('src', `cid:${image.contentId}`);
        img.removeAttribute('data-surl');
        changed = true;
      }
      return changed ? parsed.body.innerHTML : html;
    },
    images: () => [...byUrl.values()],
  };
}
