import { Marked } from 'marked';
import type { RendererObject } from 'marked';

export interface BodyLink {
  text: string;
  href: string;
}

export interface RenderedBody {
  html: string;
  // Where every link leads, so a person can see what its text may hide.
  links: BodyLink[];
}

const LINKABLE = /^(https?:\/\/|mailto:)/i;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// For text that marked hands over. What is already an entity stays one: it cannot make a tag.
function escapeText(text: string): string {
  return escapeHtml(text).replace(/&amp;(#\d{1,7}|#x[\da-f]{1,6}|[a-z][a-z\d]{1,31});/gi, '&$1;');
}

// Works without a page, because the service worker has none. A draft comes from outside ehlo, so
// its HTML is shown as text and only a few kinds of link are made.
export function renderBody(markdown: string): RenderedBody {
  const links: BodyLink[] = [];
  const renderer: RendererObject = {
    html({ text, block }) {
      return block ? `<p>${escapeHtml(text.trim())}</p>\n` : escapeHtml(text);
    },
    // After an HTML tag such as <kbd> or <pre>, marked passes text on as it is, tags and all.
    text(token) {
      return 'tokens' in token && token.tokens
        ? this.parser.parseInline(token.tokens)
        : escapeText(token.text);
    },
    checkbox({ checked }) {
      return checked ? '☑ ' : '☐ ';
    },
    link({ href, text, tokens }) {
      const shown = this.parser.parseInline(tokens);
      if (!LINKABLE.test(href)) return shown;
      links.push({ text, href });
      return `<a href="${escapeHtml(href)}">${shown}</a>`;
    },
    // A picture could tell its owner that the message was opened.
    image({ text, href }) {
      return escapeHtml(text === '' ? href : text);
    },
  };
  const html = new Marked({ renderer, gfm: true, breaks: true }).parse(markdown, { async: false });
  return { html, links };
}

export function withSignature(html: string, signatureHtml: string | null | undefined): string {
  if (!signatureHtml) return html;
  return `${html}<div><br></div><div class="gmail_signature" data-smartmail="gmail_signature">${signatureHtml}</div>`;
}
