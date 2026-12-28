import { describe, expect, it } from 'vitest';
import agents from '../docs/agents.md?raw';
import cloudflare from '../docs/dns-cloudflare.md?raw';
import setup from '../docs/setup.md?raw';
import { SITE } from './config';
import { llmsFullText, llmsText } from './llms';

const short = llmsText(SITE);
const full = llmsFullText({ setup, cloudflare, agents, site: SITE });
const headings = (markdown: string) => markdown.split('\n').filter((line) => /^##+ /.test(line));

describe('llmsText', () => {
  it('opens the way such a file is expected to: a title and one paragraph of what this is', () => {
    expect(short.startsWith('# ehlo\n\n> ')).toBe(true);
  });

  it('tells the assistant to go one step at a time', () => {
    expect(short).toContain('one step at a time');
  });

  it('tells the assistant never to ask for the key, and what to do if it is pasted anyway', () => {
    expect(short).toContain('Never ask for the Resend API key');
    expect(short).toContain('delete that key in Resend and create a new one');
  });

  it('tells the assistant not to make up DNS values', () => {
    expect(short).toContain('Do not make up DNS values');
  });

  it('says early what ehlo does not do, so nobody is walked through a setup they cannot use', () => {
    expect(short).toContain('It does not work in the Gmail mobile apps or in other browsers');
    expect(short).toContain('ehlo only sends');
  });

  it('sends the person to the store listing to install', () => {
    const listing = 'https://chromewebstore.google.com/detail/ehlo/abc';
    expect(llmsText({ ...SITE, storeUrl: listing })).toContain(
      `3. Install ehlo in Chrome from the Chrome Web Store: ${listing}`,
    );
  });

  it('describes the zip instead while there is no listing', () => {
    const steps = llmsText({ ...SITE, storeUrl: '' });
    expect(steps).toContain('downloading the zip from the releases page');
    expect(steps).not.toContain('Chrome Web Store:');
  });

  it('sends an assistant that is asked to write mail to the rules for that', () => {
    expect(short).toContain('https://ehlo.orchurate.com/agents.txt');
    expect(short).toContain('write only to people they named');
  });

  it('links only with full addresses, which an assistant can open', () => {
    expect(short).not.toMatch(/\]\((?!https:\/\/)/);
    expect(short).toContain('(https://ehlo.orchurate.com/llms-full.txt)');
  });
});

describe('llmsFullText', () => {
  it('begins with the same instructions', () => {
    expect(full.startsWith(short)).toBe(true);
  });

  it('holds every section of both guide documents', () => {
    for (const heading of [...headings(setup), ...headings(cloudflare), ...headings(agents)])
      expect(full).toContain(heading);
  });

  it('links only with full addresses', () => {
    expect(full).not.toMatch(/\]\((?!https:\/\/|mailto:)/);
    expect(full).toContain('(https://ehlo.orchurate.com/guide/cloudflare/)');
  });
});
