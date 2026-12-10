/*
  Modal dialogs built on the browser's own <dialog> element, which handles
  focus trapping and the Escape key. openDialog returns { el, close }.
*/
import { button, focusSelector, h, refocus, uniqueId } from './dom.js';
import { icon } from './icons.js';

/**
 * Opens a dialog.
 * body: an element (or array) for the scrolling middle.
 * footer: (close) => elements for the button row.
 * initialFocus: a selector inside the dialog to focus first.
 */
export function openDialog({ title, description, body, footer, size = 'md', onClose, initialFocus, class: extra } = {}) {
  const previous = document.activeElement;
  const previousSelector = focusSelector(previous);
  const titleId = uniqueId('dialog-title');
  const descId = description ? uniqueId('dialog-desc') : undefined;
  const dialog = h('dialog', {
    class: ['modal', size !== 'md' && `modal-${size}`, extra].filter(Boolean).join(' '),
    'aria-labelledby': titleId,
    'aria-describedby': descId,
  });
  let closed = false;
  const close = (result) => {
    if (closed) return;
    closed = true;
    dialog.close();
    dialog.remove();
    // A dialog opened on top of another leaves the page locked.
    if (!document.querySelector('dialog[open]')) document.body.classList.remove('no-scroll');
    onClose?.(result);
    refocus(previous, previousSelector);
  };
  dialog.append(
    h(
      'div',
      { class: 'modal-head' },
      h('div', { class: 'grow' }, h('h2', { id: titleId, class: 'modal-title' }, title), description && h('div', { id: descId, class: 'modal-desc' }, description)),
      h('button', { type: 'button', class: 'icon-btn is-muted modal-close', 'aria-label': 'Close', onClick: () => close() }, icon('x', 'icon-lg')),
    ),
  );
  if (body) dialog.append(h('div', { class: 'modal-body' }, body));
  if (footer) dialog.append(h('div', { class: 'modal-foot' }, footer(close)));

  // Escape and clicks on the dimmed backdrop close the dialog.
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) close();
    }
  });

  document.body.append(dialog);
  document.body.classList.add('no-scroll');
  dialog.showModal();
  const target = (initialFocus && dialog.querySelector(initialFocus)) || dialog.querySelector('.modal-body :is(input, select, textarea, button), .modal-foot button');
  target?.focus();
  return { el: dialog, close };
}

/** Asks a yes/no question. Resolves true when confirmed. */
export function confirmDialog({ title, description, body, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, size = 'sm' }) {
  return new Promise((resolve) => {
    openDialog({
      title,
      description,
      body,
      size,
      onClose: (result) => resolve(result === true),
      footer: (close) => [
        button({ variant: 'secondary', label: cancelLabel, onClick: () => close(false) }),
        button({ variant: danger ? 'danger' : 'primary', label: confirmLabel, onClick: () => close(true) }),
      ],
    });
  });
}
