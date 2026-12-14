import { Marked, type RendererObject } from 'marked';
import { escapeHtml } from './html';

export interface Section {
  id: string;
  text: string;
}

export interface Rendered {
  title: string;
  sections: Section[];
  html: string;
}

// GitHub's rule for heading anchors. The extension links to them, so the site keeps them.
export function slug(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

function resolveLink(href: string, pages: Record<string, string>): string {
  if (/^(https?:|mailto:)/i.test(href) || href.startsWith('#')) return href;
  const [file = '', fragment] = href.split('#');
  const path = pages[file];
  if (path === undefined)
    throw new Error(`A guide document links to "${href}", and the site has no page for it.`);
  return fragment === undefined ? path : `${path}#${fragment}`;
}

export function renderMarkdown(source: string, pages: Record<string, string>): Rendered {
  let title = '';
  const sections: Section[] = [];
  const seen = new Map<string, number>();

  const renderer: RendererObject = {
    heading({ tokens, depth, text }) {
      const base = slug(text);
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      const id = count === 0 ? base : `${base}-${count}`;
      if (depth === 1 && title === '') title = text;
      if (depth === 2) sections.push({ id, text });
      return `<h${depth} id="${escapeHtml(id)}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
    },
    html({ text }) {
      return escapeHtml(text);
    },
    link({ href, tokens }) {
      const target = escapeHtml(resolveLink(href, pages));
      return `<a href="${target}">${this.parser.parseInline(tokens)}</a>`;
    },
    image({ href }) {
      throw new Error(`A guide document holds a picture (${href}), and the site shows none.`);
    },
  };

  // Raw HTML is escaped above, so every <table> in the output is one the renderer made.
  const html = new Marked({ renderer })
    .parse(source, { async: false })
    .replaceAll('<table>', '<div class="table-wrap"><table>')
    .replaceAll('</table>', '</table></div>');
  return { title, sections, html };
}
