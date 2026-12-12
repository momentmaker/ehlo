// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createPageBanner } from './page-banner';

afterEach(() => {
  document.body.replaceChildren();
});

function shown(): HTMLElement | null {
  return document.querySelector('.ehlo-banner');
}

describe('page banner', () => {
  it('shows a message on the page', () => {
    createPageBanner(document).show('ehlo is not active.');
    expect(shown()?.querySelector('span')?.textContent).toBe('ehlo is not active.');
    expect(shown()?.getAttribute('role')).toBe('alert');
  });

  it('shows one banner however often it is asked', () => {
    const banner = createPageBanner(document);
    banner.show('First');
    banner.show('Second');
    expect(document.querySelectorAll('.ehlo-banner')).toHaveLength(1);
    expect(shown()?.querySelector('span')?.textContent).toBe('Second');
  });

  it('hides', () => {
    const banner = createPageBanner(document);
    banner.show('Message');
    banner.hide();
    expect(shown()).toBeNull();
  });

  it('stays away after the user dismisses it, for that message only', () => {
    const banner = createPageBanner(document);
    banner.show('Message');
    (shown()?.querySelector('button') as HTMLButtonElement).click();
    expect(shown()).toBeNull();
    banner.show('Message');
    expect(shown()).toBeNull();
    banner.show('Another message');
    expect(shown()).not.toBeNull();
  });
});
