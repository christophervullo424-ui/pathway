/* Insights: patterns across the advisor's students, filtered by major. */
import { MY_ID, store } from '../store.js';
import { MAJORS, majorById } from '../data/majors.js';
import { chosenCourseCounts, graduationGoals, inMajor, majorChangeCounts, minorCounts } from '../domain/insights.js';
import { termLabel } from '../domain/terms.js';
import { coursePath, plural } from '../lib/format.js';
import { $, h, keepFocus, render } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { chip, pill, progressBar, statTile } from '../ui/parts.js';
import { startPage } from '../ui/shell.js';
import { adviseeRows } from './advisor-common.js';

const KINDS = [
  ['all', 'All'],
  ['major-elective', 'Major electives'],
  ['kent-core', 'Kent Core'],
  ['general-elective', 'General electives'],
];
const ui = { major: 'all', kind: 'all' };
const SHOWN = 10;

const majorName = (id) => majorById(id).name;

/** A labelled bar: label on the left, count on the right, bar underneath. */
function barRow({ label, count, max, total, tone = 'indigo', extra }) {
  return h(
    'li',
    { class: 'insight-row' },
    h('div', { class: 'glance-label' }, h('span', {}, label), h('span', {}, total ? `${count} of ${total}` : plural(count, 'student'))),
    progressBar({ size: 'sm', label: `${typeof label === 'string' ? label : ''}: ${count}`, max, segments: [{ value: count, tone }] }),
    extra,
  );
}

function draw(state) {
  const all = adviseeRows(state).map((r) => ({ name: r.advisee.name, id: r.advisee.id, plan: r.advisee.plan, isMe: r.isMe }));
  const students = inMajor(all, ui.major);
  const scope = ui.major === 'all' ? 'all your advisees' : `${majorName(ui.major)} students`;

  const changes = majorChangeCounts(all, ui.major);
  const switched = new Set(all.filter((s) => (s.plan.majorChanges ?? []).some((c) => ui.major === 'all' || c.from === ui.major || c.to === ui.major)).map((s) => s.id));
  const goals = graduationGoals(students, state.catalog);
  const late = goals.filter((g) => g.goal.status === 'late');
  const minors = minorCounts(students);
  const courses = chosenCourseCounts(students, state.catalog).filter((c) => ui.kind === 'all' || c.kind === ui.kind);

  render(
    $('#stats'),
    statTile({ label: 'Students', value: students.length, hint: ui.major === 'all' ? 'All majors' : majorName(ui.major), tone: 'indigo' }),
    statTile({ label: 'Switched majors', value: switched.size, hint: ui.major === 'all' ? 'At least once' : `Into or out of ${majorName(ui.major)}`, tone: 'teal' }),
    statTile({ label: 'Minor goals set', value: students.filter((s) => s.plan.goals?.minor).length, tone: 'blue' }),
    statTile({ label: 'Behind graduation goal', value: late.length, hint: late.length ? 'Plan runs past the target' : 'Everyone with a goal is on track', tone: late.length ? 'coral' : 'green' }),
  );

  // Common major changes
  $('#changes-note').textContent = ui.major === 'all' ? 'Each arrow is one switch, from the old major to the new one.' : `Switches into and out of ${majorName(ui.major)}.`;
  const maxChange = Math.max(1, ...changes.map((c) => c.count));
  render(
    $('#changes'),
    changes.length === 0
      ? h('p', { class: 'empty mt-4' }, `No major changes among ${scope} yet.`)
      : h(
          'ul',
          { class: 'insight-list' },
          changes.map((c) =>
            barRow({
              label: h('span', { class: 'switch-label' }, majorName(c.from), icon('arrow-right', 'icon-xs'), majorName(c.to)),
              count: c.count,
              max: maxChange,
              tone: ui.major !== 'all' && c.to === ui.major ? 'green' : ui.major !== 'all' && c.from === ui.major ? 'yellow' : 'indigo',
              extra: h('p', { class: 'tiny muted' }, c.students.join(', ')),
            }),
          ),
        ),
    ui.major !== 'all' &&
      changes.length > 0 &&
      h(
        'p',
        { class: 'legend mt-3' },
        h('span', {}, h('i', { style: { background: 'var(--green)' } }), `Switched into ${majorName(ui.major)}`),
        h('span', {}, h('i', { style: { background: 'var(--yellow)' } }), `Left ${majorName(ui.major)}`),
      ),
  );

  // Graduation goals
  render(
    $('#goal-list'),
    goals.length === 0
      ? h('p', { class: 'empty mt-4' }, `None of ${scope} have set a target graduation term yet.`)
      : h(
          'ul',
          { class: 'goal-rows' },
          goals.map(({ student, goal }) =>
            h(
              'li',
              {},
              h(
                'a',
                { href: `review.html?student=${encodeURIComponent(student.id)}`, class: 'goal-row' },
                h('span', { class: 'grow' }, h('span', { class: 'goal-name' }, student.name, student.id === MY_ID && h('span', { class: 'tag-yellow' }, 'Your plan')), h('span', { class: 'tiny muted' }, `Goal ${termLabel(goal.target)} · plan finishes ${termLabel(goal.projected)}`)),
                goal.status === 'late' ? pill('changes-requested', `${plural(goal.termsLate, 'term')} late`) : pill('approved', 'On track'),
                icon('chevron-right', 'icon-sm'),
              ),
            ),
          ),
        ),
  );

  // Frequently selected courses
  render(
    $('#course-kinds'),
    KINDS.map(([key, label]) =>
      h(
        'button',
        {
          type: 'button',
          class: 'filter-pill',
          dataset: { key: `kind-${key}` },
          'aria-pressed': String(ui.kind === key),
          onClick: () => {
            ui.kind = key;
            keepFocus(() => draw(store.getState()));
          },
        },
        label,
      ),
    ),
  );
  const shown = courses.slice(0, SHOWN);
  render(
    $('#courses'),
    shown.length === 0
      ? h('p', { class: 'empty mt-4' }, `No courses like this in ${scope}’ plans yet.`)
      : [
          h(
            'ol',
            { class: 'insight-list insight-courses' },
            shown.map((c, i) =>
              h(
                'li',
                { class: 'insight-row' },
                h(
                  'div',
                  { class: 'glance-label' },
                  h('span', { class: 'course-rank' }, h('span', { class: 'rank' }, i + 1), h('a', { href: coursePath(c.code), class: 'course-code' }, c.code), h('span', { class: 'rank-title' }, c.title), chip(c.kind, { short: true })),
                  h('span', {}, `${c.count} of ${students.length}`),
                ),
                progressBar({ size: 'sm', label: `${c.code}: chosen by ${c.count} of ${students.length} students`, max: students.length, segments: [{ value: c.count, tone: c.kind === 'kent-core' ? 'blue' : 'teal' }] }),
              ),
            ),
          ),
          courses.length > SHOWN && h('p', { class: 'tiny muted mt-3' }, `Showing the ${SHOWN} most chosen of ${courses.length} courses.`),
        ],
  );

  // Minors
  const maxMinor = Math.max(1, ...minors.map((m) => m.count));
  render(
    $('#minors'),
    minors.length === 0
      ? h('p', { class: 'empty mt-4' }, `None of ${scope} have named a minor yet.`)
      : h('ul', { class: 'insight-list insight-minors' }, minors.map((m) => barRow({ label: m.minor, count: m.count, max: maxMinor, tone: 'blue' }))),
  );
}

const initial = startPage({ role: 'advisor', title: 'Insights' });
if (initial) {
  const sel = $('#major-filter');
  render(sel, h('option', { value: 'all' }, 'All majors'), MAJORS.map((m) => h('option', { value: m.id }, m.name)));
  sel.addEventListener('change', (e) => {
    ui.major = e.target.value;
    keepFocus(() => draw(store.getState()));
  });
  draw(initial);
  store.subscribe((s) => keepFocus(() => draw(s)));
}
