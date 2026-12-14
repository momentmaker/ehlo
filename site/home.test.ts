// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import manifestText from '../manifest.json?raw';
import { SEND_AS_CUTOFF } from '../src/send/from-entries';
import { SITE, type SiteConfig } from './config';
import { DATE_STATES, JANUARY_START, type DateState } from './dates';
import { homePage } from './home';
import { permissionList, type Manifest } from './permissions';

const manifest = JSON.parse(manifestText) as Manifest;
const MOMENTS: Record<DateState, number> = {
  before: Date.UTC(2026, 11, 14),
  during: JANUARY_START,
  after: SEND_AS_CUTOFF,
};
const COUNTED: SiteConfig = {
  ...SITE,
  storeUrl: '',
  umamiScriptUrl: 'https://stats.example/script.js',
  umamiWebsiteId: 'abc-123',
};

function home(state: DateState = 'before', site: SiteConfig = COUNTED): Document {
  const page = homePage({ now: MOMENTS[state], manifest, site });
  return new DOMParser().parseFromString(page.body, 'text/html');
}

function shown(doc: Document, selector: string): string | null {
  return doc.querySelector(`${selector} [data-when]:not([hidden])`)?.textContent ?? null;
}

function texts(doc: Document, selector: string): (string | null)[] {
  return [...doc.querySelectorAll(selector)].map((element) => element.textContent);
}

describe('homePage', () => {
  it('is the front page', () => {
    const page = homePage({ now: MOMENTS.before, manifest, site: COUNTED });
    expect(page.path).toBe('/');
    expect(page.title).toBe("ehlo: keep your own address in Gmail's From");
  });

  it('brings its own stylesheet and script', () => {
    const page = homePage({ now: MOMENTS.before, manifest, site: COUNTED });
    expect(page.styles).toEqual(['/assets/home.css']);
    expect(page.scripts).toEqual(['/assets/home.js']);
  });

  it('describes itself in the tense of the day it was built', () => {
    const description = (state: DateState) =>
      homePage({ now: MOMENTS[state], manifest, site: COUNTED }).description;
    expect(description('before')).toContain('Gmail is dropping "Send mail as" in January 2027.');
    expect(description('during')).toContain('Gmail is dropping "Send mail as" in January 2027.');
    expect(description('after')).toContain('Gmail dropped "Send mail as" in January 2027.');
  });

  it.each([
    ['before', 'Gmail is dropping Send mail as. Keep your address.'],
    ['during', 'Gmail is dropping Send mail as this month. Keep your address.'],
    ['after', 'Gmail dropped Send mail as. Get your address back.'],
  ] as const)('has the headline of the moment, %s', (state, headline) => {
    expect(shown(home(state), 'h1')).toBe(headline);
  });

  it.each(DATE_STATES)('shows one state and keeps the other two in the page, %s', (state) => {
    const doc = home(state);
    const visible = [...doc.querySelectorAll<HTMLElement>('[data-when]:not([hidden])')];
    expect(visible.map((element) => element.dataset.when)).toEqual([state, state, state, state]);
    for (const other of DATE_STATES)
      expect(doc.querySelectorAll(`[data-when="${other}"]`)).toHaveLength(4);
  });

  it.each([
    ['before', 'Starting in January 2027'],
    ['during', 'Happening this month'],
    ['after', 'Gone since January 2027. Back in about fifteen minutes.'],
  ] as const)('has the date line of the moment, %s', (state, line) => {
    expect(shown(home(state), '.date-line')).toBe(line);
  });

  it('leaves the number of days to the script, with words that are true without it', () => {
    expect(home('before').querySelector('[data-days]')?.textContent).toBe(
      'Starting in January 2027',
    );
  });

  it.each([
    ['before', 'What is changing in January 2027'],
    ['during', 'What is changing this month'],
    ['after', 'What changed in January 2027'],
  ] as const)('heads the second section for the moment, %s', (state, heading) => {
    expect(shown(home(state), '#changing h2')).toBe(heading);
  });

  it('opens the second section for someone whose address has just stopped', () => {
    expect(shown(home('after'), '#changing p')).toMatch(
      /^Did your address stop sending from Gmail\? Here is why, and the fix\./,
    );
    expect(shown(home('before'), '#changing p')).toContain('will stop');
    expect(shown(home('during'), '#changing p')).toContain('is stopping');
  });

  it('has its eight sections in order', () => {
    expect([...home().querySelectorAll('section')].map((section) => section.id)).toEqual([
      'top',
      'changing',
      'how',
      'check',
      'features',
      'leaves',
      'source',
      'install',
    ]);
  });

  it('offers the install button at the top and at the end, and the source beside it', () => {
    const doc = home();
    expect(texts(doc, '#top .actions a')).toEqual(['Install from GitHub', 'Read the source']);
    expect(doc.querySelector('#top .actions a:last-child')?.getAttribute('href')).toBe(
      'https://github.com/momentmaker/ehlo',
    );
    expect(texts(doc, '#install .actions a')).toEqual(['Install from GitHub', 'Read the guide']);
  });

  it('describes the picture of the compose window to someone who cannot see it', () => {
    const label = home().querySelector('#top [role="img"]')?.getAttribute('aria-label');
    expect(label).toContain('ada@yourdomain.com');
    expect(label).toContain('ehlo');
  });

  it('says what the picture becomes with scripts', () => {
    expect(home().querySelector('#top noscript')?.textContent).toContain('a demo you can try');
  });

  it('has the box for a domain, hidden until scripts can use it', () => {
    const row = home().querySelector<HTMLElement>('#top .yours');
    expect(row?.hasAttribute('hidden')).toBe(true);
    expect(row?.querySelector('label')?.textContent).toBe('Make it yours');
    expect(row?.querySelector('input')?.getAttribute('placeholder')).toBe('yourdomain.com');
  });

  it('marks every example address, so the box can change them', () => {
    const doc = home();
    const marked = [...doc.querySelectorAll('[data-with-domain]')];
    expect(marked.length).toBeGreaterThanOrEqual(3);
    for (const element of marked)
      expect(element.textContent).toBe(
        (element.getAttribute('data-with-domain') ?? '').replaceAll('%', 'yourdomain.com'),
      );
    const unmarked = [...doc.querySelectorAll('section *')].filter(
      (element) =>
        element.children.length === 0 &&
        (element.textContent ?? '').includes('yourdomain.com') &&
        !element.hasAttribute('data-with-domain'),
    );
    expect(unmarked.map((element) => element.outerHTML)).toEqual([]);
  });

  it('leads from each of the three steps into the guide', () => {
    const doc = home();
    expect(texts(doc, '#how .steps h3')).toEqual([
      'Verify your domain in Resend',
      'Make a key that can only send',
      'Pick your address in From',
    ]);
    expect([...doc.querySelectorAll('#how .steps a')].map((a) => a.getAttribute('href'))).toEqual([
      '/guide/#1-verify-your-domain-in-resend',
      '/guide/#2-create-a-key-that-can-only-send',
      '/guide/#5-use-it',
    ]);
  });

  it('has the check, hidden until scripts can run it, over the three records it looks for', () => {
    const doc = home();
    expect(doc.querySelector('#check form.checker')?.hasAttribute('hidden')).toBe(true);
    expect(doc.querySelector('#check form button')?.textContent).toBe('Check domain');
    expect(doc.querySelector('#check form button')?.getAttribute('data-count')).toBe(
      'domain checked',
    );
    expect(doc.querySelector('#check form')?.textContent).toContain(
      "They carry the domain's name and nothing else",
    );
    expect(texts(doc, '#check .records .chip')).toEqual(['DKIM', 'SPF', 'DMARC']);
    expect(doc.querySelector('#check .checker-result')?.getAttribute('role')).toBe('status');
    expect(doc.querySelector('#check noscript')?.textContent).toContain('needs scripts');
  });

  it('names the five things you get', () => {
    expect(texts(home(), '#features h3')).toEqual([
      'A signature per address',
      'A copy of everything you send',
      'A few seconds to cancel',
      'A color per address',
      'Several Gmail accounts',
    ]);
  });

  it('promises no more than the guide does', () => {
    const features = home().querySelector('#features')?.textContent ?? '';
    expect(features).toContain('A filter you import once keeps the copies out of your inbox.');
    expect(features).toContain('as many as you choose');
    expect(features).not.toContain('Every send waits');
  });

  it('draws the two things that leave the browser, and says there is nothing else', () => {
    const doc = home();
    expect(texts(doc, '#leaves .node')).toEqual([
      'Your browser',
      'Resend',
      'Your browser',
      "Google's public DNS",
    ]);
    expect(doc.querySelector('#leaves .caption')?.textContent).toBe(
      'That is all of it. There is no ehlo server, and the extension counts nothing.',
    );
  });

  it('lists every permission with its sentence', () => {
    const doc = home();
    const list = permissionList(manifest);
    expect(texts(doc, '#leaves dt')).toEqual(list.map((permission) => permission.name));
    expect(texts(doc, '#leaves dd')).toEqual(list.map((permission) => permission.sentence));
  });

  it("ends with the message as it arrives, from the visitor's own address", () => {
    const doc = home();
    expect(doc.querySelector('#install .inbox-row')?.textContent).toContain('Friday');
    expect(doc.querySelector('#install .letter')?.textContent).toContain('See you then.');
    expect(
      doc.querySelector('#install .letter [data-with-domain]')?.getAttribute('data-with-domain'),
    ).toBe('ada@%');
  });

  it("offers a prompt for an AI assistant, with the visitor's domain in it", () => {
    const block = home().querySelector('#how .assistant');
    expect(block?.querySelector('code')?.textContent).toBe(
      "Help me set up ehlo, a Chrome extension that keeps my own address in Gmail's From. First read https://ehlo.orchurate.com/llms-full.txt and follow its instructions for assistants. My domain is yourdomain.com.",
    );
    expect(block?.querySelector('code [data-with-domain]')?.getAttribute('data-with-domain')).toBe(
      '%',
    );
    expect(block?.querySelector('[data-copy]')?.hasAttribute('hidden')).toBe(true);
    expect(block?.textContent).toContain('never to ask for your key');
  });

  it('says before the steps that replies need forwarding, and where to check it', () => {
    const note = home().querySelector('#how .receiving');
    expect(note?.textContent).toContain('ehlo only sends');
    expect(note?.querySelector('a')?.getAttribute('href')).toBe(
      '/guide/#before-you-start-replies-have-to-reach-you',
    );
  });

  it('counts a press on any link to the guide', () => {
    const named = [...home().querySelectorAll('a[href^="/guide/"]')].map((a) =>
      a.getAttribute('data-count'),
    );
    expect(named).toEqual([
      'install pressed',
      'guide opened',
      'guide opened',
      'guide opened',
      'guide opened',
      'guide opened',
      'install pressed',
      'guide opened',
    ]);
  });
});
