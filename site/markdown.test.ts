// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderMarkdown, slug } from './markdown';

const PAGES = { 'setup.md': '/guide/', 'dns-cloudflare.md': '/guide/cloudflare/' };

function render(source: string): Document {
  return new DOMParser().parseFromString(renderMarkdown(source, PAGES).html, 'text/html');
}

function hrefs(doc: Document): (string | null)[] {
  return [...doc.querySelectorAll('a')].map((a) => a.getAttribute('href'));
}

describe('slug', () => {
  it.each([
    ['1. Verify your domain in Resend', '1-verify-your-domain-in-resend'],
    ['3. Install ehlo', '3-install-ehlo'],
    ['The quick way: let Resend add them', 'the-quick-way-let-resend-add-them'],
    ['Receiving and sending, side by side', 'receiving-and-sending-side-by-side'],
    ['Über `code` & more', 'über-code--more'],
  ])('gives "%s" the anchor GitHub gives it', (heading, anchor) => {
    expect(slug(heading)).toBe(anchor);
  });
});

describe('renderMarkdown', () => {
  it('gives every heading its anchor', () => {
    const doc = render('# Title\n\n## 2. Create a key\n\n### Updating');
    expect([...doc.querySelectorAll('h1, h2, h3')].map((heading) => heading.id)).toEqual([
      'title',
      '2-create-a-key',
      'updating',
    ]);
  });

  it('keeps two headings with the same words apart', () => {
    const doc = render('## Notes\n\n## Notes\n\n## Notes');
    expect([...doc.querySelectorAll('h2')].map((heading) => heading.id)).toEqual([
      'notes',
      'notes-1',
      'notes-2',
    ]);
  });

  it('reports the title and the sections', () => {
    const rendered = renderMarkdown('# Title\n\n## One\n\n### Deeper\n\n## Two', PAGES);
    expect(rendered.title).toBe('Title');
    expect(rendered.sections).toEqual([
      { id: 'one', text: 'One' },
      { id: 'two', text: 'Two' },
    ]);
  });

  it('points links between the documents at the pages of the site', () => {
    const doc = render('[a](dns-cloudflare.md) and [b](setup.md#5-use-it)');
    expect(hrefs(doc)).toEqual(['/guide/cloudflare/', '/guide/#5-use-it']);
  });

  it('leaves alone a link to another site, to mail, or to a place on the same page', () => {
    const doc = render(
      '[a](https://resend.com/domains) <https://resend.com/docs?a=1&b=2> [c](mailto:a@example.org) [d](#notes)',
    );
    expect(hrefs(doc)).toEqual([
      'https://resend.com/domains',
      'https://resend.com/docs?a=1&b=2',
      'mailto:a@example.org',
      '#notes',
    ]);
  });

  it('stops at a link to a file the site has no page for', () => {
    expect(() => render('[checks](manual-test.md)')).toThrow('manual-test.md');
  });

  it('stops at a link that would run a script', () => {
    expect(() => render('[x](javascript:alert(1))')).toThrow('javascript:alert(1)');
  });

  it('shows HTML typed into a document as text', () => {
    const doc = render('<script>alert(1)</script>\n\nA <img src=x onerror=alert(1)> here.');
    expect(doc.querySelector('script, img')).toBeNull();
    expect(doc.body.textContent).toContain('<script>alert(1)</script>');
    expect(doc.body.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('stops at a picture, which the policy would not load', () => {
    expect(() => render('![a diagram](https://example.org/a.png)')).toThrow('picture');
  });

  it('lets a wide table scroll by itself', () => {
    const doc = render('| a | b |\n| --- | --- |\n| 1 | 2 |');
    expect(doc.querySelectorAll('.table-wrap > table')).toHaveLength(1);
  });

  it('keeps code as code', () => {
    const doc = render('Type `<table>` or `npm ci`.');
    expect([...doc.querySelectorAll('code')].map((code) => code.textContent)).toEqual([
      '<table>',
      'npm ci',
    ]);
    expect(doc.querySelector('.table-wrap')).toBeNull();
  });
});
