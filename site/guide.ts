import { escapeHtml } from './html';
import type { Page } from './layout';
import { renderMarkdown } from './markdown';

// The files in docs/ that the site shows, and where.
export const GUIDE_PAGES: Record<string, string> = {
  'setup.md': '/guide/',
  'dns-cloudflare.md': '/guide/cloudflare/',
  'agents.md': '/guide/agents/',
};

export function guidePage(path: string, source: string, description: string): Page {
  const { title, sections, html } = renderMarkdown(source, GUIDE_PAGES);
  if (title === '') throw new Error(`The document for ${path} has no "# Title" line.`);
  const contents = sections
    .map(({ id, text }) => `<li><a href="#${escapeHtml(id)}">${escapeHtml(text)}</a></li>`)
    .join('\n');
  return {
    path,
    title: `${title} · ehlo`,
    description,
    body: `<div class="doc">
<nav class="toc" aria-label="On this page">
<p class="heading">On this page</p>
<ol>
${contents}
</ol>
</nav>
<article class="prose">
${html}
</article>
</div>`,
  };
}
