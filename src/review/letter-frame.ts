import { renderBody, withSignature } from '../batch/render';
import type { BodyLink } from '../batch/render';
import { el } from '../ui/dom';

// The page can measure the frame, and nothing in the frame can run.
const SANDBOX = 'allow-same-origin allow-popups allow-popups-to-escape-sandbox';
const POLICY = "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'";
const LEAST_HEIGHT = 80;

// A message brings its own colors, chosen for a white page, so it is shown on one in both themes.
const STYLE = `html { color-scheme: light; }
body { margin: 0; color: #222; background: #fff; font: 14px/1.55 Arial, Helvetica, sans-serif; overflow-wrap: anywhere; }
body > div > :first-child { margin-top: 0; }
img { max-width: 100%; height: auto; }
a { color: #1155cc; }`;

export function letterDocument(html: string): string {
  return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${POLICY}"><base target="_blank"><style>${STYLE}</style></head><body>${html}</body></html>`;
}

export function letterFrame(input: {
  body: string;
  signatureHtml: string | null | undefined;
  title: string;
}): { frame: HTMLIFrameElement; links: BodyLink[] } {
  const { html, links } = renderBody(input.body);
  const frame = el('iframe', {
    class: 'letter-body',
    attrs: {
      title: input.title,
      sandbox: SANDBOX,
      referrerpolicy: 'no-referrer',
      srcdoc: letterDocument(withSignature(`<div dir="ltr">${html}</div>`, input.signatureHtml)),
    },
  });
  const fit = (): void => {
    const height = frame.contentDocument?.documentElement.scrollHeight ?? 0;
    frame.style.height = `${Math.max(LEAST_HEIGHT, height)}px`;
  };
  frame.addEventListener('load', () => {
    fit();
    const { contentDocument } = frame;
    if (contentDocument === null || typeof ResizeObserver === 'undefined') return;
    // Pictures in a signature arrive later, and the window can change its width.
    new ResizeObserver(fit).observe(contentDocument.body);
  });
  return { frame, links };
}
