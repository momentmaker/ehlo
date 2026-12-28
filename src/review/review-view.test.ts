// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { BatchMessage } from '../batch/record';
import { WORK } from '../testing/fixtures';
import type { Letter, Row } from './review-model';
import { barView, editView, letterView, railView, untilText } from './review-view';

const MESSAGE: BatchMessage = {
  id: 'm0',
  from: WORK.address,
  to: [{ name: 'Grace', address: 'grace@example.org' }],
  subject: 'Hello <b>there</b>',
  body: 'Hi [your bank](https://evil.example/login) <script>alert(1)</script>',
  state: 'waiting',
  detail: null,
  at: null,
  edited: false,
  given: null,
  since: 1,
  attempt: 1,
  unsureSince: null,
};

function letter(change: Partial<BatchMessage> = {}, problems: string[] = []): Letter {
  const message = { ...MESSAGE, ...change };
  return { message, identity: { ...WORK, signatureHtml: '<i>Me</i>' }, problems, position: 0 };
}

const NOTHING = { onEdit: vi.fn(), onSkip: vi.fn(), onNext: null };

function press(root: ParentNode, label: string): void {
  const found = [...root.querySelectorAll('button')].find((one) => one.textContent === label);
  if (!found) throw new Error(`no button "${label}"`);
  found.click();
}

describe('a letter', () => {
  it('is shown in a frame where nothing can run', () => {
    const frame = letterView(letter(), { reviewing: true }, NOTHING).querySelector('iframe');
    expect(frame?.getAttribute('sandbox')).not.toContain('allow-scripts');
    const shown = new DOMParser().parseFromString(frame?.getAttribute('srcdoc') ?? '', 'text/html');
    expect(shown.querySelector('script')).toBeNull();
    expect(shown.body.textContent).toContain('<script>alert(1)</script>');
    expect(shown.querySelector('meta[http-equiv]')?.getAttribute('content')).toContain(
      "default-src 'none'",
    );
    expect(shown.querySelector('i')?.textContent).toBe('Me');
  });

  it('writes out where a link goes, whatever its text says', () => {
    const view = letterView(letter(), { reviewing: true }, NOTHING);
    expect(view.querySelector('.letter-links li')?.textContent).toBe(
      'your bank: https://evil.example/login',
    );
  });

  it('shows the fields as text', () => {
    const view = letterView(letter(), { reviewing: true }, NOTHING);
    expect(view.querySelector('.letter-head')?.textContent).toContain('Hello <b>there</b>');
    expect(view.querySelector('.letter-head')?.textContent).toContain('Grace <grace@example.org>');
  });

  it('can be edited and skipped only while it is being reviewed', () => {
    const onSkip = vi.fn();
    const view = letterView(letter(), { reviewing: true }, { ...NOTHING, onSkip });
    press(view, 'Skip');
    expect(onSkip).toHaveBeenCalledWith(true);
    expect(letterView(letter(), { reviewing: false }, NOTHING).querySelector('button')).toBeNull();
  });

  it('warns against writing again when it may have been sent', () => {
    const view = letterView(letter({ state: 'unknown' }), { reviewing: false }, NOTHING);
    expect(view.textContent).toContain('may have been sent');
  });
});

describe('editing', () => {
  it('hands over what was typed, and shows why it was refused', async () => {
    const onSave = vi.fn(async () => 'ehlo cannot read the addresses in To.');
    const form = editView(letter(), [WORK.address], { onSave, onCancel: vi.fn() });
    form.querySelector<HTMLInputElement>('#edit-to')!.value = 'grace';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => {
      expect(form.querySelector('[role=alert]')?.textContent).toContain('cannot read');
    });
    expect(onSave).toHaveBeenCalledWith({
      from: WORK.address,
      to: 'grace',
      subject: MESSAGE.subject,
      body: MESSAGE.body,
    });
  });
});

describe('the list', () => {
  it('says in words what each dot means', () => {
    const rows: Row[] = [
      { id: 'a', who: 'Ada', subject: 'S', look: 'sent', selected: false },
      { id: 'b', who: 'Bob', subject: 'S', look: 'unread', selected: true },
    ];
    const items = railView(rows, vi.fn());
    expect(items.map((item) => item.querySelector('.stop-look')?.textContent)).toEqual([
      'sent',
      'not read',
    ]);
    expect(items[1]?.querySelector('button')?.getAttribute('aria-current')).toBe('true');
  });
});

describe('the bar', () => {
  const actions = () => ({
    onSend: vi.fn(),
    onTurnDown: vi.fn(),
    onStop: vi.fn(),
    onContinue: vi.fn(),
    onLetGo: vi.fn(),
  });
  function bar(...args: Parameters<typeof barView>): HTMLElement {
    const holder = document.createElement('div');
    holder.append(...barView(...args));
    return holder;
  }

  it('tells the rule and leaves the choice to the person', () => {
    const done = actions();
    const shown = bar(
      { kind: 'review', canSend: true, sendLabel: 'Send 2 messages', hint: '' },
      done,
      0,
    );
    expect(shown.textContent).toContain('agreed to hear from you');
    press(shown, 'Send 2 messages');
    expect(done.onSend).toHaveBeenCalledOnce();
  });

  it('does not send while the button is off', () => {
    const done = actions();
    const shown = bar(
      { kind: 'review', canSend: false, sendLabel: 'Send 2 messages', hint: '1 of 2 read' },
      done,
      0,
    );
    press(shown, 'Send 2 messages');
    expect(done.onSend).not.toHaveBeenCalled();
  });

  it('offers to try a failed message again or skip it', () => {
    const done = actions();
    const shown = bar({ kind: 'paused', note: 'No.', failed: true, left: 1 }, done, 0);
    press(shown, 'Skip it and continue');
    press(shown, 'Try again');
    expect(done.onContinue.mock.calls).toEqual([[true], [false]]);
  });

  it.each([
    [12_000, 'Next: Ada in 12 s'],
    [0, 'Next: Ada in 0 s'],
    [600_000, 'Next: Ada in 10 minutes'],
    [null, 'Sending to Ada'],
  ])('counts down (%s)', (nextAt, text) => {
    expect(untilText('Ada', nextAt, 0)).toBe(text);
  });
});
