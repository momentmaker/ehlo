import type { CheckLine, DomainCheck } from '../domain/domain-check';
import { blindCopyAddress } from '../message/blind-copy';
import type { DomainHealth, Health } from '../status/health';
import type { GmailAlias, Identity } from '../types';
import { button, chip, dot, el } from '../ui/dom';
import type { ChipLevel } from '../ui/dom';

export interface DomainView {
  health: DomainHealth;
  check: DomainCheck | undefined;
  // When the check ran, in words: "just now", "2 days ago".
  when: string;
  // Asked for on this visit. A result with a gap is shown either way.
  open: boolean;
  checking: boolean;
  // Why the last attempt could not run, when it could not.
  note: string | null;
}

export interface CardModel {
  identity: Identity;
  health: Health;
  // What the last test said, when that is worth showing.
  note: string | null;
  testing: boolean;
  domain: DomainView;
  // The button a new address should press next. It is drawn as the main one.
  nextStep: 'test' | 'domain' | null;
}

export interface CardActions {
  onTest(): void;
  onSignature(): void;
  onCheckDomain(): void;
  onEdit(): void;
  onRemove(): void;
}

export interface AccountModel {
  gmailAccount: string;
  // 'none' is an account that has no ehlo address yet.
  copies: 'kept' | 'off' | 'none';
}

// While its work runs the button stays focusable, so a redraw can put focus back on it.
function workButton(
  labels: { idle: string; busy: string },
  state: { working: boolean; main: boolean },
  onPress: () => void,
): HTMLButtonElement {
  const created = button(
    state.working ? labels.busy : labels.idle,
    () => {
      if (!state.working) onPress();
    },
    state.main ? 'primary' : 'plain',
  );
  if (state.working) created.setAttribute('aria-disabled', 'true');
  return created;
}

function lineLevel(line: CheckLine): ChipLevel {
  if (line.state === 'found') return 'ok';
  if (line.state === 'unclear') return 'plain';
  return line.key === 'dkim' ? 'bad' : 'warn';
}

function domainPanel(view: DomainView, address: string): HTMLElement {
  const panel = el('div', {
    class: 'sub',
    attrs: { role: 'group', 'aria-label': `Domain check for ${address}` },
  });
  if (view.note !== null) panel.append(el('p', { class: 'note small', text: view.note }));
  if (view.check) {
    panel.append(
      el('div', {
        class: 'label',
        text: `Domain check · ${view.check.domain} · checked ${view.when}`,
      }),
      el(
        'ul',
        { class: 'checks' },
        view.check.lines.map((line) =>
          el('li', {}, [
            chip(line.state, lineLevel(line)),
            el('b', { text: line.label }),
            el('span', { class: 'muted', text: line.name }),
            ...(line.advice === null
              ? []
              : [el('span', { class: 'advice small', text: line.advice })]),
          ]),
        ),
      ),
    );
  }
  return panel;
}

export function addressCard(model: CardModel, actions: CardActions): HTMLElement {
  const { identity, health, domain } = model;
  const test = workButton(
    { idle: 'Send test', busy: 'Sending…' },
    { working: model.testing, main: model.nextStep === 'test' },
    actions.onTest,
  );
  const check = workButton(
    { idle: 'Check domain', busy: 'Checking…' },
    { working: domain.checking, main: model.nextStep === 'domain' },
    actions.onCheckDomain,
  );
  const signatureLabel = identity.signatureHtml ? 'Signature' : 'Add signature';
  const signature = button(signatureLabel, actions.onSignature);
  signature.setAttribute('aria-label', `${signatureLabel} for ${identity.address}`);
  signature.dataset.action = 'signature';
  const edit = button('Edit', actions.onEdit, 'quiet');
  const remove = button('Remove', actions.onRemove, 'quiet');
  test.setAttribute(
    'aria-label',
    `${model.testing ? 'Sending test' : 'Send test'} for ${identity.address}`,
  );
  check.setAttribute(
    'aria-label',
    `${domain.checking ? 'Checking domain' : 'Check domain'} for ${identity.address}`,
  );
  edit.setAttribute('aria-label', `Edit ${identity.address}`);
  remove.setAttribute('aria-label', `Remove ${identity.address}`);
  test.dataset.action = 'test';
  check.dataset.action = 'domain';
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
      ...(domain.health.level === 'none' ? [] : [chip(domain.health.label, domain.health.level)]),
    ]),
  ]);
  if (model.note !== null) {
    card.append(el('p', { class: 'note small', text: model.note }));
  }
  card.append(
    el('div', { class: 'row actions' }, [
      test,
      signature,
      check,
      el('span', { class: 'grow' }),
      edit,
      remove,
    ]),
  );
  const hasGap = domain.health.level !== 'ok';
  if ((domain.open || hasGap) && (domain.note !== null || domain.check)) {
    card.append(domainPanel(domain, identity.address));
  }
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
