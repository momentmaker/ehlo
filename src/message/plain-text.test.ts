import { describe, expect, it } from 'vitest';
import { htmlToPlainText } from './plain-text';

describe('htmlToPlainText', () => {
  it('turns line breaks and block ends into newlines and decodes entities', () => {
    expect(htmlToPlainText('<div>Hello<br>world</div><div>Second &amp; last</div>')).toBe(
      'Hello\nworld\nSecond & last',
    );
  });

  it('collapses runs of blank lines to one', () => {
    expect(htmlToPlainText('<div>a</div><div><br></div><div>b</div>')).toBe('a\n\nb');
  });

  it('decodes each entity once and drops styles and images', () => {
    const html = '<p>1 &amp;lt; 2</p><style>p{color:red}</style><img src="cid:x">';
    expect(htmlToPlainText(html)).toBe('1 &lt; 2');
  });

  it('keeps quoted text readable', () => {
    const html =
      '<div>Reply</div><br><div class="gmail_quote"><div>On Mon wrote:<br></div><blockquote>Earlier text</blockquote></div>';
    expect(htmlToPlainText(html)).toBe('Reply\n\nOn Mon wrote:\n\nEarlier text');
  });
});
