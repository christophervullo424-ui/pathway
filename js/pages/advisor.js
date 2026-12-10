/* My advisees: every assigned student with plan completion, flags and review status. */
import { reviewIsStale, store } from '../store.js';
import { MAJORS } from '../data/majors.js';
import { toCsv } from '../domain/csv.js';
import { downloadText } from '../lib/download.js';
import { formatDate, initials, plural } from '../lib/format.js';
import { $, h, keepFocus, render } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/toast.js';
import { pill, progressBar, statTile, statusLabel } from '../ui/parts.js';
import { startPage } from '../ui/shell.js';
import { adviseeRows } from './advisor-common.js';

const STATUSES = [
  ['all', 'All'],
  ['needs-review', 'Needs review'],
  ['changes-requested', 'Changes requested'],
  ['approved', 'Approved'],
  ['not-submitted', 'Not submitted'],
];
const ui = { query: '', major: 'all', status: 'all' };
let shown = [];

function draw(state) {
  const rows = adviseeRows(state);
  const q = ui.query.trim().toLowerCase();
  const base = rows.filter((r) => (ui.major === 'all' || r.advisee.plan.majorId === ui.major) && (!q || r.advisee.name.toLowerCase().includes(q) || r.advisee.studentId.includes(q)));
  shown = ui.status === 'all' ? base : base.filter((r) => r.advisee.review.status === ui.status);
  const count = (k) => (k === 'all' ? base.length : base.filter((r) => r.advisee.review.status === k).length);

  render(
    $('#stats'),
    statTile({ label: 'Assigned students', value: rows.length, tone: 'indigo' }),
    statTile({ label: 'Awaiting review', value: rows.filter((r) => r.advisee.review.status === 'needs-review').length, tone: 'yellow' }),
    statTile({ label: 'Changes requested', value: rows.filter((r) => r.advisee.review.status === 'changes-requested').length, tone: 'coral' }),
    statTile({ label: 'Plans with flags', value: rows.filter((r) => r.flags > 0).length, tone: 'blue', hint: 'Prerequisite, standing or credit-load issues' }),
  );

  render(
    $('#status-filters'),
    STATUSES.map(([key, label]) =>
      h(
        'button',
        {
          type: 'button',
          class: 'filter-pill',
          dataset: { key },
          'aria-pressed': String(ui.status === key),
          onClick: () => {
            ui.status = key;
            keepFocus(() => draw(store.getState()));
          },
        },
        label,
        h('span', {}, count(key)),
      ),
    ),
  );
  $('#export').disabled = shown.length === 0;

  render(
    $('#advisee-list'),
    shown.length === 0
      ? h('p', { class: 'table-empty' }, rows.length ? 'No advisees match these filters.' : 'No students are assigned to you yet. A catalog admin assigns students on the Users & roles page.')
      : h(
          'ul',
          { class: 'advisee-list', 'aria-label': 'Advisees' },
          shown.map((r) => {
            const a = r.advisee;
            const stale = reviewIsStale(a.plan, a.review);
            const review = a.review.status === 'needs-review';
            return h(
              'li',
              { class: 'advisee-row' },
              h(
                'div',
                { class: 'advisee-who' },
                h('span', { class: `advisee-avatar${r.isMe ? ' is-me' : ''}`, 'aria-hidden': 'true' }, initials(a.name)),
                h(
                  'div',
                  { class: 'grow' },
                  h(
                    'p',
                    { class: 'advisee-name' },
                    h('span', {}, a.name),
                    r.isMe && h('span', { class: 'tag-yellow' }, 'Your plan'),
                    r.newChanges > 0 && h('span', { class: 'tag-indigo' }, r.newChanges === 1 ? '1 new update' : `${r.newChanges} new updates`),
                  ),
                  h('p', { class: 'tiny muted' }, `${a.studentId} · ${a.catalogYear}`),
                ),
              ),
              h('div', { class: 'advisee-status' }, pill(stale ? 'stale' : a.review.status)),
              h('p', { class: 'advisee-major' }, r.data.major.name, h('span', {}, h('span', { class: 'sep' }, ' · '), `${r.data.summary.completed} credits earned`)),
              h(
                'div',
                { class: 'advisee-progress' },
                progressBar({ size: 'sm', label: `${a.name} plan completion`, max: 100, segments: [{ value: r.data.summary.mappedPct, tone: r.data.summary.mappedPct === 100 ? 'green' : 'blue' }] }),
                h('span', {}, `${r.data.summary.mappedPct}%`),
              ),
              h('p', { class: `advisee-flags${r.flags ? ' has-flags' : ''}` }, r.flags ? [icon('circle-alert', 'icon-sm'), r.flags] : '—', h('span', { class: 'sr-only' }, r.flags ? ' flags' : 'no flags')),
              h('p', { class: 'advisee-date' }, formatDate(a.review.submittedAt)),
              h(
                'div',
                { class: 'advisee-action' },
                h('a', { href: `review.html?student=${encodeURIComponent(a.id)}`, class: `btn btn-sm ${review ? 'btn-primary' : 'btn-secondary'} row-link`, 'aria-label': `${review ? 'Review' : 'Open'} ${a.name}’s roadmap` }, review ? 'Review' : 'Open', icon('chevron-right', 'icon-sm')),
              ),
            );
          }),
        ),
  );
}

const initial = startPage({ role: 'advisor', title: 'My advisees' });
if (initial) {
  const majorSel = $('#major-filter');
  render(majorSel, h('option', { value: 'all' }, 'All majors'), MAJORS.map((m) => h('option', { value: m.id }, m.name)));
  majorSel.addEventListener('change', (e) => {
    ui.major = e.target.value;
    draw(store.getState());
  });
  $('#query').addEventListener('input', (e) => {
    ui.query = e.target.value;
    draw(store.getState());
  });
  $('#export').addEventListener('click', () => {
    const csv = toCsv(
      shown.map((r) => ({
        name: r.advisee.name,
        id: r.advisee.studentId,
        major: r.data.major.name,
        year: r.advisee.catalogYear,
        earned: r.data.summary.completed,
        mapped: `${r.data.summary.mappedPct}%`,
        flags: r.flags,
        status: statusLabel(r.advisee.review.status),
        submitted: r.advisee.review.submittedAt ? formatDate(r.advisee.review.submittedAt) : '',
      })),
      [
        { key: 'name', label: 'Student' },
        { key: 'id', label: 'Student ID' },
        { key: 'major', label: 'Major' },
        { key: 'year', label: 'Catalog year' },
        { key: 'earned', label: 'Credits earned' },
        { key: 'mapped', label: 'Plan completion' },
        { key: 'flags', label: 'Flags' },
        { key: 'status', label: 'Review status' },
        { key: 'submitted', label: 'Submitted' },
      ],
    );
    downloadText(`advisees-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    toast(`Exported ${plural(shown.length, 'student')}.`);
  });
  draw(initial);
  store.subscribe((s) => keepFocus(() => draw(s)));
}
