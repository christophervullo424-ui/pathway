/* Degree requirements: a summary card and a checklist for every requirement in the major. */
import { store } from '../store.js';
import { ECON_ELECTIVE_PICKS } from '../data/suggestions.js';
import { DEGREE_CREDITS, findCourse, UPPER_NEEDED } from '../domain/progress.js';
import { recordFor } from '../domain/planOps.js';
import { termLabel } from '../domain/terms.js';
import { coursePath } from '../lib/format.js';
import { $, h, keepFocus, render } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { chip, pill, progressBar } from '../ui/parts.js';
import { startPage } from '../ui/shell.js';
import { kcoreSuggestions, planData, requirementCredits, termOfRecord } from './student-common.js';

const TONE = { 'kent-core': 'blue', business: 'indigo', major: 'green', 'major-elective': 'teal', university: 'green', 'general-elective': 'teal' };
const reqId = (r) => `req-${r.req.id}`;

function lineStatus(item, d) {
  if (item.status === 'open') return 'Still needed';
  if (item.status === 'retake') {
    const rec = recordFor(d.plan, item.code);
    return `${rec?.grade ?? 'Grade'} is below the ${item.minGrade ?? 'passing'} minimum · retake`;
  }
  const rec = recordFor(d.plan, item.code);
  if (item.status === 'completed') return `Completed${rec?.grade && rec.grade !== 'Unknown' ? ` · ${rec.grade}` : ''}`;
  if (item.status === 'in-progress') return 'In progress';
  const t = termOfRecord(d.plan, rec);
  return `Planned · ${t ? termLabel(t) : ''}`;
}

function summaryCard(r) {
  const c = requirementCredits(r);
  const met = r.status === 'met';
  const extra = [c.inProgress ? `${c.inProgress} in progress` : '', c.planned ? `${c.planned} planned` : ''].filter(Boolean).join(' · ');
  return h(
    'li',
    {},
    h(
      'button',
      {
        type: 'button',
        class: 'req-card',
        onClick: () => {
          const el = document.getElementById(reqId(r));
          el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          el?.querySelector('h2')?.focus({ preventScroll: true });
        },
      },
      h('span', { class: 'req-card-name' }, h('span', {}, r.req.name), h('span', { class: 'group-dot', dataset: { kind: r.req.kind }, 'aria-hidden': 'true' })),
      h('span', { class: 'req-card-note' }, r.req.note),
      h('span', { class: 'req-card-count' }, `${c.completed} of ${r.needed} credits`, met && h('span', { class: 'is-met' }, '· complete')),
      progressBar({
        size: 'sm',
        label: `${r.req.name} progress`,
        max: r.needed,
        segments: [
          { value: c.completed, tone: TONE[r.req.kind] ?? 'indigo' },
          { value: c.inProgress, tone: 'yellow' },
          { value: c.planned, tone: 'white' },
        ],
      }),
      h('span', { class: 'req-card-extra' }, extra),
    ),
  );
}

/** Courses a still-open requirement could take, as links. */
function suggestions(r, d) {
  if (r.status !== 'open') return null;
  let codes = [];
  let text = '';
  if (r.req.type === 'kcore') {
    codes = kcoreSuggestions(r.req);
    text = 'Some approved Kent Core courses (Kent’s catalog lists many more):';
  } else if (r.req.type === 'choose') {
    codes = [...(r.req.from ?? []), ...(r.req.pattern ? ECON_ELECTIVE_PICKS : [])];
    text = r.req.pattern ? 'Courses that count here include:' : 'Choose from:';
  } else return null;
  codes = codes.filter((code, i) => codes.indexOf(code) === i && !recordFor(d.plan, code) && d.catalog.some((c) => c.code === code && c.visible));
  if (!codes.length) return null;
  return h('div', { class: 'suggest' }, h('p', {}, text), h('ul', { class: 'unlock-list' }, codes.map((code) => h('li', {}, h('a', { href: coursePath(code), title: findCourse(d.catalog, code).title }, code)))));
}

function checklist(r, d) {
  const c = requirementCredits(r);
  const mapped = c.completed + c.inProgress + c.planned;
  const lines = (r.items ?? []).map((item) => {
    if (!item.code || item.status === 'open' && r.req.type !== 'slots') {
      return h('li', {}, h('div', { class: 'check-line is-open' }, h('span', { class: 'status-dot', dataset: { status: 'open' }, 'aria-hidden': 'true' }), h('span', { class: 'check-line-title' }, item.label), pill('open', 'Still needed')));
    }
    const course = findCourse(d.catalog, item.code);
    const alternatives = item.options && item.options.length > 1 && item.status === 'open' ? ` (or ${item.options.filter((o) => o !== item.code).join(', ')})` : '';
    return h(
      'li',
      {},
      h(
        'a',
        { href: coursePath(item.code), class: 'check-line' },
        h('span', { class: 'status-dot', dataset: { status: item.status }, 'aria-hidden': 'true' }),
        h('span', { class: 'check-line-code' }, item.code),
        h('span', { class: 'check-line-title' }, course.title, alternatives && h('span', { class: 'tiny muted' }, alternatives), item.minGrade && h('span', { class: 'tiny muted' }, ` · ${item.minGrade} or better`)),
        h('span', { class: 'check-line-cr' }, `${course.credits} cr`),
        pill(item.status === 'open' ? 'open' : item.status, lineStatus(item, d)),
        icon('chevron-right', 'icon-sm'),
      ),
    );
  });
  const concentrations = r.req.id === 'major-electives' && d.major.concentrations;
  return h(
    'section',
    { id: reqId(r), class: 'checklist card', 'aria-label': `${r.req.name} checklist` },
    h(
      'div',
      { class: 'checklist-head' },
      h('div', { class: 'grow' }, chip(r.req.kind), h('h2', { tabindex: -1 }, r.req.name), h('p', { class: 'note' }, r.req.note)),
      h(
        'div',
        { class: 'checklist-score' },
        h('p', {}, Math.min(c.completed, r.needed), h('span', {}, ` / ${r.needed}`)),
        h('p', {}, 'credits completed'),
        mapped > c.completed && h('p', { class: 'mapped' }, `${Math.min(mapped, r.needed)} mapped`),
      ),
    ),
    lines.length > 0 && h('ul', { class: 'checklist-lines' }, lines),
    concentrations &&
      h(
        'div',
        { class: 'concentrations' },
        h('p', { class: 'muted', style: { marginBottom: '6px' } }, 'Or take the three courses of a concentration:'),
        h('ul', { class: 'muted' }, concentrations.map((x) => h('li', {}, h('strong', {}, `${x.name}: `), x.courses.join(', '), x.note ? ` (${x.note})` : ''))),
      ),
    suggestions(r, d),
    r.req.type === 'general' && h('p', { class: 'suggest' }, h('span', { class: 'tiny muted' }, 'Any course that isn’t counted elsewhere fills this requirement. Kent encourages a minor; ask your advisor which fit your major.')),
  );
}

function draw(state) {
  if (!state.plan) return;
  const d = planData(state);
  const s = d.summary;
  // The yellow dot after the title doubles as its final period.
  $('#degree-name').textContent = `${d.major.name} ${d.major.degree}`.replace(/\.$/, '');
  $('#earned-pct').textContent = `${s.earnedPct}%`;
  $('#earned-line').textContent = `${s.completed} of ${DEGREE_CREDITS} credits completed`;
  $('#upper-line').textContent = `${s.upper.completed} of ${UPPER_NEEDED} upper-division credits completed${s.upper.mapped > s.upper.completed ? ` (${Math.min(s.upper.mapped, UPPER_NEEDED)} mapped)` : ''} · ${s.requirementsMet} of ${s.requirementsTotal} requirements met`;
  $('#pathway-name').textContent = `${d.major.name} pathway`;
  const shown = d.requirements.filter((r) => r.needed);
  render($('#cards'), shown.map(summaryCard));
  render(
    $('#legend'),
    [
      ['completed', 'Completed'],
      ['in-progress', 'In progress'],
      ['planned', 'Planned'],
      ['open', 'Still needed'],
      ['retake', 'Retake needed'],
    ].map(([k, label]) => h('span', {}, h('span', { class: 'status-dot', dataset: { status: k }, 'aria-hidden': 'true' }), label)),
  );
  render($('#checklists'), shown.map((r) => checklist(r, d)));
}

const initial = startPage({ role: 'student', title: 'Degree requirements', needsPlan: true });
if (initial) {
  draw(initial);
  store.subscribe((s) => keepFocus(() => draw(s)));
}
