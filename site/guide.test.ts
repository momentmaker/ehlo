// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { guidePage } from './guide';

const SOURCE = '# Setting up\n\nHello.\n\n## 1. First\n\nText.\n\n## Second part\n\nMore.';
const page = guidePage('/guide/', SOURCE, 'About the guide.');
const doc = new DOMParser().parseFromString(page.body, 'text/html');

describe('guidePage', () => {
  it('takes its title from the document', () => {
    expect(page.title).toBe('Setting up · ehlo');
    expect(page.path).toBe('/guide/');
    expect(page.description).toBe('About the guide.');
  });

  it('lists the sections of the page', () => {
    const list = doc.querySelector('nav[aria-label="On this page"]');
    expect(
      [...(list?.querySelectorAll('a') ?? [])].map((a) => [a.textContent, a.getAttribute('href')]),
    ).toEqual([
      ['1. First', '#1-first'],
      ['Second part', '#second-part'],
    ]);
  });

  it('shows the document', () => {
    expect(doc.querySelector('article h1')?.textContent).toBe('Setting up');
    expect(doc.querySelector('article h2#second-part')?.textContent).toBe('Second part');
  });

  it('stops at a document without a title', () => {
    expect(() => guidePage('/guide/', 'No heading here.', '')).toThrow('/guide/');
  });
});
