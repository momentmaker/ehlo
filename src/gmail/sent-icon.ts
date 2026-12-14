const SVG = 'http://www.w3.org/2000/svg';

function shape(doc: Document, tag: string, attributes: Record<string, string>): SVGElement {
  const created = doc.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) created.setAttribute(name, value);
  return created;
}

// The logo's letter as a line drawing, at the size and weight of Gmail's own sidebar icons.
export function createSentIcon(doc: Document): HTMLElement {
  const holder = doc.createElement('div');
  holder.className = 'ehlo-nav-icon';
  const drawing = shape(doc, 'svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' });
  drawing.append(
    shape(doc, 'path', {
      d: 'M3.6 10H14.8A5.6 5.6 0 1 0 13.2 14',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.7',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
    shape(doc, 'circle', { cx: '17', cy: '15.2', r: '1.9', fill: '#ff5a36' }),
  );
  holder.append(drawing);
  return holder;
}
