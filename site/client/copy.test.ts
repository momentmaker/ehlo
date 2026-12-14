// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { connectCopy, withoutExample } from './copy';

let copied: string[];

function connect(write: (text: string) => Promise<void>): void {
  document.body.innerHTML = `<div class="assistant">
    <pre><code>Help me set up ehlo. My domain is <span>example.org</span>.</code></pre>
    <button type="button" data-copy hidden>Copy</button>
    <span class="copy-note" role="status"></span>
  </div>`;
  connectCopy(document.body, write);
}

const press = async () => {
  document.querySelector<HTMLElement>('[data-copy]')?.click();
  await new Promise((done) => setTimeout(done, 0));
};

beforeEach(() => {
  copied = [];
  connect((text) => {
    copied.push(text);
    return Promise.resolve();
  });
});

describe('connectCopy', () => {
  it('shows the button, which is of no use without scripts', () => {
    expect(document.querySelector<HTMLElement>('[data-copy]')?.hidden).toBe(false);
  });

  it('copies the prompt as it reads now, and says so', async () => {
    await press();
    expect(copied).toEqual(['Help me set up ehlo. My domain is example.org.']);
    expect(document.querySelector('.copy-note')?.textContent).toBe('Copied.');
  });

  it('says to copy by hand when the browser will not', async () => {
    connect(() => Promise.reject(new Error('not allowed')));
    await press();
    expect(document.querySelector('.copy-note')?.textContent).toBe(
      'Could not copy. Select the text and copy it by hand.',
    );
  });

  it('says to copy by hand when the browser has no way to copy at all', async () => {
    connect(() => {
      throw new Error('no clipboard here');
    });
    await press();
    expect(document.querySelector('.copy-note')?.textContent).toBe(
      'Could not copy. Select the text and copy it by hand.',
    );
  });
});

describe('withoutExample', () => {
  it('leaves out the sentence about the domain while it is only the example', () => {
    expect(withoutExample('Read the file. My domain is yourdomain.com.')).toBe('Read the file.');
  });

  it("keeps the sentence once it names the visitor's own domain", () => {
    expect(withoutExample('Read the file. My domain is example.org.')).toBe(
      'Read the file. My domain is example.org.',
    );
  });
});
