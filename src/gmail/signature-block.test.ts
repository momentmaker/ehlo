// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KnownSignatures } from '../send/compose-handle';
import { createSignatureBlock } from './signature-block';

const GMAIL = 'me@gmail.com';
const FROM_GMAIL = '<div dir="ltr">Ada, from Gmail</div>';
const WORK = '<div><b>Ada</b> at Work</div>';
const OTHER = '<div>Ada elsewhere</div>';
const BLOCK = '[data-smartmail="gmail_signature"]';
const EMPTY_LINE = '<div><br></div>';

function block(html: string): string {
  return `<div dir="ltr" class="gmail_signature" data-smartmail="gmail_signature">${html}</div>`;
}

const QUOTE = `<div class="gmail_quote"><blockquote>Earlier${block('<div>Their signature</div>')}</blockquote></div>`;

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function build(bodyHtml: string, known: Partial<KnownSignatures> = {}) {
  const body = document.createElement('div');
  body.innerHTML = bodyHtml;
  document.body.append(body);
  let gmailFrom = GMAIL;
  let clock = 0;
  const onGmailSignature = vi.fn<(address: string, html: string) => void>();
  const signature = createSignatureBlock({
    body: () => body,
    gmailFrom: () => gmailFrom,
    onGmailSignature,
    now: () => clock,
  });
  signature.know({ ehlo: [WORK, OTHER], gmail: [], ...known });
  const own = (): HTMLElement | null =>
    [...body.querySelectorAll<HTMLElement>(BLOCK)].find(
      (found) => found.closest('.gmail_quote') === null,
    ) ?? null;
  return {
    body,
    signature,
    onGmailSignature,
    own,
    // What Gmail does by itself when its From changes in an account with a signature per address.
    gmailSwitchesTo: (address: string, html: string) => {
      gmailFrom = address;
      const mine = own();
      if (mine) mine.innerHTML = html;
    },
    // What Gmail does in an account with one signature for every address.
    gmailNowSendsFrom: (address: string) => {
      gmailFrom = address;
    },
    later: (milliseconds: number) => {
      clock += milliseconds;
    },
  };
}

describe('putting a signature in', () => {
  it('replaces the one a new window opened with', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(WORK);
  });

  it('switches from one ehlo signature to another', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    signature.set(OTHER);
    expect(own()?.innerHTML).toBe(OTHER);
  });

  it('fills an empty block', () => {
    const { signature, own } = build(`<div>Dear Bob</div>${block('<br>')}`);
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(WORK);
  });

  it('replaces a signature Gmail was seen to use, even in a window that already holds text', () => {
    const { signature, own } = build(`<div>Dear Bob</div>${block(FROM_GMAIL)}`, {
      gmail: [FROM_GMAIL],
    });
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(WORK);
  });

  it('leaves a signature it does not recognize in a window that already holds text', () => {
    const typed = '<div>Something of my own</div>';
    const { signature, own } = build(`<div>Dear Bob</div>${block(typed)}`);
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(typed);
  });

  it('leaves a signature the user has edited', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    const edited = '<div>Ada at Work, written by hand</div>';
    (own() as HTMLElement).innerHTML = edited;
    signature.set(OTHER);
    expect(own()?.innerHTML).toBe(edited);
    signature.set(null);
    expect(own()?.innerHTML).toBe(edited);
  });

  it('does not count a change of formatting as an edit', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    (own() as HTMLElement).innerHTML = '<p>Ada at <i>Work</i></p>';
    signature.set(OTHER);
    expect(own()?.innerHTML).toBe(OTHER);
  });

  it('writes nothing when the block already says the same', () => {
    const same = '<p>Ada at Work</p>';
    const { signature, own } = build(EMPTY_LINE + block(same));
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(same);
  });

  it('cleans what it puts in', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL), {
      ehlo: ['<div onclick="x">Ada<script>1</script></div>'],
    });
    signature.set('<div onclick="x">Ada<script>1</script></div>');
    expect(own()?.innerHTML).toBe('<div>Ada</div>');
  });

  it('adds a block after the user’s text and before quoted text when there is none', () => {
    const { signature, body, own } = build(`<div>Hi</div>${QUOTE}`);
    signature.set(WORK);
    expect([...body.children].map((child) => child.className)).toEqual([
      '',
      '',
      'gmail_signature',
      'gmail_quote',
    ]);
    expect(own()?.innerHTML).toBe(WORK);
    expect(body.querySelector('.gmail_quote')?.textContent).toContain('Their signature');
  });

  it('adds a block at the end when there is no quoted text', () => {
    const { signature, body } = build('<div>Hi</div>');
    signature.set(WORK);
    expect(body.lastElementChild?.matches(BLOCK)).toBe(true);
  });

  it('never touches a signature inside quoted text', () => {
    const { signature, body, own } = build(QUOTE);
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(WORK);
    expect(body.querySelector(`.gmail_quote ${BLOCK}`)?.innerHTML).toBe(
      '<div>Their signature</div>',
    );
  });

  it('treats a blank signature as none', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set('<div><br></div>');
    expect(own()?.innerHTML).toBe(FROM_GMAIL);
  });
});

describe('putting back what was there', () => {
  it('restores the signature the window opened with', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    signature.set(OTHER);
    signature.set(null);
    expect(own()?.innerHTML).toBe(FROM_GMAIL);
  });

  it('can go back and forth', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    signature.set(null);
    signature.set(OTHER);
    expect(own()?.innerHTML).toBe(OTHER);
    signature.set(null);
    expect(own()?.innerHTML).toBe(FROM_GMAIL);
  });

  it('empties a block that was empty', () => {
    const { signature, own } = build(`<div>Dear Bob</div>${block('')}`);
    signature.set(WORK);
    signature.set(null);
    expect(own()?.innerHTML).toBe('');
  });

  it('removes the block it added, and its empty line', () => {
    const { signature, body } = build(`<div>Hi</div>${QUOTE}`);
    const before = body.innerHTML;
    signature.set(WORK);
    signature.set(null);
    expect(body.innerHTML).toBe(before);
  });

  it('still takes its signature away after Gmail rebuilt the body', () => {
    const { signature, body, own } = build('<div>Hi</div>');
    signature.set(WORK);
    body.innerHTML = String(body.innerHTML);
    signature.set(null);
    expect(own()).toBeNull();
  });

  it('empties its own signature in a window whose start it never saw', () => {
    const { signature, own } = build(`<div>Dear Bob</div>${block(WORK)}`);
    signature.set(null);
    expect(own()?.innerHTML).toBe('');
  });

  it('keeps a signature that is Gmail’s as much as ehlo’s', () => {
    const { signature, own } = build(`<div>Dear Bob</div>${block(WORK)}`, { gmail: [WORK] });
    signature.set(null);
    expect(own()?.innerHTML).toBe(WORK);
  });

  it('leaves Gmail’s own signature alone', () => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(null);
    expect(own()?.innerHTML).toBe(FROM_GMAIL);
  });

  it('does nothing in a window without a signature', () => {
    const { signature, body } = build('<div>Hi</div>');
    signature.set(null);
    expect(body.innerHTML).toBe('<div>Hi</div>');
  });
});

describe('a Gmail signature that says the same as one of ehlo’s', () => {
  const SAME_AS_WORK = '<div dir="ltr">Ada at Work</div>';

  it('is left in place when a Gmail address is chosen', () => {
    const { signature, own } = build(EMPTY_LINE + block(SAME_AS_WORK));
    signature.set(null);
    expect(own()?.innerHTML).toBe(SAME_AS_WORK);
  });

  it('is put back after another ehlo signature took its place', () => {
    const { signature, own } = build(EMPTY_LINE + block(SAME_AS_WORK));
    signature.set(OTHER);
    signature.set(null);
    expect(own()?.innerHTML).toBe(SAME_AS_WORK);
  });

  it('is reported, so that later windows know it is Gmail’s too', () => {
    const { onGmailSignature } = build(EMPTY_LINE + block(SAME_AS_WORK));
    expect(onGmailSignature).toHaveBeenCalledWith(GMAIL, SAME_AS_WORK);
  });
});

describe('what the user added to a signature', () => {
  const ADDED: [string, string][] = [
    ['a picture pasted from the computer', '<img src="data:image/png;base64,AAAA">'],
    ['a picture from an http address', '<img src="http://example.com/a.png">'],
    ['text nested deeper than a signature goes', `${'<div>'.repeat(45)}mine${'</div>'.repeat(45)}`],
    ['text in a list box', '<select><option>mine</option></select>'],
    ['a drawing with text', '<svg><text>mine</text></svg>'],
    ['a very long text', `<div>${'my own words '.repeat(20_000)}</div>`],
  ];

  it.each(ADDED)('is kept when it is %s', (_what, added) => {
    const { signature, own } = build(EMPTY_LINE + block(FROM_GMAIL));
    const mine = own() as HTMLElement;
    mine.insertAdjacentHTML('beforeend', added);
    const edited = mine.innerHTML;
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(edited);
  });

  it.each(ADDED)('is not taken for an empty signature when it is only %s', (_what, added) => {
    const { signature, own } = build(`<div>Dear Bob</div>${block(added)}`);
    const before = own()?.innerHTML;
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(before);
  });
});

describe('learning what Gmail uses', () => {
  it('does not report a signature it could not keep whole, yet still puts it back whole', () => {
    const withOldPicture = '<div>Ada</div><img src="http://example.com/a.png">';
    const { signature, own, onGmailSignature } = build(EMPTY_LINE + block(withOldPicture));
    expect(onGmailSignature).not.toHaveBeenCalled();
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(WORK);
    signature.set(null);
    expect(own()?.innerHTML).toBe(withOldPicture);
  });

  it('does not take what it put back itself for something Gmail put in', () => {
    const { signature, own, onGmailSignature, gmailNowSendsFrom } = build(
      EMPTY_LINE + block(FROM_GMAIL),
    );
    signature.set(WORK);
    signature.whileGmailActs(() => gmailNowSendsFrom('old@elsewhere.org'));
    signature.set(null);
    signature.gmailActed();
    expect(own()?.innerHTML).toBe(FROM_GMAIL);
    expect(onGmailSignature).toHaveBeenCalledTimes(1);
    expect(onGmailSignature).toHaveBeenCalledWith(GMAIL, FROM_GMAIL);
  });

  it('reports the signature a new window opened with, for the address Gmail sends from', () => {
    const { signature, onGmailSignature } = build(EMPTY_LINE + block(FROM_GMAIL) + QUOTE);
    expect(onGmailSignature).toHaveBeenCalledTimes(1);
    expect(onGmailSignature).toHaveBeenCalledWith(GMAIL, FROM_GMAIL);
    signature.know({ ehlo: [WORK], gmail: [] });
    expect(onGmailSignature).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['already holds text', `<div>Dear Bob</div>${block(FROM_GMAIL)}`],
    ['already holds a picture', `<img src="https://example.com/a.png">${block(FROM_GMAIL)}`],
    ['has an empty signature', EMPTY_LINE + block('<br>')],
    ['has no signature', EMPTY_LINE],
    ['has a signature too long to keep', EMPTY_LINE + block(`<div>${'x'.repeat(20_001)}</div>`)],
  ])('reports nothing for a window that %s', (_what, bodyHtml) => {
    expect(build(bodyHtml).onGmailSignature).not.toHaveBeenCalled();
  });

  it('takes what Gmail puts in when its From changes as Gmail’s, and reports it', () => {
    const { signature, own, onGmailSignature, gmailSwitchesTo } = build(
      EMPTY_LINE + block(FROM_GMAIL),
    );
    signature.set(WORK);
    signature.whileGmailActs(() => gmailSwitchesTo('old@elsewhere.org', '<div>Old alias</div>'));
    expect(onGmailSignature).toHaveBeenLastCalledWith('old@elsewhere.org', '<div>Old alias</div>');
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(WORK);
  });

  it('takes it as Gmail’s when Gmail changes the signature a moment after its From', () => {
    const { signature, own, onGmailSignature, gmailSwitchesTo } = build(
      EMPTY_LINE + block(FROM_GMAIL),
    );
    signature.whileGmailActs(() => undefined);
    signature.set(WORK);
    gmailSwitchesTo('old@elsewhere.org', '<div>Old alias</div>');
    signature.gmailActed();
    expect(onGmailSignature).toHaveBeenLastCalledWith('old@elsewhere.org', '<div>Old alias</div>');
    signature.set(WORK);
    expect(own()?.innerHTML).toBe(WORK);
  });

  it('does not take the user’s edit for Gmail’s when Gmail changed nothing', () => {
    const { signature, own, onGmailSignature } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    const edited = '<div>Ada at Work, written by hand</div>';
    (own() as HTMLElement).innerHTML = edited;
    signature.whileGmailActs(() => undefined);
    signature.gmailActed();
    signature.set(OTHER);
    expect(own()?.innerHTML).toBe(edited);
    expect(onGmailSignature).toHaveBeenCalledTimes(1);
  });

  it('does not take its own signature for Gmail’s', () => {
    const { signature, onGmailSignature } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.whileGmailActs(() => undefined);
    signature.set(WORK);
    signature.gmailActed();
    expect(onGmailSignature).toHaveBeenCalledTimes(1);
  });

  it('pays no attention to a report that comes long after the change it started', () => {
    const { signature, own, onGmailSignature, later } = build(EMPTY_LINE + block(FROM_GMAIL));
    signature.set(WORK);
    signature.whileGmailActs(() => undefined);
    const edited = '<div>Ada at Work, written by hand</div>';
    (own() as HTMLElement).innerHTML = edited;
    later(5_000);
    signature.gmailActed();
    signature.set(OTHER);
    expect(own()?.innerHTML).toBe(edited);
    expect(onGmailSignature).toHaveBeenCalledTimes(1);
  });

  it('pays no attention to a change of From it did not start', () => {
    const { signature, own, onGmailSignature } = build(EMPTY_LINE + block(FROM_GMAIL));
    (own() as HTMLElement).innerHTML = '<div>Typed by hand</div>';
    signature.gmailActed();
    expect(onGmailSignature).toHaveBeenCalledTimes(1);
  });
});

describe('staying out of the way', () => {
  it('keeps a separate record for each window', () => {
    const first = build(EMPTY_LINE + block(FROM_GMAIL));
    const second = build(EMPTY_LINE + block('<div>Second window</div>'));
    first.signature.set(WORK);
    second.signature.set(OTHER);
    first.signature.set(null);
    second.signature.set(null);
    expect(first.own()?.innerHTML).toBe(FROM_GMAIL);
    expect(second.own()?.innerHTML).toBe('<div>Second window</div>');
  });

  it('never throws, and still lets Gmail act, when the body cannot be read', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const signature = createSignatureBlock({
      body: () => {
        throw new Error('the window is gone');
      },
      gmailFrom: () => GMAIL,
      onGmailSignature: () => undefined,
      now: () => 0,
    });
    const act = vi.fn();
    expect(() => {
      signature.know({ ehlo: [WORK], gmail: [] });
      signature.set(WORK);
      signature.set(null);
      signature.whileGmailActs(act);
      signature.gmailActed();
    }).not.toThrow();
    expect(act).toHaveBeenCalledTimes(1);
    expect(warned).toHaveBeenCalled();
  });

  it('lets a failure of Gmail’s own change through to the caller', () => {
    const { signature } = build(EMPTY_LINE + block(FROM_GMAIL));
    expect(() =>
      signature.whileGmailActs(() => {
        throw new Error('Gmail refused');
      }),
    ).toThrow('Gmail refused');
  });
});
