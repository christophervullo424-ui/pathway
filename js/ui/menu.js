/*
  A small disclosure menu: a button that shows a list of actions.
  Arrow keys move between items, Escape closes and returns focus.
*/
import { h, uniqueId } from './dom.js';
import { icon } from './icons.js';

/**
 * items: [{ label, icon, onSelect, danger, disabled, hint }] or 'divider'.
 * trigger: elements shown inside the button. label: its accessible name.
 */
export function createMenu({ label, trigger, items, header, align = 'end', placement = 'below', triggerClass = 'icon-btn' }) {
  const listId = uniqueId('menu');
  const wrap = h('div', { class: 'menu' });
  const btn = h('button', { type: 'button', class: triggerClass, 'aria-label': label, 'aria-expanded': 'false' }, trigger);
  let panel = null;

  const onDown = (e) => {
    if (!wrap.contains(e.target)) close();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') {
      close();
      btn.focus();
    }
  };

  function close() {
    if (!panel) return;
    // Clear it first: removing the panel fires a blur that calls close() again.
    const closing = panel;
    panel = null;
    closing.remove();
    btn.setAttribute('aria-expanded', 'false');
    btn.removeAttribute('aria-controls');
    document.removeEventListener('mousedown', onDown);
    document.removeEventListener('keydown', onKey);
  }

  function open() {
    const list = typeof items === 'function' ? items() : items;
    panel = h(
      'div',
      { id: listId, class: ['menu-panel', align === 'start' && 'align-start', placement === 'above' && 'place-above'].filter(Boolean).join(' ') },
      header && h('div', { class: 'menu-head' }, header),
      h(
        'ul',
        {},
        list.map((item) =>
          item === 'divider'
            ? h('li', { role: 'separator', class: 'menu-sep' })
            : h(
                'li',
                {},
                h(
                  'button',
                  {
                    type: 'button',
                    class: `menu-item${item.danger ? ' is-danger' : ''}`,
                    disabled: item.disabled,
                    onClick: () => {
                      close();
                      btn.focus();
                      item.onSelect();
                    },
                  },
                  item.icon && icon(item.icon, 'icon-sm'),
                  h('span', {}, item.label),
                  item.hint && h('span', { class: 'menu-item-hint' }, item.hint),
                ),
              ),
        ),
      ),
    );
    panel.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const buttons = Array.from(panel.querySelectorAll('.menu-item:not(:disabled)'));
      const i = buttons.indexOf(document.activeElement);
      const next = e.key === 'ArrowDown' ? (i + 1) % buttons.length : (i - 1 + buttons.length) % buttons.length;
      buttons[next]?.focus();
    });
    panel.addEventListener('focusout', (e) => {
      if (!wrap.contains(e.relatedTarget)) close();
    });
    wrap.append(panel);
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-controls', listId);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    panel.querySelector('.menu-item:not(:disabled)')?.focus();
  }

  btn.addEventListener('click', () => (panel ? close() : open()));
  wrap.append(btn);
  return wrap;
}
