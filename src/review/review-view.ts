import type { EditedFields } from '../background/batch-runner';
import { formatContacts } from '../batch/draft-file';
import { button, chip, dot, el } from '../ui/dom';
import { letterFrame } from './letter-frame';
import type { Bar, Letter, Row, RowLook } from './review-model';
import { nameOf } from './review-model';

export interface LetterActions {
  onEdit(): void;
  onSkip(skipped: boolean): void;
  // Null when there is no message after this one.
  onNext: (() => void) | null;
}

export interface BarActions {
  onSend(): void;
  onTurnDown(): void;
  onStop(): void;
  onContinue(skipFailed: boolean): void;
  onLetGo(): void;
}

const LOOKS: Record<RowLook, string> = {
  unread: 'not read',
  read: 'read',
  wrong: 'needs a change',
  skipped: 'skipped',
  next: 'next',
  waiting: 'waiting',
  sending: 'on its way',
  sent: 'sent',
  failed: 'not sent',
  unknown: 'may have been sent',
};

export function railView(rows: Row[], onSelect: (id: string) => void): HTMLElement[] {
  return rows.map((row) => {
    const open = el(
      'button',
      {
        class: 'stop',
        attrs: {
          type: 'button',
          'data-action': 'open',
          ...(row.selected ? { 'aria-current': 'true' } : {}),
        },
      },
      [
        el('span', { class: 'stop-dot', attrs: { 'aria-hidden': 'true' } }),
        el('span', { class: 'stop-text' }, [
          el('b', { text: row.who }),
          el('span', { class: 'muted small', text: row.subject }),
        ]),
        el('span', { class: 'stop-look small', text: LOOKS[row.look] }),
      ],
    );
    open.addEventListener('click', () => onSelect(row.id));
    return el('li', { class: `is-${row.look}`, attrs: { 'data-id': row.id } }, [open]);
  });
}

function line(label: string, children: (Node | string)[]): HTMLElement {
  return el('div', { class: 'letter-line' }, [
    el('dt', { class: 'muted', text: label }),
    el('dd', {}, children),
  ]);
}

function outcome(letter: Letter): HTMLElement[] {
  const { state, detail } = letter.message;
  if (state === 'failed') {
    return [el('p', { class: 'letter-note bad', text: detail ?? 'It was not sent.' })];
  }
  if (state === 'unknown') {
    return [
      el('p', {
        class: 'letter-note warn',
        text: 'This may have been sent: Resend gave no answer. Look in “Sent with ehlo” in Gmail before you write it again.',
      }),
    ];
  }
  return [];
}

export function letterView(
  letter: Letter,
  options: { reviewing: boolean },
  actions: LetterActions,
): HTMLElement {
  const { message, identity, problems } = letter;
  const skipped = message.state === 'skipped';
  const who = nameOf(message.to);

  const head = el('dl', { class: 'letter-head' }, [
    line('From', [
      ...(identity ? [dot(identity.color)] : []),
      identity ? `${identity.displayName} <${identity.address}>` : message.from,
    ]),
    line('To', [formatContacts(message.to)]),
    line('Subject', [el('b', { text: message.subject })]),
  ]);

  const parts: HTMLElement[] = [
    head,
    ...problems.map((text) => el('p', { class: 'letter-note bad', text })),
    ...outcome(letter),
  ];
  if (message.body === '') {
    parts.push(
      el('p', {
        class: 'letter-note',
        text: 'ehlo does not keep the words of a batch that is over. A copy of each message sent is in Gmail.',
      }),
    );
  } else {
    const { frame, links } = letterFrame({
      body: message.body,
      signatureHtml: identity?.signatureHtml,
      title: `Message to ${who}`,
    });
    parts.push(frame);
    if (links.length > 0) {
      parts.push(
        el('div', { class: 'letter-links small' }, [
          el('span', { class: 'muted', text: 'Where the links go' }),
          el(
            'ul',
            {},
            links.map(({ text, href }) =>
              el('li', {}, [
                ...(text === href ? [] : [`${text}: `]),
                el('span', { class: 'address', text: href }),
              ]),
            ),
          ),
        ]),
      );
    }
  }

  const controls: HTMLElement[] = [];
  if (options.reviewing) {
    const edit = button('Edit', actions.onEdit);
    edit.setAttribute('aria-label', `Edit the message to ${who}`);
    const skip = button(skipped ? 'Do not skip' : 'Skip', () => actions.onSkip(!skipped), 'quiet');
    skip.setAttribute(
      'aria-label',
      skipped ? `Send the message to ${who} after all` : `Skip the message to ${who}`,
    );
    controls.push(edit, skip);
  }
  controls.push(el('span', { class: 'grow' }));
  if (message.edited) controls.push(chip('edited by you', 'plain'));
  if (actions.onNext) controls.push(button('Next message', actions.onNext));
  controls.forEach((control) => {
    if (control instanceof HTMLButtonElement) {
      control.setAttribute('data-action', control.textContent ?? '');
    }
  });

  // The letter is white in both themes, so the controls stand below it, on the page.
  return el('div', { class: 'desk', attrs: { 'data-id': message.id } }, [
    el('article', { class: skipped ? 'letter is-skipped' : 'letter' }, parts),
    el('div', { class: 'row letter-controls' }, controls),
  ]);
}

export function editView(
  letter: Letter,
  addresses: string[],
  actions: {
    // Resolves to a problem to show, or null when saved.
    onSave(fields: EditedFields): Promise<string | null>;
    onCancel(): void;
  },
): HTMLElement {
  const { message } = letter;
  const choices = addresses.includes(message.from) ? addresses : [message.from, ...addresses];
  const from = el(
    'select',
    { attrs: { id: 'edit-from' } },
    choices.map((address) => el('option', { text: address, attrs: { value: address } })),
  );
  from.value = message.from;
  const to = el('input', { attrs: { id: 'edit-to', type: 'text', spellcheck: 'false' } });
  to.value = formatContacts(message.to);
  const subject = el('input', { attrs: { id: 'edit-subject', type: 'text' } });
  subject.value = message.subject;
  const body = el('textarea', { attrs: { id: 'edit-body', rows: '14' } });
  body.value = message.body;

  const error = el('p', { class: 'error', attrs: { role: 'alert' } });
  const field = (label: string, control: HTMLElement): HTMLElement =>
    el('div', { class: 'field' }, [
      el('label', { class: 'label', text: label, attrs: { for: control.id } }),
      control,
    ]);
  const save = el('button', { class: 'btn primary', text: 'Save', attrs: { type: 'submit' } });
  const form = el('form', { class: 'desk box letter-edit' }, [
    field('From', from),
    field('To', to),
    field('Subject', subject),
    field('Message, in simple Markdown. Your signature is added below it.', body),
    error,
    el('div', { class: 'row letter-controls' }, [
      save,
      button('Cancel', actions.onCancel, 'quiet'),
    ]),
  ]);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    save.disabled = true;
    actions
      .onSave({ from: from.value, to: to.value, subject: subject.value, body: body.value })
      .then(
        (problem) => (error.textContent = problem ?? ''),
        (failure: unknown) => (error.textContent = `ehlo could not save this. ${String(failure)}`),
      )
      .finally(() => (save.disabled = false));
  });
  return form;
}

export const RULES =
  "Resend's rules allow mail only to people who agreed to hear from you, and it can close an account that breaks them. Whether these messages fit is yours to judge.";

export function untilText(next: string, nextAt: number | null, now: number): string {
  if (nextAt === null) return `Sending to ${next}`;
  const seconds = Math.max(0, Math.ceil((nextAt - now) / 1000));
  if (seconds < 100) return `Next: ${next} in ${seconds} s`;
  return `Next: ${next} in ${Math.ceil(seconds / 60)} minutes`;
}

function act(label: string, run: () => void, variant?: 'primary' | 'quiet'): HTMLButtonElement {
  const created = button(label, run, variant ?? 'plain');
  created.setAttribute('data-action', label);
  return created;
}

export function barView(bar: Bar, actions: BarActions, now: number): HTMLElement[] {
  switch (bar.kind) {
    case 'review': {
      const send = act(bar.sendLabel, actions.onSend, 'primary');
      send.disabled = !bar.canSend;
      send.setAttribute('aria-describedby', 'bar-hint');
      return [
        el('p', { class: 'muted small rules', text: RULES }),
        el('div', { class: 'row' }, [
          el('span', { class: 'grow', text: bar.hint, attrs: { id: 'bar-hint' } }),
          act('Do not send any', actions.onTurnDown, 'quiet'),
          send,
        ]),
      ];
    }
    case 'sending':
      return [
        el('div', { class: 'row' }, [
          el('span', { class: 'traveler', attrs: { 'aria-hidden': 'true' } }),
          el('b', { class: 'until', text: untilText(bar.next ?? 'the last one', bar.nextAt, now) }),
          el('span', { class: 'muted grow', text: `${bar.done} of ${bar.total} sent` }),
          act('Stop', actions.onStop, 'primary'),
        ]),
      ];
    case 'paused':
      return [
        el('p', { class: 'paused-note', text: bar.note, attrs: { role: 'alert' } }),
        el('div', { class: 'row' }, [
          el('span', { class: 'muted grow', text: `Paused. ${bar.left} not sent yet.` }),
          act('Do not send the rest', actions.onLetGo, 'quiet'),
          ...(bar.failed
            ? [
                act('Skip it and continue', () => actions.onContinue(true)),
                act('Try again', () => actions.onContinue(false), 'primary'),
              ]
            : [act('Continue', () => actions.onContinue(false), 'primary')]),
        ]),
      ];
    case 'over':
      return [
        el('div', { class: 'row' }, [
          el('b', { text: bar.title }),
          el('span', {
            class: 'grow',
            text: bar.copies
              ? `${bar.summary} Copies are in Gmail, under “Sent with ehlo”.`
              : bar.summary,
          }),
        ]),
      ];
  }
}
