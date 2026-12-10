/* Small pieces many pages share: status pills, category chips, progress, stat tiles. */
import { h } from './dom.js';

/** The footer line on every page. */
export const FOOTER_TEXT = 'PATHWAY · A student project, not an official Kent State site. Courses, requirements and roadmaps follow Kent’s 2026–27 catalog.';

export function disclaimer({ light = false, class: extra } = {}) {
  return h('p', { class: ['disclaimer', light && 'is-light', extra].filter(Boolean).join(' ') }, FOOTER_TEXT);
}

const PILL_LABELS = {
  completed: 'Completed',
  'in-progress': 'In progress',
  planned: 'Planned',
  'not-planned': 'Not planned',
  open: 'Not planned',
  retake: 'Retake needed',
  met: 'Met',
  'not-submitted': 'Not submitted',
  'needs-review': 'Needs review',
  'changes-requested': 'Changes requested',
  approved: 'Approved',
  edited: 'Edited',
  published: 'Published',
  hidden: 'Hidden',
  stale: 'Changed since approval',
};

export const statusLabel = (status) => PILL_LABELS[status] ?? status;

export function pill(status, label) {
  return h('span', { class: 'pill', dataset: { status } }, label ?? statusLabel(status));
}

export const CATEGORY_LABELS = {
  major: { label: 'Major requirement', short: 'Major' },
  'major-elective': { label: 'Major elective', short: 'Major elective' },
  business: { label: 'Business foundation', short: 'Business' },
  'kent-core': { label: 'Kent Core', short: 'Kent Core' },
  university: { label: 'University requirement', short: 'University' },
  'general-elective': { label: 'General elective', short: 'Elective' },
};

export function chip(kind, { short = false, label } = {}) {
  const meta = CATEGORY_LABELS[kind];
  return h('span', { class: 'chip', dataset: { kind } }, label ?? (meta ? (short ? meta.short : meta.label) : kind));
}

/** segments: [{ value, tone }]; the first is what assistive technology reads. */
export function progressBar({ segments, max, label, valueText, size, onIndigo = false }) {
  const safeMax = max > 0 ? max : 1;
  return h(
    'div',
    {
      class: ['bar', size && `bar-${size}`, onIndigo && 'bar-on-indigo'].filter(Boolean).join(' '),
      role: 'progressbar',
      'aria-label': label,
      'aria-valuemin': 0,
      'aria-valuemax': max,
      'aria-valuenow': segments[0]?.value ?? 0,
      'aria-valuetext': valueText,
    },
    segments.map((s) => h('span', { class: `seg-${s.tone}`, style: { width: `${Math.max(0, Math.min(100, (s.value / safeMax) * 100))}%` } })),
  );
}

const RING = { blue: '#176ec4', yellow: '#f6b741', indigo: '#200daf', green: '#1e7f52' };
const NS = 'http://www.w3.org/2000/svg';

/** A circular percentage. Text scales with the ring so it always fits. */
export function progressRing({ value, label, size = 116, stroke = 10, tone = 'blue', dark = false }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ width: size, height: size, viewBox: `0 0 ${size} ${size}`, 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  const circle = (color, extra = {}) => {
    const el = document.createElementNS(NS, 'circle');
    for (const [k, v] of Object.entries({ cx: size / 2, cy: size / 2, r, fill: 'none', 'stroke-width': stroke, stroke: color, ...extra })) el.setAttribute(k, v);
    return el;
  };
  svg.append(circle(dark ? 'rgba(255,255,255,0.16)' : '#eae8f1'), circle(RING[tone], { 'stroke-linecap': 'round', 'stroke-dasharray': c, 'stroke-dashoffset': c * (1 - pct / 100) }));
  return h(
    'div',
    { class: 'progress-ring', role: 'img', 'aria-label': `${pct}% ${label}`, style: { width: `${size}px`, height: `${size}px` } },
    svg,
    h(
      'div',
      { class: 'progress-ring-text', 'aria-hidden': 'true' },
      h(
        'div',
        {},
        h('div', { class: 'progress-ring-value', style: { fontSize: `${Math.round(size * 0.22)}px`, color: dark ? '#fff' : undefined } }, `${pct}%`),
        size >= 88 && h('div', { class: 'progress-ring-label', style: { color: dark ? 'var(--indigo-pale)' : undefined } }, label),
      ),
    ),
  );
}

export function statTile({ label, value, hint, tone = 'indigo' }) {
  return h('div', { class: 'stat', role: 'group', 'aria-label': label, dataset: { tone } }, h('div', { class: 'stat-label' }, label), h('div', { class: 'stat-value' }, value), hint && h('div', { class: 'stat-hint' }, hint));
}
