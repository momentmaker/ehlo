// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { buildFilterFile, COPY_LABEL, FILTER_FILE_NAME } from './filter-file';

const APPS = 'http://schemas.google.com/apps/2006';

function properties(xml: string): Record<string, string | null> {
  const parsed = new DOMParser().parseFromString(xml, 'application/xml');
  expect(parsed.querySelector('parsererror')).toBeNull();
  const entries = parsed.getElementsByTagName('entry');
  expect(entries).toHaveLength(1);
  return Object.fromEntries(
    [...parsed.getElementsByTagNameNS(APPS, 'property')].map((property) => [
      property.getAttribute('name'),
      property.getAttribute('value'),
    ]),
  );
}

describe('buildFilterFile', () => {
  it('holds one filter that files copies delivered to the +ehlo address', () => {
    expect(properties(buildFilterFile('me@gmail.com'))).toEqual({
      hasTheWord: 'deliveredto:me+ehlo@gmail.com',
      label: COPY_LABEL,
      shouldArchive: 'true',
      shouldMarkAsRead: 'true',
      shouldNeverSpam: 'true',
      shouldNeverMarkAsImportant: 'true',
    });
  });

  it('is the Atom feed Gmail imports', () => {
    const xml = buildFilterFile('me@gmail.com');
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<feed ')).toBe(true);
    expect(xml).toContain('xmlns="http://www.w3.org/2005/Atom"');
    expect(xml).toContain('<category term="filter"></category>');
  });

  it('stays well formed whatever the account address contains', () => {
    const found = properties(buildFilterFile('a"&<b>@gmail.com'));
    expect(found.hasTheWord).toBe('deliveredto:a"&<b>+ehlo@gmail.com');
  });

  it('names the label and the download', () => {
    expect(COPY_LABEL).toBe('Sent with ehlo');
    expect(FILTER_FILE_NAME).toBe('ehlo-gmail-filter.xml');
  });
});
