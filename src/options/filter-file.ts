import { sentSearchQuery } from '../message/blind-copy';

export const COPY_LABEL = 'Sent with ehlo';
export const FILTER_FILE_NAME = 'ehlo-gmail-filter.xml';

function attribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Google does not document this format. It is what Gmail's own "Export" writes.
export function buildFilterFile(gmailAccount: string): string {
  const properties: [name: string, value: string][] = [
    ['hasTheWord', sentSearchQuery(gmailAccount)],
    ['label', COPY_LABEL],
    ['shouldArchive', 'true'],
    ['shouldMarkAsRead', 'true'],
    ['shouldNeverSpam', 'true'],
    ['shouldNeverMarkAsImportant', 'true'],
  ];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom" xmlns:apps="http://schemas.google.com/apps/2006">',
    '  <title>Mail Filters</title>',
    '  <entry>',
    '    <category term="filter"></category>',
    '    <title>Mail Filter</title>',
    '    <content></content>',
    ...properties.map(
      ([name, value]) => `    <apps:property name="${name}" value="${attribute(value)}"/>`,
    ),
    '  </entry>',
    '</feed>',
    '',
  ].join('\n');
}
