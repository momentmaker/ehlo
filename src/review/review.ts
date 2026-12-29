import type { BatchAnswer } from '../background/batch-runner';
import type { BackgroundReply } from '../background/protocol';
import type { PageRequest } from '../background/page-protocol';
import type { BatchRecord } from '../batch/record';
import { BATCHES_KEY, createBatchStore } from '../batch/store';
import { markFocus, restoreFocus } from '../options/focus';
import { chromeLocalArea } from '../settings/chrome-area';
import { el } from '../ui/dom';
import { reasonOf } from '../ui/reason';
import { buildReview, fingerprint } from './review-model';
import type { Review, ReviewContext } from './review-model';
import { barView, editView, letterView, railView, untilText } from './review-view';

const store = createBatchStore(chromeLocalArea);
const read = new Set<string>();
let selected: string | null = null;
let editing: string | null = null;
let shown: { record: BatchRecord; review: Review } | null = null;
let letterShown = '';
let drawings = 0;

function region(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`review.html is missing #${id}`);
  return found;
}

async function ask(request: PageRequest): Promise<unknown> {
  const reply = (await chrome.runtime.sendMessage(request)) as BackgroundReply | undefined;
  if (reply?.status === 'ok') return reply.value;
  throw new Error(reply?.error ?? 'ehlo did not answer. Reload this page.');
}

function run(work: () => Promise<void>): void {
  region('page-error').textContent = '';
  work().catch((error: unknown) => {
    region('page-error').textContent = reasonOf(error);
  });
}

// For a redraw nobody asked for. It must not clear the reason a button was refused.
function quietly(): void {
  render().catch((error: unknown) => console.warn('ehlo: could not draw the batch', error));
}

function change(request: PageRequest): void {
  run(async () => {
    const answer = (await ask(request)) as BatchAnswer;
    await render();
    if (!answer.ok) throw new Error(answer.error);
  });
}

function select(id: string): void {
  selected = id;
  editing = null;
  run(render);
}

function move(by: 1 | -1): void {
  const rows = shown?.review.rows ?? [];
  const next = rows[rows.findIndex((row) => row.selected) + by];
  if (!next) return;
  select(next.id);
}

function drawLetter(record: BatchRecord, review: Review, context: ReviewContext): void {
  const letter = review.selected;
  const target = region('letter');
  if (letter === null) {
    target.replaceChildren();
    return;
  }
  const { message } = letter;
  const { id: batchId, revision } = record;
  const reviewing = record.state === 'review';

  if (editing === message.id && reviewing) {
    // Typed words are never drawn over. A save made on an older revision is refused.
    if (letterShown === `edit ${message.id}`) return;
    letterShown = `edit ${message.id}`;
    const close = (): void => {
      editing = null;
      run(render);
    };
    const form = editView(
      letter,
      context.identities.map((identity) => identity.address),
      {
        onSave: async (fields) => {
          const answer = (await ask({
            type: 'ehlo/batch-edit',
            batchId,
            revision,
            messageId: message.id,
            fields,
          })) as BatchAnswer;
          if (!answer.ok) return answer.error;
          close();
          return null;
        },
        onCancel: close,
      },
    );
    target.replaceChildren(form);
    form.querySelector<HTMLElement>('#edit-body')?.focus();
    return;
  }

  // The frame is only made again for other words, or it would flicker with every change.
  const now = JSON.stringify([
    fingerprint(message),
    message.state,
    message.detail,
    letter.problems,
    letter.identity?.signatureHtml,
    letter.position === review.rows.length - 1,
    reviewing,
    revision,
  ]);
  if (letterShown === now) return;
  letterShown = now;
  target.replaceChildren(
    letterView(
      letter,
      { reviewing },
      {
        onEdit: () => {
          editing = message.id;
          run(render);
        },
        onSkip: (skipped) =>
          change({
            type: 'ehlo/batch-skip',
            batchId,
            revision,
            messageId: message.id,
            skipped,
          }),
        onNext: letter.position < review.rows.length - 1 ? () => move(1) : null,
      },
    ),
  );
}

function titleOf({ rows, bar }: Review, name: string): string {
  if (bar.kind === 'sending') return `${bar.done} of ${bar.total} sent · ehlo`;
  if (bar.kind === 'paused') return 'Paused · ehlo';
  if (bar.kind === 'over') return `${bar.title} ${name} · ehlo`;
  return `${rows.length === 1 ? '1 message' : `${rows.length} messages`} to review · ehlo`;
}

async function render(): Promise<void> {
  const batchId = location.hash.slice(1);
  drawings += 1;
  const mine = drawings;
  // Asked first: the worker lets go of a batch that has waited too long.
  const context = (await ask({ type: 'ehlo/batch-context' })) as ReviewContext;
  const record = await store.getBatch(batchId);
  // A later drawing has begun, and it knows more.
  if (mine !== drawings) return;
  document.body.classList.toggle('is-empty', record === null);
  if (record === null) {
    shown = null;
    region('batch-name').textContent = 'This batch is not here any more.';
    region('batch-from').textContent = 'Ask your agent to send it for review again.';
    return;
  }
  const build = (): Review => buildReview({ record, context, read, selected });
  let review = build();
  const seen = document.visibilityState === 'visible';
  if (record.state === 'review' && review.selected && editing === null && seen) {
    // Being drawn below, where someone can see it, is what makes a message read.
    read.add(fingerprint(review.selected.message));
    selected = review.selected.message.id;
    review = build();
  }
  const stateChanged = shown !== null && shown.record.state !== record.state;
  // Once it is being sent the page follows the message on its way, until one is chosen.
  if (stateChanged && record.state === 'sending') {
    selected = null;
    review = build();
  }
  shown = { record, review };

  const focused = markFocus(document);
  const barFocused = region('bar').contains(document.activeElement);
  document.title = titleOf(review, record.name);
  region('batch-name').textContent = record.name;
  region('batch-from').textContent =
    record.approvedBy === 'terminal'
      ? `Sent from the command line by ${record.agent}, without review`
      : `Drafted by ${record.agent}`;
  region('rail').replaceChildren(...railView(review.rows, select));
  region('notes').replaceChildren(
    ...review.notes.map((text) => el('p', { class: 'letter-note warn', text })),
  );
  drawLetter(record, review, context);
  region('bar').className = `bar is-${review.bar.kind}`;
  region('bar').replaceChildren(
    ...barView(
      review.bar,
      {
        onSend: () => change({ type: 'ehlo/batch-approve', batchId, revision: record.revision }),
        onTurnDown: () => change({ type: 'ehlo/batch-discard', batchId }),
        onStop: () => change({ type: 'ehlo/batch-stop', batchId }),
        onContinue: (skipFailed) => change({ type: 'ehlo/batch-resume', batchId, skipFailed }),
        onLetGo: () => change({ type: 'ehlo/batch-discard', batchId }),
      },
      Date.now(),
    ),
  );
  restoreFocus(document, focused);
  // The button that was pressed is gone. Focus stays in the bar, and lands on Stop first.
  if (barFocused && !region('bar').contains(document.activeElement)) {
    region('bar').querySelector<HTMLElement>('.btn.primary')?.focus();
  }
  region('rail').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  if (stateChanged) {
    region('announcer').textContent = describeBar(review.bar);
  }
}

function describeBar(bar: Review['bar']): string {
  if (bar.kind === 'sending') return `Sending ${bar.total} messages. Stop is available.`;
  if (bar.kind === 'over') return `${bar.title} ${bar.summary}`;
  return '';
}

function tick(): void {
  const bar = shown?.review.bar;
  const until = document.querySelector('.until');
  if (bar?.kind !== 'sending' || until === null) return;
  until.textContent = untilText(bar.next ?? 'the last one', bar.nextAt, Date.now());
}

document.addEventListener('keydown', (event) => {
  const typing = (event.target as HTMLElement).closest('input, textarea, select');
  if (typing || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowDown' || event.key === 'j') move(1);
  else if (event.key === 'ArrowUp' || event.key === 'k') move(-1);
  else return;
  event.preventDefault();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && BATCHES_KEY in changes) quietly();
});
document.addEventListener('visibilitychange', quietly);
window.addEventListener('hashchange', () => location.reload());
setInterval(tick, 250);
run(render);
