// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { DraftReadError } from '../send/compose-handle';
import { createImageReader } from './inline-images';
import type { FetchedBytes } from './page-fetch';

const BASE = 'https://mail.google.com/mail/u/0/';
const PNG: FetchedBytes = { bytes: new TextEncoder().encode('ehlo'), contentType: 'image/png' };
const BLOB = 'blob:https://mail.google.com/1f0e';

function setup(answer: (url: string) => Promise<FetchedBytes> = async () => PNG) {
  const fetchBytes = vi.fn(answer);
  return { fetchBytes, reader: createImageReader(BASE, fetchBytes) };
}

describe('image reader', () => {
  it('turns a pasted picture into an inline attachment', async () => {
    const { reader } = setup();
    const html = await reader.inline(
      `<div>Hi<img src="${BLOB}" data-surl="cid:ii_abc" alt="photo.png"></div>`,
    );
    expect(html).toBe('<div>Hi<img src="cid:ii_abc" alt="photo.png"></div>');
    expect(reader.images()).toEqual([
      {
        contentId: 'ii_abc',
        blobUrl: BLOB,
        filename: 'photo.png',
        contentType: 'image/png',
        base64: 'ZWhsbw==',
      },
    ]);
  });

  it('downloads a picture hosted by Gmail and gives it a content ID', async () => {
    const { reader, fetchBytes } = setup();
    const html = await reader.inline('<img src="?ui=2&amp;view=fimg&amp;attid=0.1">');
    expect(fetchBytes).toHaveBeenCalledWith(
      'https://mail.google.com/mail/u/0/?ui=2&view=fimg&attid=0.1',
    );
    expect(html).toBe('<img src="cid:ehlo-inline-1">');
    expect(reader.images()[0]).toMatchObject({
      contentId: 'ehlo-inline-1',
      filename: 'image-1.png',
    });
  });

  it('leaves pictures hosted elsewhere alone', async () => {
    const { reader, fetchBytes } = setup();
    const html = '<p>a &amp; b<img src="https://ci3.googleusercontent.com/mail-sig/AIorK4x"></p>';
    expect(await reader.inline(html)).toBe(html);
    expect(fetchBytes).not.toHaveBeenCalled();
    expect(reader.images()).toEqual([]);
  });

  it('returns HTML without pictures untouched', async () => {
    const { reader } = setup();
    const html = '<DIV>odd   spacing</DIV>';
    expect(await reader.inline(html)).toBe(html);
  });

  it('downloads a repeated picture once and attaches it once', async () => {
    const { reader, fetchBytes } = setup();
    const html = await reader.inline(`<img src="${BLOB}"><img src="${BLOB}">`);
    expect(html).toBe('<img src="cid:ehlo-inline-1"><img src="cid:ehlo-inline-1">');
    expect(fetchBytes).toHaveBeenCalledTimes(1);
    expect(reader.images()).toHaveLength(1);
  });

  it('keeps numbering across the body and the quote', async () => {
    const { reader } = setup();
    await reader.inline(`<img src="${BLOB}">`);
    expect(await reader.inline('<img src="blob:https://mail.google.com/2222">')).toBe(
      '<img src="cid:ehlo-inline-2">',
    );
    expect(reader.images().map((image) => image.contentId)).toEqual([
      'ehlo-inline-1',
      'ehlo-inline-2',
    ]);
  });

  it('does not trust a content ID that could break out of an address', async () => {
    const { reader } = setup();
    await reader.inline(`<img src="${BLOB}" data-surl="cid:a b&quot;>">`);
    expect(reader.images()[0]?.contentId).toBe('ehlo-inline-1');
  });

  it('names a picture whose description is not a file name', async () => {
    const { reader } = setup();
    await reader.inline(`<img src="${BLOB}" alt="A photo of the harbour">`);
    expect(reader.images()[0]?.filename).toBe('image-1.png');
  });

  it('fails the read when a picture cannot be downloaded', async () => {
    const { reader } = setup(async () => {
      throw new Error('offline');
    });
    const failure = await reader.inline(`<img src="${BLOB}">`).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DraftReadError);
    expect((failure as DraftReadError).part).toBe(
      'a picture in the message (remove it, or the quoted text that holds it, to send without it)',
    );
  });

  it('neither fetches nor rewrites a Gmail address that is not a picture Gmail made', async () => {
    const { reader, fetchBytes } = setup();
    const html =
      '<img src="https://mail.google.com/mail/u/0/?logout"><img src="https://mail.google.com/nope.png"><img src="//mail.google.com/x">';
    expect(await reader.inline(html)).toBe(html);
    expect(fetchBytes).not.toHaveBeenCalled();
  });

  it('does not fetch from another signed-in account', async () => {
    const { reader, fetchBytes } = setup();
    const html = '<img src="https://mail.google.com/mail/u/1/?view=fimg&amp;attid=0.1">';
    expect(await reader.inline(html)).toBe(html);
    expect(fetchBytes).not.toHaveBeenCalled();
  });

  it('downloads the picture address Gmail puts in quoted text', async () => {
    const { reader, fetchBytes } = setup();
    const html = await reader.inline(
      '<img src="https://mail.google.com/mail/u/0/?ui=2&amp;ik=abc123&amp;attid=0.1&amp;permmsgid=msg-f:1882&amp;th=1a20&amp;view=fimg&amp;fur=ip&amp;sz=s0-l75-ft&amp;disp=emb&amp;realattid=ii_mwtuwb3t0&amp;zw" alt="image.png" width="422" height="472" data-surl="cid:ii_mwtuwb3t0">',
    );
    expect(fetchBytes).toHaveBeenCalledTimes(1);
    expect(html).toBe('<img src="cid:ii_mwtuwb3t0" alt="image.png" width="422" height="472">');
  });

  it('fails the read when Gmail answers with something that is not an image', async () => {
    const { reader } = setup(async () => ({ bytes: new Uint8Array(), contentType: 'text/html' }));
    await expect(reader.inline('<img src="?view=fimg">')).rejects.toBeInstanceOf(DraftReadError);
  });

  it('gives the same result every time for the same HTML', async () => {
    const html = `<img src="${BLOB}" alt="photo.png"><img src="?view=fimg&amp;attid=0.2">`;
    const first = setup().reader;
    const second = setup().reader;
    expect(await first.inline(html)).toBe(await second.inline(html));
    expect(first.images()).toEqual(second.images());
  });
});
