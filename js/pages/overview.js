/* Overview: earned progress, where the student is headed, requirements at a glance, course lists and the major comparison. */
import { reviewIsStale, store } from '../store.js';
import { MAJORS } from '../data/majors.js';
import { compareMajor } from '../domain/carryOver.js';
import { DEGREE_CREDITS, findCourse, UPPER_NEEDED } from '../domain/progress.js';
import { compareTerms, parseTermId, termLabel } from '../domain/terms.js';
import { firstName, plural } from '../lib/format.js';
import { $, button, h, keepFocus, render } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { confirmDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { pill, progressBar, progressRing, statTile } from '../ui/parts.js';
import { startPage } from '../ui/shell.js';
import { categoryOf, collapsible, courseRow, openGoals, openUpdateStatus, planData, requirementCredits, termOfRecord } from './student-common.js';
import { graduationGoal } from '../domain/goals.js';
import { suggestionsIn } from '../domain/suggestions.js';

const GLANCE = [
  { ids: ['university'], label: 'University requirements', tone: 'green' },
  { ids: ['kcore-total'], label: 'Kent Core', tone: 'blue' },
  { ids: ['business', 'math-elective'], label: 'Business foundation', tone: 'indigo' },
  { ids: ['major', 'major-electives', 'allied-elective'], label: 'Major', tone: 'teal' },
];

let selectedMajor = null;

function graduationText(d) {
  if (!d.graduation.term) return { value: 'Not yet', hint: 'Add courses to estimate it' };
  return d.graduation.projected ? { value: termLabel(d.graduation.term), hint: 'Projected at 15 credits a term' } : { value: termLabel(d.graduation.term), hint: 'Your plan covers every requirement' };
}

function drawEarned(d) {
  const s = d.summary;
  const grad = graduationText(d);
  $('#earned-line').textContent = `${s.completed} of ${DEGREE_CREDITS} credits completed toward your ${d.major.name} ${d.major.degree}`;
  $('#earned-pct').textContent = `${s.earnedPct}%`;
  render(
    $('#earned-bar'),
    progressBar({
      size: 'lg',
      label: 'Earned degree progress',
      max: DEGREE_CREDITS,
      valueText: `${s.completed} of ${DEGREE_CREDITS} credits completed, ${s.inProgress} in progress`,
      segments: [
        { value: s.completed, tone: 'indigo' },
        { value: s.inProgress, tone: 'yellow' },
      ],
    }),
  );
  render(
    $('#earned-legend'),
    h('li', {}, h('span', {}, h('i', { style: { background: 'var(--indigo)' } }), `Completed · ${s.completed} cr`)),
    h('li', {}, h('span', {}, h('i', { style: { background: 'var(--yellow)' } }), `In progress · ${s.inProgress} cr`)),
    h('li', {}, h('span', {}, h('i', { style: { background: 'var(--lavender)', boxShadow: 'inset 0 0 0 1px var(--line)' } }), `Still needed · ${Math.max(0, s.remaining - s.inProgress)} cr`)),
  );
  const completedCourses = d.plan.records.filter((r) => r.status === 'completed').length;
  render(
    $('#stats'),
    statTile({ label: 'Credits completed', value: s.completed, tone: 'indigo' }),
    statTile({ label: 'Credits in progress', value: s.inProgress, tone: 'yellow' }),
    statTile({ label: 'Credits remaining', value: s.remaining, tone: 'blue' }),
    statTile({ label: 'Upper-division', value: `${s.upper.completed} / ${UPPER_NEEDED}`, hint: 'Courses numbered 30000 and up', tone: 'teal' }),
    statTile({ label: 'Courses completed', value: completedCourses, tone: 'green' }),
    statTile({ label: 'Courses remaining', value: `≈ ${s.coursesRemaining}`, hint: 'At 3 credits each', tone: 'teal' }),
    statTile({ label: 'GPA', value: s.gpa === null ? '—' : s.gpa.toFixed(2), hint: s.gpa === null ? 'Add grades to see it' : s.gpa < 2 ? 'Kent requires a 2.00 to graduate' : 'From recorded grades', tone: s.gpa !== null && s.gpa < 2 ? 'coral' : 'indigo' }),
    statTile({ label: 'Est. graduation', value: h('span', { style: { fontSize: '22px' } }, grad.value), hint: grad.hint, tone: 'indigo' }),
  );
}

function drawGoals(d) {
  const goals = d.plan.goals ?? {};
  const g = graduationGoal(d.plan, d.major, d.catalog);
  const has = goals.targetTerm || goals.minor;
  render(
    $('#goals'),
    h(
      'div',
      { class: 'goals-head' },
      h('span', { class: 'tile-icon' }, icon('target', 'icon-lg')),
      h('div', { class: 'grow' }, h('h2', { id: 'goals-h', class: 'card-title' }, 'Your goals'), !has && h('p', { class: 'small muted mt-1' }, 'Set a target graduation term and a minor or second interest. Your advisor sees them on your roadmap.')),
      button({ variant: has ? 'quiet' : 'secondary', size: 'sm', icon: has ? 'pencil' : 'plus', label: has ? 'Edit goals' : 'Set your goals', onClick: openGoals }),
    ),
    has &&
      h(
        'dl',
        { class: 'goal-list' },
        h(
          'div',
          {},
          h('dt', {}, 'Target graduation'),
          h('dd', {}, goals.targetTerm ? termLabel(parseTermId(goals.targetTerm)) : 'Not set', g.status === 'late' && pill('changes-requested', 'Behind'), g.status === 'on-track' && pill('approved', 'On track')),
        ),
        h('div', {}, h('dt', {}, 'Minor or second interest'), h('dd', {}, goals.minor ?? 'Not set')),
      ),
    (g.status === 'late' || g.status === 'on-track') &&
      h(
        'p',
        { class: `callout ${g.status === 'late' ? 'callout-warn' : 'callout-ok'} mt-4` },
        icon(g.status === 'late' ? 'triangle-alert' : 'circle-check', 'icon-sm'),
        h('span', {}, g.message.replace(/^The plan/, 'Your plan').replace('the ', 'your '), g.status === 'late' && ' Try a heavier load in Generate route, a summer term, or talk with your advisor.'),
      ),
  );
}

function drawDestination(d) {
  const s = d.summary;
  const mapped = s.completed + s.inProgress + s.planned;
  const semesters = d.plan.semesters.filter((x) => d.plan.records.some((r) => r.semesterId === x.id)).length;
  $('#major-name').textContent = `${d.major.name} ${d.major.degree}`;
  $('#where-line').textContent = [
    mapped === 0 ? 'Nothing is mapped yet. Open your plan to start building your route.' : `${Math.min(mapped, DEGREE_CREDITS)} of ${DEGREE_CREDITS} credits mapped across ${plural(semesters, 'semester')}.`,
    d.graduation.term ? (d.graduation.projected ? `On track to graduate around ${termLabel(d.graduation.term)}.` : `Graduating in ${termLabel(d.graduation.term)}.`) : '',
  ]
    .filter(Boolean)
    .join(' ');
  render($('#mapped-ring'), progressRing({ value: s.mappedPct, label: 'mapped', dark: true, tone: 'yellow', size: 128, stroke: 11 }));
}

function drawGlance(d) {
  const rows = GLANCE.map((g) => {
    const reqs = d.requirements.filter((r) => g.ids.includes(r.req.id));
    if (!reqs.length) return null;
    const totals = reqs.reduce(
      (t, r) => {
        const c = requirementCredits(r);
        return { done: t.done + c.completed, inProgress: t.inProgress + c.inProgress, needed: t.needed + r.needed };
      },
      { done: 0, inProgress: 0, needed: 0 },
    );
    return { ...g, ...totals };
  }).filter(Boolean);
  const s = d.summary;
  rows.push({ label: 'Upper-division credits', tone: 'teal', done: s.upper.completed, inProgress: 0, needed: UPPER_NEEDED });
  render(
    $('#glance'),
    rows.map((r) =>
      h(
        'li',
        {},
        h('div', { class: 'glance-label' }, h('span', {}, r.label), h('span', {}, `${Math.min(r.done, r.needed)} / ${r.needed} cr`)),
        progressBar({
          size: 'sm',
          label: `${r.label}: ${Math.min(r.done, r.needed)} of ${r.needed} credits completed`,
          max: r.needed,
          segments: [
            { value: Math.min(r.done, r.needed), tone: r.tone },
            { value: r.inProgress, tone: 'yellow' },
          ],
        }),
      ),
    ),
  );
  const issues = d.warnings.length;
  const stale = reviewIsStale(d.plan, d.review);
  render(
    $('#glance-foot'),
    h(
      'p',
      {},
      icon(issues ? 'triangle-alert' : 'circle-check', `icon-sm ${issues ? 'is-warn' : 'is-ok'}`),
      issues ? h('a', { href: 'plan.html' }, `${plural(issues, 'route check')} to review`) : h('span', { style: { fontWeight: 600 } }, 'Route check: all clear'),
    ),
    h('p', { class: 'muted' }, 'Advisor review ', pill(stale ? 'stale' : d.review.status)),
  );
}

function drawCourseLists(d) {
  const inProgress = d.plan.records.filter((r) => r.status === 'in-progress');
  const completed = d.plan.records
    .filter((r) => r.status === 'completed')
    .sort((a, b) => {
      const ta = termOfRecord(d.plan, a);
      const tb = termOfRecord(d.plan, b);
      return ta && tb ? compareTerms(tb, ta) : 0;
    });
  const credits = (list) => list.reduce((s, r) => s + findCourse(d.catalog, r.code).credits, 0);
  const edit = (code) => button({ variant: 'quiet', size: 'sm', icon: 'pencil', label: 'Edit', 'aria-label': `Edit ${code}`, onClick: () => openUpdateStatus(code) });
  const add = () => button({ variant: 'secondary', size: 'sm', icon: 'plus', label: 'Add course', href: 'courses.html' });
  const termText = (r) => {
    const t = termOfRecord(d.plan, r);
    return t ? termLabel(t) : 'Term unknown';
  };
  render(
    $('#course-lists'),
    collapsible({
      eyebrow: 'Where you are',
      title: 'In-progress courses',
      meta: `${plural(inProgress.length, 'course')} · ${credits(inProgress)} cr`,
      actions: add(),
      body: inProgress.length
        ? h(
            'ul',
            { class: 'divided' },
            inProgress.map((r) => {
              const c = findCourse(d.catalog, r.code);
              return courseRow({ course: c, kind: categoryOf(r.code, d.major, d.catalog), meta: `${plural(c.credits, 'credit')} · ${termText(r)}`, action: edit(r.code) });
            }),
          )
        : h('p', { class: 'small muted' }, 'Nothing in progress. Use ', h('strong', { style: { color: 'var(--ink)' } }, 'Record progress'), ' in the course library to add a course you’re taking now.'),
    }),
    collapsible({
      eyebrow: 'Where you’ve been',
      title: 'Completed courses',
      meta: `${plural(completed.length, 'course')} · ${credits(completed.filter((r) => r.grade !== 'F'))} cr`,
      actions: add(),
      body: completed.length
        ? h(
            'ul',
            { class: 'divided' },
            completed.map((r) => {
              const c = findCourse(d.catalog, r.code);
              const grade = r.grade ? `Grade ${r.grade === 'Unknown' ? 'unknown' : r.grade}` : 'No grade recorded';
              return courseRow({
                course: c,
                kind: categoryOf(r.code, d.major, d.catalog),
                meta: [`${plural(c.credits, 'credit')} · ${termText(r)} · ${grade}`, r.grade === 'F' && h('span', { class: 'is-bad' }, ' · no credit')],
                action: edit(r.code),
              });
            }),
          )
        : h('p', { class: 'small muted' }, 'No completed courses yet. They’ll appear here as you finish them.'),
    }),
  );
}

function drawCarry(d) {
  const others = MAJORS.filter((m) => m.id !== d.major.id);
  const comparisons = others.map((m) => compareMajor(d.plan, d.major, m, d.catalog));
  if (!comparisons.some((c) => c.major.id === selectedMajor)) selectedMajor = comparisons[0].major.id;
  const idx = comparisons.findIndex((c) => c.major.id === selectedMajor);
  const active = comparisons[idx];

  const tabs = comparisons.map((c, i) =>
    h(
      'button',
      {
        type: 'button',
        role: 'tab',
        class: 'major-tab',
        id: `tab-${c.major.id}`,
        'aria-selected': String(i === idx),
        'aria-controls': 'carry-panel',
        tabindex: i === idx ? 0 : -1,
        onClick: () => {
          selectedMajor = c.major.id;
          drawCarry(planData(store.getState()));
        },
      },
      h('span', {}, c.major.name),
      h('span', {}, `${c.requirementPct}%`),
    ),
  );
  const tablist = $('#major-tabs');
  render(tablist, tabs);
  tablist.onkeydown = (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + comparisons.length) % comparisons.length;
    selectedMajor = comparisons[next].major.id;
    drawCarry(planData(store.getState()));
    $(`#tab-${selectedMajor}`).focus();
  };

  const diff = active.openCredits - active.openCreditsNow;
  const chips = (courses, tone, empty) => (courses.length ? h('ul', { class: `code-chips is-${tone}` }, courses.map((c) => h('li', { title: c.title }, c.code))) : h('p', { class: 'small muted' }, empty));
  const panel = $('#carry-panel');
  panel.setAttribute('aria-labelledby', `tab-${active.major.id}`);
  render(
    panel,
    h(
      'div',
      { class: 'carry-score' },
      h('p', { class: 'big', style: { marginTop: 0 } }, `${active.requirementPct}%`),
      h('p', {}, `of requirements met if you switch (${active.requirementPctNow}% in ${d.major.name} now)`),
      h('p', { class: 'left' }, h('strong', {}, active.openCredits), ' required credits left', h('span', {}, diff === 0 ? 'Same as now' : diff > 0 ? `${diff} more than now` : `${-diff} fewer than now`)),
    ),
    h(
      'div',
      { class: 'carry-lists' },
      h('div', {}, h('h3', {}, `Carries over · ${active.carried.length}`), chips(active.carried, 'green', 'You haven’t finished any courses yet, so nothing carries over.')),
      h('div', {}, h('h3', {}, `Counts only as a general elective · ${active.reclassified.length}`), chips(active.reclassified, 'yellow', `None of your ${d.major.name} courses would be downgraded.`)),
      h('div', {}, h('h3', {}, `New required courses to add · ${active.newRequirements.length}`), chips(active.newRequirements, 'blue', `You’ve already covered ${active.major.name}’s required courses.`)),
      h(
        'div',
        { class: 'row', style: { paddingTop: '4px' } },
        button({
          label: `Switch to ${active.major.name}`,
          onClick: async () => {
            const ok = await confirmDialog({
              title: `Switch your major to ${active.major.name}?`,
              description: 'Every course stays in your plan. Planned courses that no longer count are flagged so you can swap them. Talk to your advisor before changing majors officially.',
              confirmLabel: 'Switch major',
            });
            if (!ok) return;
            store.changeMajor(active.major.id);
            toast(`Your major is now ${active.major.name}.`);
          },
        }),
        h('p', { class: 'tiny muted' }, 'Your courses stay in your plan either way.'),
      ),
    ),
  );
}

function draw(state) {
  if (!state.plan) return;
  const d = planData(state);
  $('#first-name').textContent = firstName(d.plan.name);
  $('#intro').textContent = `Here’s where your ${d.major.name} degree stands today.`;
  const open = suggestionsIn(d.review).length;
  $('#suggestion-note').hidden = !open;
  if (open) render($('#suggestion-note'), icon('sparkles', 'icon-sm'), h('span', {}, `Your advisor suggested ${plural(open, 'change')} to your plan. `, h('a', { href: 'plan.html', class: 'text-link' }, 'Open My plan')));
  drawEarned(d);
  drawGoals(d);
  drawDestination(d);
  drawGlance(d);
  drawCourseLists(d);
  drawCarry(d);
}

const initial = startPage({ role: 'student', title: 'Overview', needsPlan: true });
if (initial) {
  draw(initial);
  store.subscribe((s) => keepFocus(() => draw(s)));
}
