import {
  cleanSignature,
  isBlankSignature,
  keyOfSignature,
  MAX_SIGNATURE_INPUT,
  signatureFragment,
} from '../signature/clean-signature';
import { button, el } from '../ui/dom';

const PICTURE_LEFT_OUT =
  'A picture was left out. ehlo keeps only pictures that load from an https address, such as one on your website.';
const FILE_LEFT_OUT = 'A file cannot be part of a signature, so nothing was added.';
const TOO_LARGE = 'That was too large to paste as a signature, so nothing was added.';
const NO_DROPPING = 'Nothing can be dropped here. Copy it and paste it instead.';

export interface SignatureEditor {
  element: HTMLElement;
  // The cleaned signature, or '' when there is nothing to show.
  html(): string;
  // True when it holds more than can be read as a signature. html() is '' then, which must not be
  // taken for the user having removed their signature.
  tooLong(): boolean;
  // Offers the signature Gmail has for the address being edited. Null takes the offer away.
  offer(gmailHtml: string | null): void;
}

let editorsMade = 0;

function textFragment(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment();
  text.split(/\r?\n/).forEach((line, index) => {
    if (index > 0) fragment.append(document.createElement('br'));
    fragment.append(line);
  });
  return fragment;
}

// A picture copied together with text arrives written into the HTML itself. It could never be
// kept, and its size alone must not cost the user the words around it.
function withoutEmbeddedData(html: string): string {
  return html.replace(/(\ssrc\s*=\s*)(["'])data:[^"']*\2/gi, '$1$2$2');
}

function picturesIn(html: string): number {
  return new DOMParser().parseFromString(html, 'text/html').querySelectorAll('img').length;
}

function insertAtCaret(editor: HTMLElement, fragment: DocumentFragment): void {
  const selection = document.getSelection();
  const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  if (range === null || !editor.contains(range.commonAncestorContainer)) {
    editor.append(fragment);
    return;
  }
  range.deleteContents();
  range.insertNode(fragment);
  range.collapse(false);
}

// Fires `input` on itself after every change it makes, as typing does.
export function signatureEditor(initial: string): SignatureEditor {
  editorsMade += 1;
  const labelId = `ehlo-signature-${editorsMade}`;
  const editor = el('div', {
    class: 'signature-editor',
    attrs: {
      contenteditable: 'true',
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-labelledby': labelId,
    },
  });
  editor.append(signatureFragment(initial, document));
  const note = el('p', { class: 'note small', attrs: { role: 'status' } });
  let offered: string | null = null;

  const changed = (): void => {
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const adopt = button('Use the signature Gmail has for this address', () => {
    if (offered === null) return;
    editor.replaceChildren(signatureFragment(offered, document));
    note.textContent = '';
    changed();
  });
  adopt.hidden = true;

  // The browser would put pasted HTML into the page as it is. Only the cleaned form goes in.
  editor.addEventListener('paste', (event) => {
    event.preventDefault();
    const data = event.clipboardData;
    const rich = withoutEmbeddedData(data?.getData('text/html') ?? '');
    const files = [...(data?.files ?? [])];
    if (rich.length > MAX_SIGNATURE_INPUT) {
      note.textContent = TOO_LARGE;
      return;
    }
    if (rich === '' && files.length > 0) {
      // A copied file brings its name along as text, which is not what the user meant to paste.
      note.textContent = files.some((file) => file.type.startsWith('image/'))
        ? PICTURE_LEFT_OUT
        : FILE_LEFT_OUT;
      return;
    }
    const fragment =
      rich === ''
        ? textFragment(data?.getData('text/plain') ?? '')
        : signatureFragment(rich, document);
    const picturesKept = fragment.querySelectorAll('img').length;
    note.textContent = rich !== '' && picturesIn(rich) > picturesKept ? PICTURE_LEFT_OUT : '';
    insertAtCaret(editor, fragment);
    changed();
  });
  editor.addEventListener('drop', (event) => {
    event.preventDefault();
    note.textContent = NO_DROPPING;
  });

  return {
    element: el('div', { class: 'field signature-field' }, [
      el('span', { class: 'label', text: 'Signature (optional)', attrs: { id: labelId } }),
      editor,
      el('span', {
        class: 'muted small',
        text: 'Type it, or paste it from Gmail’s settings. It takes the place of Gmail’s signature when you send from this address.',
      }),
      note,
      adopt,
    ]),

    html() {
      const cleaned = cleanSignature(editor.innerHTML);
      return isBlankSignature(cleaned) ? '' : cleaned;
    },

    tooLong: () => editor.innerHTML.length > MAX_SIGNATURE_INPUT,

    offer(gmailHtml) {
      offered = gmailHtml;
      adopt.hidden =
        gmailHtml === null || keyOfSignature(gmailHtml) === keyOfSignature(editor.innerHTML);
    },
  };
}
