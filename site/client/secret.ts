const ANSWER = '250 pleased to meet you';
const SHOWN_MS = 3_200;

// Effect 9. Fed every key pressed outside a field, it calls back when the last keys spell the
// word.
export function createSecret(
  word: string,
  found: () => void,
): (key: string, typing: boolean) => void {
  let got = '';
  return (key, typing) => {
    if (typing || key.length !== 1) {
      got = '';
      return;
    }
    got = `${got}${key.toLowerCase()}`.slice(-word.length);
    if (got !== word) return;
    got = '';
    found();
  };
}

function isField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

// EHLO is how one mail server greets another. This is what the other one says back.
export function listenForSecret(doc: Document): void {
  let showing: HTMLElement | null = null;
  const key = createSecret('ehlo', () => {
    showing?.remove();
    const answer = doc.createElement('p');
    answer.className = 'secret';
    answer.setAttribute('role', 'status');
    answer.textContent = ANSWER;
    doc.body.append(answer);
    showing = answer;
    doc.defaultView?.setTimeout(() => answer.remove(), SHOWN_MS);
  });
  doc.addEventListener('keydown', (event) => key(event.key, isField(event.target)));
}
