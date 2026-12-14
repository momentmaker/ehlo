import type { SetupRequest } from '../settings/setup-link';
import { button, chip, dot, el } from '../ui/dom';
import type { PanelGroup, PanelModel } from './panel-model';

export interface PanelActions {
  onReload(): void;
  // Null opens the options without an address filled in.
  onSetUp(request: SetupRequest | null): void;
  onShowSent(): void;
  onOptions(): void;
  onGuide(): void;
}

function groupView(group: PanelGroup, actions: PanelActions): HTMLElement[] {
  return [
    el('div', { class: 'heading panel-heading', text: group.gmailAccount }),
    ...group.rows.map(({ identity, health }) =>
      el('div', { class: 'row panel-row' }, [
        dot(identity.color),
        el('div', { class: 'grow who' }, [
          el('b', { text: identity.displayName }),
          el('span', {
            class: 'muted small',
            text: identity.isDefault ? `${identity.address} · default` : identity.address,
          }),
        ]),
        chip(health.label, health.level),
      ]),
    ),
    ...group.awaiting.map((alias) =>
      el('div', { class: 'row panel-row' }, [
        el('span', { class: 'dot empty' }),
        el('div', { class: 'grow who' }, [
          el('b', { text: alias.address }),
          el('span', { class: 'muted small', text: 'still sent by Gmail · may end Jan 2027' }),
        ]),
        button('Set up', () =>
          actions.onSetUp({
            gmailAccount: group.gmailAccount,
            address: alias.address,
            name: alias.name,
          }),
        ),
      ]),
    ),
  ];
}

export function panelView(model: PanelModel, actions: PanelActions): HTMLElement[] {
  const parts: HTMLElement[] = [];

  if (model.needsReload) {
    parts.push(
      el('div', { class: 'row strip', attrs: { role: 'alert' } }, [
        el('span', { class: 'grow', text: 'This Gmail tab was open before ehlo updated.' }),
        button('Reload tab', actions.onReload, 'primary'),
      ]),
    );
  }

  if (model.firstRun) {
    parts.push(
      el('div', { class: 'first' }, [
        button('Set up your first address', () => actions.onSetUp(null), 'primary'),
      ]),
    );
  } else if (model.groups.length === 0) {
    parts.push(
      el('p', {
        class: 'muted empty-note',
        text:
          model.account === null
            ? 'No address is set up yet.'
            : `No address is set up for ${model.account} yet.`,
      }),
    );
  } else {
    for (const group of model.groups) parts.push(...groupView(group, actions));
  }

  if (model.showSent) {
    parts.push(
      el('div', { class: 'sent-link' }, [button('Sent with ehlo', actions.onShowSent, 'quiet')]),
    );
  }

  parts.push(
    el('div', { class: 'row foot' }, [
      button('Open options', actions.onOptions, model.firstRun ? 'plain' : 'primary'),
      button('Guide', actions.onGuide),
    ]),
  );
  return parts;
}
