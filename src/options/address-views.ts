import { blindCopyAddress } from '../message/blind-copy';
import type { Health } from '../status/health';
import type { GmailAlias, Identity } from '../types';
import { button, chip, dot, el } from '../ui/dom';

export interface CardModel {
  identity: Identity;
  health: Health;
  // What the last test said, when that is worth showing.
  note: string | null;
  testing: boolean;
}

export interface CardActions {
  onTest(): void;
  onEdit(): void;
  onRemove(): void;
}

export interface AccountModel {
  gmailAccount: string;
  // 'none' is an account that has no ehlo address yet.
  copies: 'kept' | 'off' | 'none';
}

export function addressCard(model: CardModel, actions: CardActions): HTMLElement {
  const { identity, health } = model;
  // While a test runs the button stays focusable, so a redraw can put focus back on it.
  const test = button(model.testing ? 'Sending…' : 'Send test', () => {
    if (!model.testing) actions.onTest();
  });
  if (model.testing) test.setAttribute('aria-disabled', 'true');
  const edit = button('Edit', actions.onEdit, 'quiet');
  const remove = button('Remove', actions.onRemove, 'quiet');
  test.setAttribute(
    'aria-label',
    `${model.testing ? 'Sending test' : 'Send test'} for ${identity.address}`,
  );
  edit.setAttribute('aria-label', `Edit ${identity.address}`);
  remove.setAttribute('aria-label', `Remove ${identity.address}`);
  test.dataset.action = 'test';
  edit.dataset.action = 'edit';
  remove.dataset.action = 'remove';

  const card = el('article', { class: 'box card', attrs: { 'data-id': identity.id } }, [
    el('div', { class: 'row' }, [
      dot(identity.color),
      el('b', { text: identity.displayName }),
      el('span', { class: 'muted', text: identity.address }),
      ...(identity.isDefault ? [chip('default', 'plain')] : []),
      el('span', { class: 'grow' }),
      chip(health.detail, health.level),
    ]),
  ]);
  if (model.note !== null) {
    card.append(el('p', { class: 'note small', text: model.note }));
  }
  card.append(
    el('div', { class: 'row actions' }, [test, el('span', { class: 'grow' }), edit, remove]),
  );
  return card;
}

export function foundRow(alias: GmailAlias, onSetUp: () => void): HTMLElement {
  return el('div', { class: 'box found row' }, [
    el('span', { class: 'dot empty' }),
    el('span', {}, [
      el('b', { text: alias.address }),
      el('span', {
        class: 'muted',
        text: ' found in Gmail · Gmail may stop sending it in January 2027',
      }),
    ]),
    el('span', { class: 'grow' }),
    button('Set up', onSetUp, 'primary'),
  ]);
}

export function accountSection(
  model: AccountModel,
  onFilter: () => void,
  children: HTMLElement[],
): HTMLElement {
  const head = el('div', { class: 'row account-head' }, [
    el('h2', { class: 'heading', text: model.gmailAccount }),
  ]);
  const section = el('section', { class: 'account' }, [head]);

  if (model.copies === 'kept') {
    head.append(
      el('span', { class: 'grow' }),
      el('span', {
        class: 'muted small',
        text: `Copies of what you send arrive at ${blindCopyAddress(model.gmailAccount)}`,
      }),
      button('Gmail filter ↓', onFilter),
    );
    section.append(
      el('p', {
        class: 'muted small hint',
        text: 'The filter keeps those copies out of your inbox. Import it in Gmail under Settings → See all settings → Filters and Blocked Addresses → Import filters.',
      }),
    );
  } else if (model.copies === 'off') {
    head.append(
      el('span', { class: 'grow' }),
      el('span', {
        class: 'muted small',
        text: 'The blind copy is off, so Gmail keeps no copy of what you send.',
      }),
    );
  }

  section.append(...children);
  return section;
}
