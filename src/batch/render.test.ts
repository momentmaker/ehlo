// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderBody, withSignature } from './render';

function page(markdown: string): HTMLElement {
  const holder = document.createElement('div');
  holder.innerHTML = renderBody(markdown).html;
  return holder;
}

describe('renderBody', () => {
  it('makes paragraphs, and keeps single line breaks as a mail program would', () => {
    const shown = page('Hi Grace,\n\nOne line\nand the next.');
    expect(shown.querySelectorAll('p')).toHaveLength(2);
    expect(shown.querySelectorAll('br')).toHaveLength(1);
  });

  it('makes emphasis, lists and links', () => {
    const shown = page('**Bold** and *soft*\n\n- one\n- two\n\n[site](https://example.org/)');
    expect(shown.querySelector('strong')?.textContent).toBe('Bold');
    expect(shown.querySelector('em')?.textContent).toBe('soft');
    expect(shown.querySelectorAll('li')).toHaveLength(2);
    expect(shown.querySelector('a')?.getAttribute('href')).toBe('https://example.org/');
  });

  it.each([
    '<script>alert(1)</script>',
    'Hi <img src=x onerror=alert(1)> there',
    '<iframe src="https://example.org"></iframe>',
    '<a href="javascript:alert(1)">x</a>',
  ])('shows HTML as the text it is: %s', (markdown) => {
    const shown = page(markdown);
    expect(shown.querySelector('script, img, iframe, a')).toBeNull();
    expect(shown.textContent?.trim()).toBe(markdown);
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,x',
    '/relative',
    'file:///etc/passwd',
  ])('does not make a link to %s', (href) => {
    const shown = page(`[press](${href})`);
    expect(shown.querySelector('a')).toBeNull();
    expect(shown.textContent).toContain('press');
  });

  it('loads no picture, which could report that the message was opened', () => {
    const shown = page('![logo](https://example.org/pixel.png)');
    expect(shown.querySelector('img')).toBeNull();
    expect(shown.textContent).toContain('logo');
  });

  it('lists where every link leads, with the text that hides it', () => {
    expect(
      renderBody('[your bank](https://evil.example/) and https://example.org/a').links,
    ).toEqual([
      { text: 'your bank', href: 'https://evil.example/' },
      { text: 'https://example.org/a', href: 'https://example.org/a' },
    ]);
  });
});

describe('withSignature', () => {
  it('puts the signature below the message, marked the way Gmail marks one', () => {
    const holder = document.createElement('div');
    holder.innerHTML = withSignature('<p>Hi</p>', '<b>Me</b>');
    const block = holder.querySelector('[data-smartmail="gmail_signature"]');
    expect(block?.textContent).toBe('Me');
    expect(holder.textContent).toBe('HiMe');
  });

  it.each([null, undefined, ''])('adds nothing for an address without one (%s)', (signature) => {
    expect(withSignature('<p>Hi</p>', signature)).toBe('<p>Hi</p>');
  });
});
