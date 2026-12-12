const RECIPIENT_ROWS = '.GS tr';
const OWN_ROW = 'ehlo-from-row';

function gmailRows(compose: Element): HTMLTableRowElement[] {
  return [...compose.querySelectorAll<HTMLTableRowElement>(RECIPIENT_ROWS)].filter(
    (row) => !row.classList.contains(OWN_ROW) && !row.classList.contains('inboxsdk__recipient_row'),
  );
}

export function findGmailFromRow(compose: Element): HTMLTableRowElement | null {
  return (
    gmailRows(compose).find(
      (row) =>
        row.querySelector('[role="button"][aria-haspopup="true"]') !== null &&
        row.querySelector('input[role="combobox"]') === null,
    ) ?? null
  );
}

export function placeFromRow(compose: Element, content: HTMLElement): (() => void) | null {
  const first = gmailRows(compose)[0];
  const parent = first?.parentElement;
  if (!first || !parent) return null;

  const doc = compose.ownerDocument;
  const row = doc.createElement('tr');
  row.className = `bzf ${OWN_ROW}`;

  const labelCell = doc.createElement('td');
  labelCell.className = 'ok az4';
  const label = doc.createElement('span');
  label.className = 'gO zl';
  label.textContent = 'From';
  labelCell.append(label);

  const contentCell = doc.createElement('td');
  contentCell.className = 'az3';
  contentCell.append(content);

  row.append(labelCell, contentCell);
  const neighbour = findGmailFromRow(compose) ?? first;
  (neighbour.parentElement ?? parent).insertBefore(row, neighbour);
  return () => row.remove();
}
