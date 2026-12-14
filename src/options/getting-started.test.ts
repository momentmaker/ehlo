// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { gettingStarted, newDomainHint } from './getting-started';

function links(root: HTMLElement): Record<string, string | null> {
  return Object.fromEntries(
    [...root.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href')]),
  );
}

describe('gettingStarted', () => {
  it('walks through four steps, in order', () => {
    const steps = [...gettingStarted().querySelectorAll('li')].map(
      (step) => step.querySelector('b')?.textContent,
    );
    expect(steps).toEqual([
      'Add your domain in Resend.',
      'Create a key that can only send.',
      'Add your address.',
      'Send a test and check the domain.',
    ]);
  });

  it('links to the right pages of Resend and of the guide', () => {
    expect(links(gettingStarted())).toEqual({
      'Add your domain in Resend.': 'https://resend.com/domains',
      'using Cloudflare': 'https://github.com/momentmaker/ehlo/blob/main/docs/dns-cloudflare.md',
      'any other provider':
        'https://github.com/momentmaker/ehlo/blob/main/docs/setup.md#1-verify-your-domain-in-resend',
      'Create a key that can only send.': 'https://resend.com/api-keys',
    });
  });

  it('says which two choices to make for the key', () => {
    const second = gettingStarted().querySelectorAll('li')[1];
    expect(second?.textContent).toContain('Sending access');
    expect(second?.textContent).toContain('that domain');
  });

  it('opens every link in a new tab without handing over the page', () => {
    for (const link of gettingStarted().querySelectorAll('a')) {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener');
    }
  });
});

describe('links that leave the page', () => {
  it('say so to people who hear the page, after the words everyone sees', () => {
    const names = [
      ...gettingStarted().querySelectorAll('a'),
      ...newDomainHint().querySelectorAll('a'),
    ].map((link) => [link.textContent, link.getAttribute('aria-label')]);
    expect(names).toHaveLength(6);
    for (const [text, name] of names) expect(name).toBe(`${text} (opens in a new tab)`);
  });
});

describe('newDomainHint', () => {
  it('points at the same two Resend pages', () => {
    const hint = newDomainHint();
    expect(hint.textContent).toBe('New domain? Add it in Resend first, then create a key for it.');
    expect(links(hint)).toEqual({
      'Add it in Resend': 'https://resend.com/domains',
      'create a key for it': 'https://resend.com/api-keys',
    });
  });
});
