// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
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
  (rows()[index]?.querySelector('button') as HTMLButtonElement).click();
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
    banner.show('sent', 'Sent as me@example.com.', 'info');
    banner.show('unsent', 'Not sent.');
    expect(rows().map((row) => row.classList.contains('ehlo-banner-info'))).toEqual([true, false]);
  });

  it('shows markup in a message as text', () => {
    createPageBanner(document).show('unsent', 'ehlo did not send "<img src=x>"');
    expect(document.querySelector('img')).toBeNull();
  });
});
