// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOverlay, fillNotice } from './compose-ui';

function host(position = 'static'): HTMLElement {
  const element = document.createElement('div');
  element.style.position = position;
  element.innerHTML = '<div class="body" tabindex="0"></div>';
  document.body.append(element);
  return element;
}

function keydownOn(target: Element): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('overlay', () => {
  it('covers the compose window with the text and a Cancel button', () => {
    const compose = host();
    const onCancel = vi.fn();
    createOverlay(compose).show({ text: 'Sending as me@example.com in 5s', onCancel });
    const overlay = compose.querySelector('.ehlo-overlay') as HTMLElement;
    expect(overlay.querySelector('.ehlo-overlay-text')?.textContent).toBe(
      'Sending as me@example.com in 5s',
    );
    (overlay.querySelector('button') as HTMLButtonElement).click();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('updates in place on each tick and keeps focus on Cancel', () => {
    const compose = host();
    const overlay = createOverlay(compose);
    overlay.show({ text: 'in 5s', onCancel: () => undefined });
    const button = compose.querySelector('button') as HTMLButtonElement;
    expect(document.activeElement).toBe(button);
    overlay.show({ text: 'in 4s', onCancel: () => undefined });
    expect(compose.querySelectorAll('.ehlo-overlay')).toHaveLength(1);
    expect(compose.querySelector('.ehlo-overlay-text')?.textContent).toBe('in 4s');
    expect(document.activeElement).toBe(button);
  });

  it('calls the newest cancel handler', () => {
    const compose = host();
    const overlay = createOverlay(compose);
    const first = vi.fn();
    const second = vi.fn();
    overlay.show({ text: 'a', onCancel: first });
    overlay.show({ text: 'b', onCancel: second });
    (compose.querySelector('button') as HTMLButtonElement).click();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('hides the Cancel button once the send cannot be cancelled', () => {
    const compose = host();
    createOverlay(compose).show({ text: 'Sending…', onCancel: null });
    expect((compose.querySelector('button') as HTMLButtonElement).hidden).toBe(true);
  });

  it('stops typing from reaching the draft while it is shown, and allows it again after', () => {
    const compose = host();
    const body = compose.querySelector('.body') as HTMLElement;
    const overlay = createOverlay(compose);
    overlay.show({ text: 'a', onCancel: () => undefined });
    expect(keydownOn(body).defaultPrevented).toBe(true);
    overlay.hide();
    expect(keydownOn(body).defaultPrevented).toBe(false);
  });

  it('lets keys reach its own Cancel button', () => {
    const compose = host();
    createOverlay(compose).show({ text: 'a', onCancel: () => undefined });
    const button = compose.querySelector('button') as HTMLButtonElement;
    expect(keydownOn(button).defaultPrevented).toBe(false);
  });

  it('makes an unpositioned compose element its positioning parent only while shown', () => {
    const compose = host('static');
    const overlay = createOverlay(compose);
    overlay.show({ text: 'a', onCancel: null });
    expect(compose.classList.contains('ehlo-overlay-host')).toBe(true);
    overlay.hide();
    expect(compose.classList.contains('ehlo-overlay-host')).toBe(false);
    expect(compose.querySelector('.ehlo-overlay')).toBeNull();
  });

  it('leaves an already positioned compose element alone', () => {
    const compose = host('absolute');
    createOverlay(compose).show({ text: 'a', onCancel: null });
    expect(compose.classList.contains('ehlo-overlay-host')).toBe(false);
  });
});

describe('fillNotice', () => {
  it('shows the message and a button per action', () => {
    const element = document.createElement('div');
    const retry = vi.fn();
    fillNotice(element, 'Could not reach Resend.', [{ label: 'Retry', run: retry }]);
    expect(element.querySelector('.ehlo-notice-text')?.textContent).toBe('Could not reach Resend.');
    const button = element.querySelector('button') as HTMLButtonElement;
    expect(button.textContent).toBe('Retry');
    button.click();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('announces itself to screen readers', () => {
    const element = document.createElement('div');
    fillNotice(element, 'Problem', []);
    expect(element.getAttribute('role')).toBe('alert');
  });

  it('shows markup in the message as text', () => {
    const element = document.createElement('div');
    fillNotice(element, 'Resend rejected the message: <img src=x onerror=alert(1)>', []);
    expect(element.querySelector('img')).toBeNull();
    expect(element.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('replaces what it showed before', () => {
    const element = document.createElement('div');
    fillNotice(element, 'First', [{ label: 'Retry', run: () => undefined }]);
    fillNotice(element, 'Second', []);
    expect(element.textContent).toBe('Second');
  });
});
