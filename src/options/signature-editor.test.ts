// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { signatureEditor } from './signature-editor';

const OFFER = 'Use the signature Gmail has for this address';

afterEach(() => {
  document.getSelection()?.removeAllRanges();
  document.body.replaceChildren();
});

function mount(initial = '') {
  const made = signatureEditor(initial);
  document.body.append(made.element);
  const editor = made.element.querySelector('.signature-editor') as HTMLElement;
  const changed = vi.fn();
  made.element.addEventListener('input', changed);
  return {
    html: made.html,
    offer: made.offer,
    element: made.element,
    editor,
    changed,
    note: () => made.element.querySelector('[role="status"]')?.textContent ?? '',
    offerButton: () =>
      [...made.element.querySelectorAll('button')].find(
        (candidate) => candidate.textContent === OFFER,
      ) as HTMLButtonElement,
  };
}

function send(editor: HTMLElement, type: string, data: Record<string, string> = {}): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, {
    clipboardData: { getData: (format: string) => data[format] ?? '' },
  });
  editor.dispatchEvent(event);
  return event;
}

function caretAt(node: Node, offset: number): void {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  document.getSelection()?.removeAllRanges();
  document.getSelection()?.addRange(range);
}

describe('signatureEditor', () => {
  it('starts from the stored signature, cleaned', () => {
    const { editor, html } = mount('<b onclick="x">Ada</b>');
    expect(editor.innerHTML).toBe('<b>Ada</b>');
    expect(html()).toBe('<b>Ada</b>');
  });

  it('is a labeled text box for people who hear the page', () => {
    const { editor, element } = mount();
    expect(editor.getAttribute('contenteditable')).toBe('true');
    expect(editor.getAttribute('role')).toBe('textbox');
    expect(editor.getAttribute('aria-multiline')).toBe('true');
    const label = element.querySelector(`#${editor.getAttribute('aria-labelledby')}`);
    expect(label?.textContent).toBe('Signature (optional)');
  });

  it('reads an editor with nothing to show as no signature', () => {
    const { editor, html } = mount();
    editor.innerHTML = '<div><br></div>';
    expect(html()).toBe('');
  });

  it('hands over what is in it, cleaned', () => {
    const { editor, html } = mount();
    editor.innerHTML = '<div style="position: fixed; color: red">Ada</div>';
    expect(html()).toBe('<div style="color: red">Ada</div>');
  });

  it('cleans what is pasted before it enters the page', () => {
    const { editor, changed, note } = mount();
    const event = send(editor, 'paste', {
      'text/html':
        '<b>Ada</b><img src="data:image/png;base64,AAAA" onerror="x"><script>1</script><a href="javascript:x">link</a>',
    });
    expect(event.defaultPrevented).toBe(true);
    expect(editor.innerHTML).toBe('<b>Ada</b>link');
    expect(note()).toContain('A picture was left out');
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('keeps a pasted picture that loads from an https address, and says nothing', () => {
    const { editor, note } = mount();
    send(editor, 'paste', { 'text/html': '<img src="https://example.com/logo.png" alt="Logo">' });
    expect(editor.innerHTML).toBe('<img src="https://example.com/logo.png" alt="Logo">');
    expect(note()).toBe('');
  });

  it('puts what is pasted where the caret is', () => {
    const { editor } = mount('<div>ab</div>');
    caretAt(editor.querySelector('div')?.firstChild as Node, 1);
    send(editor, 'paste', { 'text/html': '<i>X</i>' });
    expect(editor.innerHTML).toBe('<div>a<i>X</i>b</div>');
  });

  it('adds what is pasted at the end when the caret is somewhere else on the page', () => {
    const { editor } = mount('<div>ab</div>');
    const outside = document.createElement('p');
    outside.textContent = 'elsewhere';
    document.body.append(outside);
    caretAt(outside.firstChild as Node, 2);
    send(editor, 'paste', { 'text/html': '<i>X</i>' });
    expect(editor.innerHTML).toBe('<div>ab</div><i>X</i>');
    expect(outside.textContent).toBe('elsewhere');
  });

  it('pastes plain text as text, keeping its lines', () => {
    const { editor, note } = mount();
    send(editor, 'paste', { 'text/plain': 'Ada <b>\nEngine Co.' });
    expect(editor.innerHTML).toBe('Ada &lt;b&gt;<br>Engine Co.');
    expect(note()).toBe('');
  });

  it('takes nothing that is dropped onto it', () => {
    const { editor } = mount();
    expect(send(editor, 'drop').defaultPrevented).toBe(true);
    expect(editor.innerHTML).toBe('');
  });

  it('offers the signature Gmail has when it differs, and takes it over cleaned', () => {
    const { editor, offer, offerButton, changed } = mount('<div>Mine</div>');
    expect(offerButton().hidden).toBe(true);
    offer('<div onclick="x">From Gmail</div>');
    expect(offerButton().hidden).toBe(false);
    offerButton().click();
    expect(editor.innerHTML).toBe('<div>From Gmail</div>');
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('makes no offer of a signature it already holds, or of none', () => {
    const { offer, offerButton } = mount('<p>From <b>Gmail</b></p>');
    offer('<div>From Gmail</div>');
    expect(offerButton().hidden).toBe(true);
    offer(null);
    expect(offerButton().hidden).toBe(true);
  });
});
