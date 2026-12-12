// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { claimPage } from './page-claim';

describe('claimPage', () => {
  it('claims a page no copy of ehlo has claimed', () => {
    const root = document.createElement('html');
    expect(claimPage(root, 'copy-a')).toBe(true);
  });

  it('lets the same copy claim again', () => {
    const root = document.createElement('html');
    claimPage(root, 'copy-a');
    expect(claimPage(root, 'copy-a')).toBe(true);
  });

  it('refuses a second copy, so two copies never both send a message', () => {
    const root = document.createElement('html');
    claimPage(root, 'copy-a');
    expect(claimPage(root, 'copy-b')).toBe(false);
    expect(claimPage(root, 'copy-a')).toBe(true);
  });
});
