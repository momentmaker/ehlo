// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { Identity } from '../types';
import type { PanelModel } from './panel-model';
import { panelView } from './panel-view';
import type { PanelActions } from './panel-view';

const MINE: Identity = {
  id: 'i1',
  gmailAccount: 'me@gmail.com',
  address: 'me@one.example',
  displayName: 'Me One',
  replyTo: null,
  isDefault: true,
  connectionId: 'c1',
  color: '#1a73e8',
};
function model(overrides: Partial<PanelModel> = {}): PanelModel {
  return {
    account: 'me@gmail.com',
    needsReload: false,
    firstRun: false,
    groups: [
      {
        gmailAccount: 'me@gmail.com',
        rows: [{ identity: MINE, chip: { label: 'ready', level: 'ok' as const } }],
        awaiting: [{ address: 'old@three.example', name: 'Old' }],
      },
    ],
    showSent: true,
    ...overrides,
  };
}

function actions() {
  return {
    onReload: vi.fn(),
    onSetUp: vi.fn(),
    onShowSent: vi.fn(),
    onOptions: vi.fn(),
    onGuide: vi.fn(),
  };
}

function render(panel: PanelModel, handlers: PanelActions): HTMLElement {
  const root = document.createElement('div');
  root.append(...panelView(panel, handlers));
  return root;
}

function click(root: HTMLElement, label: string): void {
  const found = [...root.querySelectorAll('button')].find((b) => b.textContent === label);
  if (!found) throw new Error(`no "${label}" button`);
  found.click();
}

function labels(root: HTMLElement): (string | null)[] {
  return [...root.querySelectorAll('button')].map((b) => b.textContent);
}

describe('panelView', () => {
  it('lists each address with its health', () => {
    const root = render(model(), actions());
    expect(root.textContent).toContain('me@gmail.com');
    expect(root.textContent).toContain('Me One');
    expect(root.textContent).toContain('me@one.example · default');
    expect(root.querySelector('.chip.ok')?.textContent).toBe('ready');
  });

  it('offers to set up an alias Gmail still sends, with what is known about it', () => {
    const handlers = actions();
    const root = render(model(), handlers);
    expect(root.textContent).toContain('still sent by Gmail · may end Jan 2027');
    click(root, 'Set up');
    expect(handlers.onSetUp).toHaveBeenCalledWith({
      gmailAccount: 'me@gmail.com',
      address: 'old@three.example',
      name: 'Old',
    });
  });

  it('offers a reload only for a tab that needs one', () => {
    const handlers = actions();
    expect(labels(render(model(), handlers))).not.toContain('Reload tab');
    const root = render(model({ needsReload: true }), handlers);
    expect(root.textContent).toContain('This Gmail tab cannot reach ehlo.');
    click(root, 'Reload tab');
    expect(handlers.onReload).toHaveBeenCalledTimes(1);
  });

  it('shows one button before any address exists', () => {
    const handlers = actions();
    const root = render(model({ firstRun: true, groups: [], showSent: false }), handlers);
    expect(labels(root)).toEqual(['Set up your first address', 'Open options', 'Guide']);
    click(root, 'Set up your first address');
    expect(handlers.onSetUp).toHaveBeenCalledWith(null);
  });

  it('says so when the account in front has nothing set up', () => {
    const root = render(
      model({ account: 'new@gmail.com', groups: [], showSent: false }),
      actions(),
    );
    expect(root.textContent).toContain('No address is set up for new@gmail.com yet.');
  });

  it('links to the sent copies only when they can be shown', () => {
    const handlers = actions();
    expect(labels(render(model({ showSent: false }), handlers))).not.toContain('Sent with ehlo');
    click(render(model(), handlers), 'Sent with ehlo');
    expect(handlers.onShowSent).toHaveBeenCalledTimes(1);
  });

  it('always ends with the options and the guide', () => {
    const handlers = actions();
    const root = render(model(), handlers);
    click(root, 'Open options');
    click(root, 'Guide');
    expect(handlers.onOptions).toHaveBeenCalledTimes(1);
    expect(handlers.onGuide).toHaveBeenCalledTimes(1);
  });

  it('shows a warning chip as a warning', () => {
    const groups = [
      {
        gmailAccount: 'me@gmail.com',
        rows: [{ identity: MINE, chip: { label: 'no DMARC', level: 'warn' as const } }],
        awaiting: [],
      },
    ];
    const root = render(model({ groups }), actions());
    expect(root.querySelector('.chip.warn')?.textContent).toBe('no DMARC');
  });
});
