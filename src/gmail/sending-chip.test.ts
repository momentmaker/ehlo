// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createSendingChip } from './sending-chip';

const SEND_ROW =
  '<div class="IZ"><div class="Up"><div><div role="button" class="send">Send</div><div role="button" aria-haspopup="true">more</div></div></div></div>';
const CUE = { address: 'me@example.com', name: 'Me Example', via: 'Resend', color: '#1a73e8' };

function rect(top: number, height: number): DOMRect {
  return {
    top,
    height,
    bottom: top + height,
    left: 0,
    right: 0,
    width: 0,
    x: 0,
    y: top,
  } as DOMRect;
}

function host(withSendButton = true, position = 'static'): HTMLElement {
  const element = document.createElement('div');
  element.style.position = position;
  element.innerHTML = withSendButton ? SEND_ROW : '<div>no send row</div>';
  element.getBoundingClientRect = () => rect(100, 600);
  const send = element.querySelector<HTMLElement>('.send');
  if (send) send.getBoundingClientRect = () => rect(640, 36);
  document.body.append(element);
  return element;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('sending chip', () => {
  it('says which address the message is sent as', () => {
    const compose = host();
    createSendingChip(compose).show(CUE);
    const chip = compose.querySelector('.ehlo-chip') as HTMLElement;
    expect(chip.querySelector('.ehlo-chip-text')?.textContent).toBe('as me@example.com');
    expect(chip.title).toBe('Sending as Me Example <me@example.com> through Resend');
  });

  it('sits level with the middle of the Send button', () => {
    const compose = host();
    createSendingChip(compose).show(CUE);
    expect((compose.querySelector('.ehlo-chip') as HTMLElement).style.top).toBe('558px');
  });

  it('shows nothing when the Send button cannot be found', () => {
    const compose = host(false);
    createSendingChip(compose).show(CUE);
    expect(compose.querySelector('.ehlo-chip')).toBeNull();
  });

  it('updates in place', () => {
    const compose = host();
    const chip = createSendingChip(compose);
    chip.show(CUE);
    chip.show({ ...CUE, address: 'side@example.com' });
    expect(compose.querySelectorAll('.ehlo-chip')).toHaveLength(1);
    expect(compose.querySelector('.ehlo-chip-text')?.textContent).toBe('as side@example.com');
  });

  it('goes away when hidden', () => {
    const compose = host();
    const chip = createSendingChip(compose);
    chip.show(CUE);
    chip.hide();
    expect(compose.querySelector('.ehlo-chip')).toBeNull();
    expect(compose.classList.contains('ehlo-chip-host')).toBe(false);
  });

  it('makes an unpositioned compose element its positioning parent while shown', () => {
    const compose = host(true, 'static');
    createSendingChip(compose).show(CUE);
    expect(compose.classList.contains('ehlo-chip-host')).toBe(true);
  });

  it('leaves an already positioned compose element alone', () => {
    const compose = host(true, 'absolute');
    createSendingChip(compose).show(CUE);
    expect(compose.classList.contains('ehlo-chip-host')).toBe(false);
  });

  it('shows a name containing markup as text', () => {
    const compose = host();
    createSendingChip(compose).show({ ...CUE, address: '<img src=x>@example.com' });
    expect(compose.querySelector('img')).toBeNull();
  });
});
