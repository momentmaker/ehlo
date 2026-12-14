// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  BLANK_SIGNATURE_KEY,
  cleanSignature,
  isBlankSignature,
  keyOfElement,
  keyOfSignature,
  signatureFragment,
} from './clean-signature';

const REALISTIC =
  '<table border="0" cellpadding="0" cellspacing="0"><tbody><tr>' +
  '<td valign="top"><img src="https://example.com/logo.png" alt="Logo" width="48" height="48"></td>' +
  '<td style="padding-left: 10px; font-family: Arial, sans-serif; font-size: 12px">' +
  '<b>Ada Lovelace</b><br>Engine Co.<br>' +
  '<a href="https://example.com/" target="_blank" rel="noopener noreferrer">example.com</a>' +
  '</td></tr></tbody></table>';

function withAttribute(tag: string, name: string, value: string, text = ''): string {
  const element = document.createElement(tag);
  element.setAttribute(name, value);
  element.textContent = text;
  return element.outerHTML;
}

describe('cleanSignature', () => {
  it('keeps plain formatting', () => {
    const html = '<div><b>Ada</b> <i>Lovelace</i><br><span>Engine Co.</span></div>';
    expect(cleanSignature(html)).toBe(html);
  });

  it('keeps a realistic signature as it is', () => {
    expect(cleanSignature(REALISTIC)).toBe(REALISTIC);
  });

  it('keeps links to the web and to mail, and makes them open safely', () => {
    expect(cleanSignature('<a href="https://example.com/a?b=1">site</a>')).toBe(
      '<a href="https://example.com/a?b=1" target="_blank" rel="noopener noreferrer">site</a>',
    );
    expect(cleanSignature('<a href="mailto:ada@example.com">mail</a>')).toContain(
      'href="mailto:ada@example.com"',
    );
    expect(cleanSignature('<a href="http://example.com/">old</a>')).toContain(
      'href="http://example.com/"',
    );
  });

  it.each([
    'javascript:alert(1)',
    ' jAvAsCrIpT:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:x',
    'file:///etc/passwd',
    'chrome-extension://abc/page.html',
    '/relative',
    '',
  ])('drops a link to %j but keeps its words', (href) => {
    expect(cleanSignature(withAttribute('a', 'href', href, 'words'))).toBe('words');
  });

  it('keeps a picture that loads from an https address, with its size and description', () => {
    expect(
      cleanSignature(
        '<img src="https://example.com/logo.png" alt="Logo" width="120" height="40" class="x" onerror="alert(1)" srcset="https://evil.example/x.png 2x">',
      ),
    ).toBe('<img src="https://example.com/logo.png" alt="Logo" width="120" height="40">');
  });

  it.each([
    'http://example.com/logo.png',
    'data:image/png;base64,AAAA',
    'blob:https://mail.google.com/1f0e',
    'cid:logo',
    'logo.png',
    '',
  ])('drops a picture whose address is %j', (src) => {
    expect(cleanSignature(withAttribute('img', 'src', src))).toBe('');
  });

  it.each([
    '<script>alert(1)</script>',
    '<style>@import "https://evil.example/x.css";</style>',
    '<iframe src="https://evil.example"></iframe>',
    '<object data="https://evil.example"></object>',
    '<embed src="https://evil.example">',
    '<form action="https://evil.example"><input name="q"><button>Go</button></form>',
    '<link rel="stylesheet" href="https://evil.example/x.css">',
    '<meta http-equiv="refresh" content="0;url=https://evil.example">',
    '<base href="https://evil.example/">',
    '<svg><script>alert(1)</script><a href="https://evil.example">x</a></svg>',
    '<math><mi>x</mi></math>',
    '<video src="https://evil.example/a.mp4"></video>',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>"></p></noscript>',
    '<template><b>hidden</b></template>',
    '<!-- a comment -->',
  ])('drops %s whole', (hostile) => {
    expect(cleanSignature(`before${hostile}after`)).toBe('beforeafter');
  });

  it('drops a wrapper it does not know but keeps what is inside', () => {
    expect(cleanSignature('<article><marquee>Hi <b>there</b></marquee></article>')).toBe(
      'Hi <b>there</b>',
    );
  });

  it('drops event handlers and every attribute it was not told to keep', () => {
    expect(
      cleanSignature(
        '<div onclick="alert(1)" id="x" class="y" contenteditable="true" data-smartmail="gmail_signature" dir="ltr">Hi</div>',
      ),
    ).toBe('<div dir="ltr">Hi</div>');
  });

  it('keeps a table with its layout', () => {
    const html =
      '<table width="100%" border="0" cellpadding="4" cellspacing="0"><tbody><tr>' +
      '<td width="60" valign="top">A</td><td colspan="2" bgcolor="#eeeeee">B</td>' +
      '</tr></tbody></table>';
    expect(cleanSignature(html)).toBe(html);
  });

  it('keeps the styles that only change how text looks', () => {
    const html =
      '<span style="color: #333; font-family: Arial, sans-serif; font-size: 12px; margin-top: 4px; border-left: 2px solid rgb(200, 0, 0)">x</span>';
    expect(cleanSignature(html)).toBe(html);
  });

  it.each([
    'background: url(https://evil.example/x.png)',
    'background-image: url("https://evil.example/x.png")',
    'background-color: u\\rl(https://evil.example/x.png)',
    'width: expression(alert(1))',
    'position: fixed',
    'top: 0',
    'z-index: 9999',
    'display: none',
    'behavior: url(x.htc)',
    'color: var(--x)',
    'width: calc(100% - 1px)',
    'color: red /* x */',
    'color: r\\65 d',
    'content: "x"',
    '-webkit-mask: url(x)',
    'color: red}body{display:none',
    'margin-top: -9999px',
    'margin: 0 -500px',
    'margin-left: -100%',
    'padding: 3000px',
    'width: 99999px',
    'width: 500%',
    'border: 9999px solid red',
    'vertical-align: -9999px',
    'letter-spacing: 999px',
    'font-size: 0',
    'line-height: 0',
    'font: 0/0 a',
    'color: red !important',
  ])('drops the style "%s" and keeps the safe one beside it', (declaration) => {
    const html = withAttribute('span', 'style', `font-size: 12px; ${declaration}`, 'x');
    expect(cleanSignature(html)).toBe('<span style="font-size: 12px">x</span>');
  });

  it('keeps the sizes a signature really uses', () => {
    const html =
      '<span style="width: 600px; max-width: 100%; margin: 0 0 8px; padding: 4px 10px; ' +
      'border: 1px solid #cccccc; border-left: 3px solid rgb(255, 90, 54); line-height: 1.4; ' +
      'font: bold 12px/1.4 Arial; font-size: 120%; font-weight: 700; color: #999999; ' +
      'letter-spacing: 0.5px">x</span>';
    expect(cleanSignature(html)).toBe(html);
  });

  it('survives nesting deeper than any signature needs', () => {
    const deep = `${'<div>'.repeat(2000)}x${'</div>'.repeat(2000)}`;
    expect(cleanSignature(deep)).not.toContain('x');
  });

  it('reads input far larger than any signature as nothing', () => {
    expect(cleanSignature('a'.repeat(200_001))).toBe('');
  });

  it('gives the same result when cleaned again', () => {
    const once = cleanSignature(`<div onclick="x">${REALISTIC}<script>1</script></div>`);
    expect(cleanSignature(once)).toBe(once);
  });
});

describe('signatureFragment', () => {
  it('builds the cleaned signature as nodes of the page it is for', () => {
    const holder = document.createElement('div');
    holder.append(signatureFragment('<b onclick="x">Ada</b><script>1</script>', document));
    expect(holder.innerHTML).toBe('<b>Ada</b>');
    expect(holder.firstElementChild?.ownerDocument).toBe(document);
  });
});

describe('keyOfSignature', () => {
  it('is the same for the same words and pictures in different markup', () => {
    expect(keyOfSignature('<div>Ada Lovelace</div><div>Engine&nbsp;Co.</div>')).toBe(
      keyOfSignature('<p><b>Ada</b> Lovelace<br>\n  Engine Co.</p>'),
    );
  });

  it('differs when a word differs', () => {
    expect(keyOfSignature('<div>Ada Lovelace</div>')).not.toBe(
      keyOfSignature('<div>Ada Byron</div>'),
    );
  });

  it('differs when a picture differs', () => {
    expect(keyOfSignature('<img src="https://example.com/a.png">')).not.toBe(
      keyOfSignature('<img src="https://example.com/b.png">'),
    );
  });

  it('reads an empty block, in any of the ways Gmail leaves one, as blank', () => {
    for (const empty of ['', '<br>', '<div><br></div>', ' &nbsp; ']) {
      expect(keyOfSignature(empty)).toBe(BLANK_SIGNATURE_KEY);
      expect(isBlankSignature(empty)).toBe(true);
    }
    expect(isBlankSignature('<div>x</div>')).toBe(false);
    expect(isBlankSignature('<img src="https://example.com/a.png">')).toBe(false);
  });
});

describe('keyOfElement', () => {
  function element(html: string): HTMLElement {
    const made = document.createElement('div');
    made.innerHTML = html;
    return made;
  }

  it('agrees with the key of the same signature as text', () => {
    const html = '<div><b>Ada</b> Lovelace</div><img src="https://example.com">';
    expect(keyOfElement(element(html))).toBe(keyOfSignature(html));
  });

  it.each([
    ['a picture that would not be kept', '<img src="data:image/png;base64,AAAA">'],
    ['text in an element that would not be kept', '<select><option>more</option></select>'],
    ['text nested deeper than would be kept', `${'<div>'.repeat(45)}more${'</div>'.repeat(45)}`],
  ])('counts %s, because it is there', (_what, extra) => {
    const html = `<div>Ada</div>${extra}`;
    expect(keyOfElement(element(html))).not.toBe(keyOfSignature(html));
    expect(keyOfElement(element(extra))).not.toBe(BLANK_SIGNATURE_KEY);
  });
});
