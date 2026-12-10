/* Course library: search and filter the catalog, add a course to a semester or record progress. */
import { store } from '../store.js';
import { matchesQuery } from '../domain/search.js';
import { describePrereqs, checkPrereqs } from '../domain/prereqs.js';
import { minGradeFor, needsRetake } from '../domain/progress.js';
import { plannableSemesters, recordFor } from '../domain/planOps.js';
import { termLabel } from '../domain/terms.js';
import { coursePath, plural } from '../lib/format.js';
import { $, button, h, keepFocus, render } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { chip, pill } from '../ui/parts.js';
import { startPage } from '../ui/shell.js';
import { categoryOf, openUpdateStatus, planData, termOfRecord } from './student-common.js';
import { addOrAsk } from './suggestion-ui.js';

const ORDER = ['major', 'major-elective', 'business', 'kent-core', 'university', 'general-elective'];
const FILTER_LABEL = {
  major: 'Major requirements',
  'major-elective': 'Major electives',
  business: 'Business foundation',
  'kent-core': 'Kent Core',
  university: 'University',
  'general-elective': 'General electives',
};

const ui = { query: '', filter: 'all', hidePlanned: false };
let kindCache = { key: null, map: new Map() };

function kinds(d, visible) {
  const key = `${d.major.id}:${d.catalog.length}`;
  if (kindCache.key !== key) kindCache = { key, map: new Map(visible.map((c) => [c.code, categoryOf(c.code, d.major, d.catalog)])) };
  return kindCache.map;
}

function courseCard(c, kind, d, targetSem) {
  const rec = recordFor(d.plan, c.code);
  const recTerm = termOfRecord(d.plan, rec);
  const pre = targetSem && !rec ? checkPrereqs(c, d.plan, targetSem.id, d.catalog) : null;
  const firstMissing = pre?.missing.find((m) => !/ overall GPA/.test(m));
  const retake = rec ? needsRetake(rec, minGradeFor(d.major, c.code, d.catalog)) : false;
  const preText = describePrereqs(c);
  return h(
    'li',
    {},
    h(
      'article',
      { class: 'course-card', 'aria-label': `${c.code} ${c.title}` },
      h('div', { class: 'spread', style: { alignItems: 'flex-start' } }, chip(kind), h('span', { class: 'credit-tag' }, plural(c.credits, 'credit'))),
      h('p', { class: 'course-code' }, c.code),
      h('h3', {}, c.title),
      h('p', { class: 'course-card-pre' }, preText.length ? `Prerequisites: ${preText.join('; ')}.` : 'No prerequisites.'),
      h(
        'div',
        { class: 'course-card-status' },
        rec ? pill(rec.status, rec.status === 'planned' && recTerm ? `Planned · ${termLabel(recTerm)}` : undefined) : pill('not-planned'),
        firstMissing && h('span', { class: 'needs-first' }, firstMissing.startsWith('is for') || firstMissing.startsWith('isn’t') ? `This course ${firstMissing}` : `Needs ${firstMissing.replace(/ by then; you’ll have \d+/, '')} first`),
      ),
      h(
        'div',
        { class: 'course-card-foot' },
        h('a', { href: coursePath(c.code), class: 'details-link' }, 'Details', icon('chevron-right', 'icon-sm')),
        button({ variant: 'ghost', size: 'sm', label: 'Record progress', 'aria-label': `Record progress for ${c.code}`, onClick: () => openUpdateStatus(c.code) }),
        rec && !retake
          ? h('span', { class: 'in-plan' }, icon('check', 'icon-sm'), 'In plan')
          : button({
              variant: 'secondary',
              size: 'sm',
              icon: 'plus',
              label: rec ? 'Retake' : 'Add',
              disabled: !targetSem,
              'aria-label': targetSem ? `${rec ? 'Retake' : 'Add'} ${c.code} ${rec ? 'in' : 'to'} ${termLabel(targetSem.term)}` : `Add ${c.code}`,
              onClick: () => addOrAsk(c.code, targetSem.id),
            }),
      ),
    ),
  );
}

function draw(state) {
  if (!state.plan) return;
  const d = planData(state);
  const visible = d.catalog.filter((c) => c.visible);
  const kindOf = kinds(d, visible);
  $('#intro').textContent = `Browse Kent State’s courses for your ${d.major.name} path. Open a course for the full picture, or add it straight to a semester.`;
  $('#course-count').textContent = visible.length;

  const semesters = plannableSemesters(d.plan, new Date());
  const targetId = state.targetSemesterId && semesters.some((s) => s.id === state.targetSemesterId) ? state.targetSemesterId : semesters[0]?.id ?? null;
  const targetSem = semesters.find((s) => s.id === targetId);
  render(
    $('#adding-to'),
    icon('calendar-days', 'icon-sm'),
    h('label', { for: 'target' }, 'Adding to'),
    semesters.length
      ? h(
          'select',
          { id: 'target', class: 'select', onChange: (e) => store.setTargetSemester(e.target.value) },
          semesters.map((s) => h('option', { value: s.id, selected: s.id === targetId }, termLabel(s.term))),
        )
      : h('a', { href: 'plan.html', class: 'text-link' }, 'add a semester first'),
  );

  const matches = visible.filter((c) => matchesQuery(c, ui.query) && !(ui.hidePlanned && recordFor(d.plan, c.code)));
  const counts = new Map(ORDER.map((k) => [k, matches.filter((c) => kindOf.get(c.code) === k).length]));
  render(
    $('#filters'),
    ['all', ...ORDER].map((k) =>
      h(
        'button',
        {
          type: 'button',
          class: 'filter-pill',
          dataset: { key: k },
          'aria-pressed': String(ui.filter === k),
          onClick: () => {
            ui.filter = k;
            draw(store.getState());
            $(`#filters [data-key="${k}"]`)?.focus();
          },
        },
        k === 'all' ? 'All courses' : FILTER_LABEL[k],
        h('span', {}, k === 'all' ? matches.length : counts.get(k) ?? 0),
      ),
    ),
    h(
      'label',
      { class: 'check' },
      h('input', {
        type: 'checkbox',
        id: 'hide-planned',
        checked: ui.hidePlanned,
        onChange: (e) => {
          ui.hidePlanned = e.target.checked;
          draw(store.getState());
          $('#hide-planned')?.focus();
        },
      }),
      'Hide courses already in my plan',
    ),
  );

  const shown = ui.filter === 'all' ? matches : matches.filter((c) => kindOf.get(c.code) === ui.filter);
  const groups = ORDER.map((k) => ({ kind: k, courses: shown.filter((c) => kindOf.get(c.code) === k).sort((a, b) => a.code.localeCompare(b.code)) })).filter((g) => g.courses.length > 0);
  const clear = () => {
    ui.query = '';
    ui.filter = 'all';
    ui.hidePlanned = false;
    $('#query').value = '';
    draw(store.getState());
  };
  render(
    $('#results'),
    groups.length === 0
      ? h(
          'div',
          { class: 'no-match' },
          h('p', {}, ui.query ? `No courses match “${ui.query}”.` : 'No courses to show.'),
          h('p', { class: 'small muted mt-2' }, 'Try a course code like ACCT 23020, or part of a title.'),
          button({ variant: 'secondary', label: 'Clear search', class: 'mt-4', onClick: clear }),
        )
      : groups.map((g) =>
          h(
            'section',
            { 'aria-labelledby': `grp-${g.kind}` },
            h('div', { class: 'group-head' }, h('span', { class: 'group-dot', dataset: { kind: g.kind }, 'aria-hidden': 'true' }), h('h2', { id: `grp-${g.kind}` }, FILTER_LABEL[g.kind]), h('span', { class: 'small muted' }, g.courses.length)),
            h('ul', { class: 'course-grid' }, g.courses.map((c) => courseCard(c, g.kind, d, targetSem))),
          ),
        ),
  );
}

const initial = startPage({ role: 'student', title: 'Course library', needsPlan: true });
if (initial) {
  draw(initial);
  store.subscribe((s) => keepFocus(() => draw(s)));
  let timer;
  $('#query').addEventListener('input', (e) => {
    ui.query = e.target.value;
    clearTimeout(timer);
    timer = setTimeout(() => draw(store.getState()), 120);
  });
}
