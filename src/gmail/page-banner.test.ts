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
  return rows().map((row) => row.querySelector('.ehlo-banner-text')?.textContent);
}

function actionLabels(index: number): (string | null)[] {
  return [...(rows()[index]?.querySelectorAll('.ehlo-banner-actions button') ?? [])].map(
    (button) => button.textContent,
  );
}

function dismiss(index: number): void {
  (rows()[index]?.querySelector('.ehlo-close') as HTMLButtonElement).click();
}

describe('page banner', () => {
  it('shows a message on the page, tagged as ehlo', () => {
    createPageBanner(document).show('inactive', 'ehlo is not active.');
    expect(texts()).toEqual(['ehlo is not active.']);
    expect(rows()[0]?.querySelector('.ehlo-tag')?.textContent).toBe('ehlo');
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

  it('stays away after the user closes it, while the same condition lasts', () => {
    const banner = createPageBanner(document);
    banner.show('inactive', 'Message');
    dismiss(0);
    expect(rows()).toHaveLength(0);
    banner.show('inactive', 'Message');
    expect(rows()).toHaveLength(0);
  });

  it('warns again when a closed condition clears and then comes back', () => {
    const banner = createPageBanner(document);
    banner.show('inactive', 'Message');
    dismiss(0);
    banner.hide('inactive');
    banner.show('inactive', 'Message');
    expect(texts()).toEqual(['Message']);
  });

  it('labels the close button for screen readers', () => {
    createPageBanner(document).show('inactive', 'Message');
    expect(rows()[0]?.querySelector('.ehlo-close')?.getAttribute('aria-label')).toBe('Dismiss');
  });

  it('marks each kind, and a problem unless told otherwise', () => {
    const banner = createPageBanner(document);
    banner.show('a', 'Problem');
    banner.show('b', 'Heads-up', { kind: 'heads-up' });
    banner.show('c', 'Done', { kind: 'done' });
    expect(rows().map((row) => row.dataset.kind)).toEqual(['problem', 'heads-up', 'done']);
  });

  it('announces a problem at once and the other kinds politely', () => {
    const banner = createPageBanner(document);
    banner.show('a', 'Problem');
    banner.show('b', 'Heads-up', { kind: 'heads-up' });
    banner.show('c', 'Done', { kind: 'done' });
    expect(rows().map((row) => row.getAttribute('role'))).toEqual(['alert', 'status', 'status']);
  });

  it('shows markup in a message as text', () => {
    createPageBanner(document).show('notice', 'Sent <img src=x onerror=alert(1)>');
    expect(document.querySelector('.ehlo-banner img')).toBeNull();
    expect(texts()[0]).toContain('<img src=x onerror=alert(1)>');
  });

  it('sets every occurrence of an emphasized part in bold', () => {
    createPageBanner(document).show('notice', 'a@x.com and b@x.com, then a@x.com again', {
      emphasis: ['a@x.com', 'b@x.com'],
    });
    const bold = [...document.querySelectorAll('.ehlo-banner-text b')].map((b) => b.textContent);
    expect(bold).toEqual(['a@x.com', 'b@x.com', 'a@x.com']);
    expect(texts()).toEqual(['a@x.com and b@x.com, then a@x.com again']);
  });

  it('shows an emphasized part that looks like markup as bold text', () => {
    createPageBanner(document).show('notice', 'From <i>x</i> now', { emphasis: ['<i>x</i>', ''] });
    expect(document.querySelector('.ehlo-banner-text i')).toBeNull();
    expect(document.querySelector('.ehlo-banner-text b')?.textContent).toBe('<i>x</i>');
  });

  it('colors the dot for a notice about one address, and clears it again', () => {
    const banner = createPageBanner(document);
    banner.show('notice', 'Sent', { kind: 'done', color: 'rgb(26, 115, 232)' });
    const dot = rows()[0]?.querySelector('.ehlo-status-dot') as HTMLElement;
    expect(dot.style.backgroundColor).toBe('rgb(26, 115, 232)');
    banner.show('notice', 'Sent', { kind: 'done' });
    expect(dot.style.backgroundColor).toBe('');
  });

  it('carries actions in order, the first as the main one', () => {
    const setUp = vi.fn();
    const never = vi.fn();
    createPageBanner(document).show('nudge', 'Message', {
      kind: 'heads-up',
      actions: [
        { label: 'Set up', run: setUp },
        { label: "Don't show again", run: never },
      ],
    });
    expect(actionLabels(0)).toEqual(['Set up', "Don't show again"]);
    const buttons = rows()[0]?.querySelectorAll<HTMLButtonElement>('.ehlo-banner-actions button');
    expect(buttons?.[0]?.classList.contains('ehlo-button-primary')).toBe(true);
    expect(buttons?.[1]?.classList.contains('ehlo-button-quiet')).toBe(true);
    buttons?.[1]?.click();
    expect(never).toHaveBeenCalledTimes(1);
    expect(setUp).not.toHaveBeenCalled();
  });

  it('drops the actions when the same row is shown again without any', () => {
    const banner = createPageBanner(document);
    banner.show('nudge', 'Message', { actions: [{ label: 'Set up', run: () => undefined }] });
    banner.show('nudge', 'Message');
    expect(actionLabels(0)).toEqual([]);
    expect((rows()[0]?.querySelector('.ehlo-banner-actions') as HTMLElement).hidden).toBe(true);
  });

  it('tells its owner when the user closes it', () => {
    const onDismiss = vi.fn();
    createPageBanner(document).show('nudge', 'Message', { onDismiss });
    dismiss(0);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
