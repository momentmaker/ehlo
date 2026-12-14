// A signature is written into Gmail's page and into ehlo's own options page, so nothing in it is
// taken on trust: what is kept is rebuilt piece by piece from the lists below.

// Longer input is read as nothing, so a caller that must not lose it checks the length first.
export const MAX_SIGNATURE_INPUT = 200_000;
const MAX_DEPTH = 40;
const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const ELEMENT = 1;
const TEXT = 3;

export const BLANK_SIGNATURE_KEY = JSON.stringify(['', []]);

const KEPT = new Set(
  (
    'a b strong i em u s strike del br p div span font img table thead tbody tfoot tr td th ' +
    'ul ol li blockquote hr small sub sup center h1 h2 h3 h4 h5 h6'
  ).split(' '),
);

// Dropped together with everything inside. Any other element goes but its contents stay.
const DROPPED_WHOLE = new Set(
  (
    'script style iframe frame frameset object embed applet link meta base title head form ' +
    'input button textarea select option noscript template audio video source track canvas ' +
    'map area dialog'
  ).split(' '),
);

const SIZE = /^\d{1,4}%?$/;
const COLOR = /^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i;
const EVERYWHERE: Record<string, RegExp> = {
  dir: /^(ltr|rtl|auto)$/i,
  align: /^(left|right|center|justify)$/i,
};
const CELL: Record<string, RegExp> = {
  width: SIZE,
  height: SIZE,
  colspan: SIZE,
  rowspan: SIZE,
  valign: /^(top|middle|bottom|baseline)$/i,
  bgcolor: COLOR,
};
const BY_ELEMENT: Record<string, Record<string, RegExp>> = {
  img: { alt: /^[^\n]{0,200}$/, width: SIZE, height: SIZE },
  table: { width: SIZE, border: SIZE, cellpadding: SIZE, cellspacing: SIZE, bgcolor: COLOR },
  td: CELL,
  th: CELL,
  font: { color: COLOR, size: /^[+-]?[1-7]$/, face: /^[\w ,'"-]{1,100}$/ },
};

const SIDES = ['', '-top', '-right', '-bottom', '-left'];
const STYLE_PROPERTIES = new Set([
  'color',
  'background-color',
  'font',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'text-decoration',
  'text-align',
  'text-transform',
  'line-height',
  'letter-spacing',
  'vertical-align',
  'white-space',
  'width',
  'height',
  'max-width',
  'border-collapse',
  'border-spacing',
  'border-radius',
  ...SIDES.flatMap((side) => [`margin${side}`, `padding${side}`, `border${side}`]),
]);
const SAFE_FUNCTIONS = new Set(['rgb', 'rgba', 'hsl', 'hsla']);
// A backslash can spell a function name the check below would not see, and a comment can split
// one in two. An exclamation mark is how a declaration overrides the page it lands in.
const NEVER_IN_A_VALUE = /[\\<>{}@!]|\/\*/;
const NEGATIVE_NUMBER = /(^|[\s,(/])-\s*[\d.]/;

// How large a number may be, so that a signature cannot push itself or the text around it out
// of place, and for text how small, so that lines cannot be folded onto each other.
interface Limits {
  max: number;
  maxPercent: number;
  min: number;
}
const ANY_OTHER: Limits = { max: 1000, maxPercent: 100, min: 0 };
const BOX: Limits = { max: 2000, maxPercent: 100, min: 0 };
const SPACE: Limits = { max: 200, maxPercent: 100, min: 0 };
const TEXT_SIZE: Limits = { max: 200, maxPercent: 500, min: 0.5 };
const LIMITS: Record<string, Limits> = {
  width: BOX,
  height: BOX,
  'max-width': BOX,
  font: TEXT_SIZE,
  'font-size': TEXT_SIZE,
  'line-height': TEXT_SIZE,
  'letter-spacing': SPACE,
  'vertical-align': SPACE,
  'border-spacing': SPACE,
  'border-radius': SPACE,
  ...Object.fromEntries(
    SIDES.flatMap((side) =>
      [`margin${side}`, `padding${side}`, `border${side}`].map((name) => [name, SPACE]),
    ),
  ),
};

function numbersFit(value: string, limits: Limits): boolean {
  const plain = value.replace(/[a-z-]+\s*\([^()]*\)/gi, ' ').replace(/#[0-9a-f]{3,8}\b/gi, ' ');
  if (NEGATIVE_NUMBER.test(plain)) return false;
  for (const match of plain.matchAll(/(\d*\.?\d+)\s*(%?)/g)) {
    const number = Number(match[1]);
    if (number < limits.min) return false;
    if (number > (match[2] === '%' ? limits.maxPercent : limits.max)) return false;
  }
  return true;
}

function cleanStyle(style: string): string {
  const kept: string[] = [];
  for (const declaration of style.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    const property = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration.slice(colon + 1).trim();
    if (!STYLE_PROPERTIES.has(property) || value === '' || value.length > 200) continue;
    if (NEVER_IN_A_VALUE.test(value)) continue;
    const called = [...value.matchAll(/([a-z-]+)\s*\(/gi)].map((match) =>
      (match[1] ?? '').toLowerCase(),
    );
    if (called.length !== value.split('(').length - 1) continue;
    if (called.some((name) => !SAFE_FUNCTIONS.has(name))) continue;
    if (!numbersFit(value, LIMITS[property] ?? ANY_OTHER)) continue;
    kept.push(`${property}: ${value}`);
  }
  return kept.join('; ');
}

// Null unless the value is a whole address with one of the schemes.
function addressOf(value: string | null, schemes: string[]): string | null {
  if (value === null) return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  return schemes.includes(url.protocol) ? url.href : null;
}

// Null when the element cannot be kept: a link that leads nowhere safe, a picture that would
// not load from an https address.
function cleanElement(element: Element, doc: Document): HTMLElement | null {
  const tag = element.localName;
  const clean = doc.createElement(tag);
  if (tag === 'a') {
    const href = addressOf(element.getAttribute('href'), ['http:', 'https:', 'mailto:']);
    if (href === null) return null;
    clean.setAttribute('href', href);
    clean.setAttribute('target', '_blank');
    clean.setAttribute('rel', 'noopener noreferrer');
  }
  if (tag === 'img') {
    const src = addressOf(element.getAttribute('src'), ['https:']);
    if (src === null) return null;
    clean.setAttribute('src', src);
  }
  for (const [name, pattern] of Object.entries({ ...EVERYWHERE, ...BY_ELEMENT[tag] })) {
    const value = element.getAttribute(name)?.trim();
    if (value !== undefined && pattern.test(value)) clean.setAttribute(name, value);
  }
  const style = cleanStyle(element.getAttribute('style') ?? '');
  if (style !== '') clean.setAttribute('style', style);
  return clean;
}

function cleanInto(source: Node, target: Node, doc: Document, depth: number): void {
  for (const child of source.childNodes) {
    if (child.nodeType === TEXT) {
      target.appendChild(doc.createTextNode(child.nodeValue ?? ''));
      continue;
    }
    if (child.nodeType !== ELEMENT) continue;
    const element = child as Element;
    if (element.namespaceURI !== HTML_NAMESPACE || depth >= MAX_DEPTH) continue;
    const tag = element.localName;
    if (DROPPED_WHOLE.has(tag)) continue;
    const kept = KEPT.has(tag) ? cleanElement(element, doc) : null;
    if (tag === 'img') {
      if (kept !== null) target.appendChild(kept);
      continue;
    }
    cleanInto(element, kept ?? target, doc, depth + 1);
    if (kept !== null) target.appendChild(kept);
  }
}

// Built in a document of its own, where no picture loads and no script runs.
function cleaned(html: string): HTMLElement {
  const parsed = new DOMParser().parseFromString(
    html.length > MAX_SIGNATURE_INPUT ? '' : html,
    'text/html',
  );
  const holder = parsed.createElement('div');
  cleanInto(parsed.body, holder, parsed, 0);
  return holder;
}

export function cleanSignature(html: string): string {
  return cleaned(html).innerHTML;
}

export function signatureFragment(html: string, doc: Document): DocumentFragment {
  const fragment = doc.createDocumentFragment();
  for (const node of cleaned(html).childNodes) fragment.appendChild(doc.importNode(node, true));
  return fragment;
}

function pictureAddress(src: string | null): string {
  const written = (src ?? '').trim();
  try {
    return new URL(written).href;
  } catch {
    return written;
  }
}

// Words and picture addresses, not markup: Gmail tidies the HTML it is given, and that must not
// read as the user having edited their signature. The element is read as it is, with nothing
// left out, so that what a cleaner would drop still counts as being there.
export function keyOfElement(root: Element): string {
  const words = (root.textContent ?? '').replace(/\s+/g, '');
  const pictures = [...root.querySelectorAll('img')].map((img) =>
    pictureAddress(img.getAttribute('src')),
  );
  return JSON.stringify([words, pictures]);
}

export function keyOfSignature(html: string): string {
  return keyOfElement(cleaned(html));
}

export function isBlankSignature(html: string): boolean {
  return keyOfSignature(html) === BLANK_SIGNATURE_KEY;
}
