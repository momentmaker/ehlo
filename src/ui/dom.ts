type Child = Node | string;

export interface Props {
  class?: string;
  text?: string;
  attrs?: Record<string, string>;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  children: Child[] = [],
): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag);
  if (props.class !== undefined) created.className = props.class;
  if (props.text !== undefined) created.textContent = props.text;
  for (const [name, value] of Object.entries(props.attrs ?? {})) created.setAttribute(name, value);
  created.append(...children);
  return created;
}

export function button(
  label: string,
  onClick: () => void,
  variant: 'plain' | 'primary' | 'quiet' = 'plain',
): HTMLButtonElement {
  const created = el('button', {
    class: variant === 'plain' ? 'btn' : `btn ${variant}`,
    text: label,
    attrs: { type: 'button' },
  });
  created.addEventListener('click', onClick);
  return created;
}

export function dot(color: string): HTMLElement {
  const created = el('span', { class: 'dot' });
  created.style.backgroundColor = color;
  return created;
}

export type ChipLevel = 'ok' | 'bad' | 'warn' | 'plain' | 'none';

export function chip(text: string, level: ChipLevel): HTMLElement {
  return el('span', { class: `chip ${level === 'none' ? 'plain' : level}`, text });
}
