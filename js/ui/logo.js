/* The PATHWAY wordmark. The first "A" is drawn as a road heading to the horizon. */
const NS = 'http://www.w3.org/2000/svg';

export function logo({ size = 26, tone = 'indigo' } = {}) {
  const wrap = document.createElement('span');
  wrap.className = `logo${tone === 'yellow' ? ' is-yellow' : ''}`;
  wrap.setAttribute('role', 'img');
  wrap.setAttribute('aria-label', 'PATHWAY');
  wrap.style.fontSize = `${size}px`;
  const p = document.createElement('span');
  p.setAttribute('aria-hidden', 'true');
  p.textContent = 'P';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 26');
  svg.setAttribute('aria-hidden', 'true');
  const road = document.createElementNS(NS, 'path');
  road.setAttribute('d', 'M2.2 25 12 1.6 21.8 25');
  const lines = document.createElementNS(NS, 'path');
  lines.setAttribute('d', 'M12 9.5v3.2M12 15.6v3.4M12 21.8v3.2');
  for (const [el, width] of [
    [road, '2.7'],
    [lines, '2'],
  ]) {
    el.setAttribute('fill', 'none');
    el.setAttribute('stroke', 'currentColor');
    el.setAttribute('stroke-width', width);
    el.setAttribute('stroke-linecap', 'round');
    el.setAttribute('stroke-linejoin', 'round');
    svg.append(el);
  }
  const rest = document.createElement('span');
  rest.setAttribute('aria-hidden', 'true');
  rest.textContent = 'THWAY';
  wrap.append(p, svg, rest);
  return wrap;
}

/** Replaces every <span data-logo data-size="24" data-tone="yellow"> placeholder with the wordmark. */
export function hydrateLogos(root = document) {
  for (const el of root.querySelectorAll('[data-logo]')) {
    el.replaceWith(logo({ size: Number(el.dataset.size) || 26, tone: el.dataset.tone }));
  }
}
