/*
  A tiny helper for building page elements in JavaScript.
  h('p', { class: 'muted' }, 'Hello ', h('strong', {}, name)) makes
  <p class="muted">Hello <strong>…</strong></p>. Text is always added as text,
  never parsed as HTML, so names and messages can't inject markup.
*/
import { icon } from './icons.js';

const BOOLEAN = new Set(['hidden', 'disabled', 'checked', 'selected', 'required', 'open', 'multiple', 'readonly', 'inert']);

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key === 'style' && typeof value === 'object') {
      // Custom properties (--gap) need setProperty; plain assignment ignores them.
      for (const [prop, v] of Object.entries(value)) {
        if (v === undefined || v === null) continue;
        if (prop.startsWith('--')) el.style.setProperty(prop, v);
        else el.style[prop] = v;
      }
    }
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'value') el.value = value;
    else if (BOOLEAN.has(key)) {
      el[key] = true;
      if (key !== 'checked' && key !== 'selected') el.setAttribute(key, '');
    } else el.setAttribute(key, value === true ? '' : String(value));
  }
  append(el, children);
  return el;
}

/** Adds children (text, elements, arrays; null and false are skipped). */
export function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false || child === true) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

/** Replaces everything inside an element. */
export function render(el, ...children) {
  el.replaceChildren();
  return append(el, children);
}

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

/** A button styled like the rest of PATHWAY. */
export function button({ variant = 'primary', size, full, icon: iconName, iconRight, label, class: extra, ...rest } = {}, ...children) {
  const cls = ['btn', `btn-${variant}`, size && `btn-${size}`, full && 'btn-full', extra].filter(Boolean).join(' ');
  return h(rest.href ? 'a' : 'button', { type: rest.href ? undefined : 'button', class: cls, ...rest }, iconName && icon(iconName, 'icon-sm'), label, children, iconRight && icon(iconRight, 'icon-sm'));
}

/** A round icon-only button with an accessible name. */
export function iconButton(name, label, { class: extra = '', ...rest } = {}) {
  return h('button', { type: 'button', class: `icon-btn ${extra}`.trim(), 'aria-label': label, ...rest }, icon(name, 'icon-lg'));
}

let idCount = 0;
export const uniqueId = (prefix = 'pw') => `${prefix}-${++idCount}`;

/** Sets the browser tab title. */
export function setTitle(title) {
  document.title = title ? `${title} · PATHWAY` : 'PATHWAY';
}

/**
 * Runs a redraw and, if it replaced the focused control, focuses the new
 * control with the same id or label, so keyboard users keep their place.
 */
export function keepFocus(redraw) {
  const el = document.activeElement;
  const selector = focusSelector(el);
  redraw();
  if (selector && !document.contains(el)) document.querySelector(selector)?.focus();
}

/** A selector that finds an element again after a redraw, by id, label or data-key. */
export function focusSelector(el) {
  if (!el || el === document.body || !(el instanceof HTMLElement)) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  if (el.getAttribute('aria-label')) return `[aria-label="${CSS.escape(el.getAttribute('aria-label'))}"]`;
  if (el.dataset.key) return `[data-key="${CSS.escape(el.dataset.key)}"]`;
  return null;
}

/** Focuses an element, or its redrawn replacement. */
export function refocus(el, selector) {
  if (el instanceof HTMLElement && document.contains(el)) el.focus();
  else if (selector) document.querySelector(selector)?.focus();
}
