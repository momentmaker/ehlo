// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPageBanner } from './page-banner';

afterEach(() => {
  document.body.replaceChildren();
});

function rows(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('.ehlo-banner')];
}

function texts(): (string | null | undefined)[] {
  return rows().map((row) => row.querySelector('span')?.textContent);
}

function dismiss(index: number): void {
  const buttons = rows()[index]?.querySelectorAll('button');
  (buttons?.[buttons.length - 1] as HTMLButtonElement).click();
}

describe('page banner', () => {
  it('shows a message on the page', () => {
    createPageBanner(document).show('inactive', 'ehlo is not active.');
    expect(texts()).toEqual(['ehlo is not active.']);
    expect(rows()[0]?.getAttribute('role')).toBe('alert');
  });

  it('updates a message in place when the same thing is reported again', () => {
    const banner = createPageBanner(document);
    banner.show('inactive', 'First');
    banner.show('inactive', 'Second');
    expect(texts()).toEqual(['Second']);
  });

  it('shows different messages side by side, so one cannot hide another', () => {
    const banner = createPageBanner(document);
    banner.show('reloaded', 'Reload this tab.');
    banner.show('inactive', 'ehlo is not active.');
    expect(texts()).toEqual(['Reload this tab.', 'ehlo is not active.']);
    banner.hide('inactive');
    expect(texts()).toEqual(['Reload this tab.']);
  });

  it('stays away after the user dismisses it, while the same condition lasts', () => {
    const banner = createPageBanner(document);
    banner.show('inactive', 'Message');
    dismiss(0);
    expect(rows()).toHaveLength(0);
    banner.show('inactive', 'Message');
    expect(rows()).toHaveLength(0);
  });

  it('warns again when a dismissed condition clears and then comes back', () => {
    const banner = createPageBanner(document);
    banner.show('inactive', 'Message');
    dismiss(0);
    banner.hide('inactive');
    banner.show('inactive', 'Message');
    expect(texts()).toEqual(['Message']);
  });

  it('marks a confirmation differently from a problem', () => {
    const banner = createPageBanner(document);
    banner.show('sent', 'Sent as me@example.com.', { kind: 'info' });
    banner.show('unsent', 'Not sent.');
    expect(rows().map((row) => row.classList.contains('ehlo-banner-info'))).toEqual([true, false]);
  });

  it('shows markup in a message as text', () => {
    createPageBanner(document).show('unsent', 'ehlo did not send "<img src=x>"');
    expect(document.querySelector('img')).toBeNull();
  });

  it('can carry an action', () => {
    const run = vi.fn();
    createPageBanner(document).show('nudge', 'Set it up?', {
      actions: [{ label: 'Set up', run }],
    });
    const buttons = [...(rows()[0]?.querySelectorAll('button') ?? [])];
    expect(buttons.map((button) => button.textContent)).toEqual(['Set up', 'Dismiss']);
    buttons[0]?.click();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('drops the action when the same row is shown again without one', () => {
    const banner = createPageBanner(document);
    banner.show('nudge', 'Set it up?', { actions: [{ label: 'Set up', run: () => undefined }] });
    banner.show('nudge', 'Never mind');
    expect(rows()[0]?.querySelectorAll('button')).toHaveLength(1);
  });

  it('tells its owner when the user dismisses it', () => {
    const onDismiss = vi.fn();
    createPageBanner(document).show('nudge', 'Set it up?', { onDismiss });
    dismiss(0);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('can carry two actions, in order, before Dismiss', () => {
    const never = vi.fn();
    createPageBanner(document).show('nudge', 'Set it up?', {
      actions: [
        { label: 'Set up', run: () => undefined },
        { label: "Don't show again", run: never },
      ],
    });
    const buttons = [...(rows()[0]?.querySelectorAll('button') ?? [])];
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Set up',
      "Don't show again",
      'Dismiss',
    ]);
    buttons[1]?.click();
    expect(never).toHaveBeenCalledTimes(1);
  });

  it('announces a confirmation politely and a problem at once', () => {
    const banner = createPageBanner(document);
    banner.show('sent', 'Sent.', { kind: 'info' });
    banner.show('unsent', 'Not sent.');
    expect(rows().map((row) => row.getAttribute('role'))).toEqual(['status', 'alert']);
  });
});
