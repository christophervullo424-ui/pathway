/* Short messages in the bottom corner that fade after a few seconds. */
import { h } from './dom.js';
import { icon } from './icons.js';

let region = null;

function ensureRegion() {
  if (region && document.body.contains(region)) return region;
  // The live region exists before any message so screen readers announce it.
  region = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
  document.body.append(region);
  return region;
}

if (typeof document !== 'undefined') {
  if (document.body) ensureRegion();
  else document.addEventListener('DOMContentLoaded', ensureRegion);
}

/** Shows a toast. tone 'warn' is yellow, for things that need a look. */
export function toast(message, tone = 'neutral') {
  const list = ensureRegion();
  while (list.children.length >= 3) list.firstElementChild.remove();
  const close = () => {
    clearTimeout(timer);
    item.remove();
  };
  const item = h(
    'div',
    { class: `toast${tone === 'warn' ? ' is-warn' : ''}` },
    icon(tone === 'warn' ? 'triangle-alert' : 'circle-check', 'icon-sm'),
    h('span', { class: 'toast-text' }, message),
    h('button', { type: 'button', class: 'toast-close', 'aria-label': 'Dismiss', onClick: close }, icon('x', 'icon-sm')),
  );
  list.append(item);
  const timer = setTimeout(close, 4200);
}

/** Shows a toast on the next page, after a redirect. */
export function toastNextPage(message, tone = 'neutral') {
  try {
    sessionStorage.setItem('pathway:toast', JSON.stringify({ message, tone }));
  } catch {
    /* ignore */
  }
}

export function showPendingToast() {
  try {
    const raw = sessionStorage.getItem('pathway:toast');
    if (!raw) return;
    sessionStorage.removeItem('pathway:toast');
    const { message, tone } = JSON.parse(raw);
    if (message) toast(message, tone);
  } catch {
    /* ignore */
  }
}
