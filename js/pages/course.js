/* Course detail (course.html?code=MKTG-35030): prerequisites with the student's status, Kent's flags, what it unlocks, and adding it to a semester. */
import { store } from '../store.js';
import { meetsMinimum } from '../domain/grades.js';
import { creditsBefore, STANDING_CREDITS, describeItem } from '../domain/prereqs.js';
import { courseWarnings } from '../domain/routeCheck.js';
import { minGradeFor, needsRetake } from '../domain/progress.js';
import { plannableSemesters, recordFor } from '../domain/planOps.js';
import { termLabel } from '../domain/terms.js';
import { gpa } from '../domain/grades.js';
import { MAJORS } from '../data/majors.js';
import { codeFromSlug, coursePath, plural } from '../lib/format.js';
import { $, button, h, keepFocus, render } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { CATEGORY_LABELS, pill } from '../ui/parts.js';
import { setPageTitle, startPage } from '../ui/shell.js';
import { categoryOf, courseFlags, openUpdateStatus, planData, SCHEDULE_NOTE, subjectName, termOfRecord } from './student-common.js';
import { addOrAsk, openAskAdvisor } from './suggestion-ui.js';

const code = codeFromSlug(new URLSearchParams(location.search).get('code') ?? '');
let chosenSemester = null;

const TONE_ICON = { green: 'circle-check', blue: 'clock', yellow: 'circle-alert', coral: 'circle-alert', muted: 'circle-dashed' };
const TONE_ORDER = ['green', 'blue', 'yellow', 'coral', 'muted'];
const majorNames = (ids) => ids.map((id) => MAJORS.find((m) => m.id === id)?.name ?? id).join(' or ');

function itemState(d, item) {
  const r = recordFor(d.plan, item.code);
  if (!r) return { label: 'Not in your plan yet', tone: 'muted' };
  const t = termOfRecord(d.plan, r);
  if (r.status === 'completed') {
    if (r.grade === 'Unknown' && item.minGrade) return { label: 'Completed · add your grade', tone: 'yellow' };
    if (!r.grade || r.grade === 'Unknown' || meetsMinimum(r.grade, item.minGrade)) return { label: `Completed${r.grade && r.grade !== 'Unknown' ? ` · ${r.grade}` : ''}`, tone: 'green' };
    return { label: `Completed with a ${r.grade}, below the required ${item.minGrade}`, tone: 'yellow' };
  }
  if (r.status === 'in-progress') return { label: 'In progress', tone: 'blue' };
  return { label: `Planned · ${t ? termLabel(t) : ''}`, tone: 'blue' };
}

function stateRow(what, state) {
  return h('li', {}, h('span', { class: 'prereq-what' }, what), h('span', { class: 'prereq-state', dataset: { tone: state.tone } }, icon(TONE_ICON[state.tone], 'icon-sm'), state.label));
}

function prereqSection(course, d, semesterId) {
  const p = course.prereq ?? {};
  const rows = (p.courses ?? []).map((group) => {
    const best = group.map((item) => itemState(d, item)).sort((a, b) => TONE_ORDER.indexOf(a.tone) - TONE_ORDER.indexOf(b.tone))[0];
    const what = group.flatMap((item, j) => [j > 0 && h('span', { class: 'or' }, ' or '), h('a', { href: coursePath(item.code) }, describeItem(item))]);
    return stateRow(what, best);
  });
  if (p.standing) {
    const need = STANDING_CREDITS[p.standing];
    const have = semesterId ? creditsBefore(d.plan, semesterId, d.catalog) : d.summary.completed;
    rows.push(stateRow(`${p.standing[0].toUpperCase()}${p.standing.slice(1)} standing (${need}+ credits)`, have >= need ? { label: `You’ll have ${have} credits by then`, tone: 'green' } : { label: `You’ll have ${have} credits by then`, tone: 'yellow' }));
  }
  if (p.majors) {
    const ok = p.majors.includes(d.plan.majorId);
    rows.push(stateRow(`${majorNames(p.majors)} ${p.orMinor ? 'majors and minors' : 'majors'} only`, ok ? { label: 'Matches your major', tone: 'green' } : { label: p.orMinor ? 'Not your major (a minor also qualifies)' : 'Not your major', tone: 'coral' }));
  }
  if (p.notMajors) {
    const blocked = p.notMajors.includes(d.plan.majorId);
    rows.push(stateRow(`Not open to ${majorNames(p.notMajors)} majors`, blocked ? { label: 'Closed to your major', tone: 'coral' } : { label: 'Open to your major', tone: 'green' }));
  }
  if (p.minGpa) {
    const graded = d.plan.records.filter((r) => r.status === 'completed').map((r) => ({ grade: r.grade, credits: d.catalog.find((c) => c.code === r.code)?.credits ?? 3 }));
    const current = gpa(graded);
    rows.push(stateRow(`A ${p.minGpa.toFixed(3)} overall GPA`, current === null ? { label: 'Add grades to check', tone: 'muted' } : current >= p.minGpa ? { label: `Yours is ${current.toFixed(2)}`, tone: 'green' } : { label: `Yours is ${current.toFixed(2)}`, tone: 'yellow' }));
  }
  if (p.approval) rows.push(stateRow('Special approval from the department', { label: 'Ask the department', tone: 'muted' }));
  return h(
    'section',
    { 'aria-labelledby': 'pre-h' },
    h('h2', { id: 'pre-h' }, 'Prerequisites'),
    rows.length ? h('ul', { class: 'prereq-list' }, rows) : h('p', { class: 'muted mt-2', style: { fontSize: '15px' } }, 'None. You can take this course whenever Kent offers it.'),
  );
}

function draw(state) {
  if (!state.plan) return;
  const d = planData(state);
  const course = d.catalog.find((c) => c.code === code);
  const box = $('#course');
  if (!course) {
    setPageTitle('Course not found');
    render(
      box,
      h(
        'div',
        { class: 'course-missing' },
        h('p', { class: 'eyebrow' }, 'Course library'),
        h('h1', {}, 'We couldn’t find that course.'),
        h('p', { class: 'muted mt-3' }, code ? `“${code}” isn’t in PATHWAY’s catalog. Check the code, or browse the library.` : 'No course code was given. Browse the library to find one.'),
        button({ href: 'courses.html', label: 'Back to the course library', class: 'mt-6' }),
      ),
    );
    return;
  }
  setPageTitle(course.code);

  const today = new Date();
  const kind = categoryOf(course.code, d.major, d.catalog);
  const meta = CATEGORY_LABELS[kind];
  const record = recordFor(d.plan, course.code);
  const minGrade = minGradeFor(d.major, course.code, d.catalog);
  const retake = record ? needsRetake(record, minGrade) : false;
  const recordTerm = termOfRecord(d.plan, record);
  const semesters = plannableSemesters(d.plan, today);
  if (!chosenSemester || !semesters.some((s) => s.id === chosenSemester)) chosenSemester = state.targetSemesterId && semesters.some((s) => s.id === state.targetSemesterId) ? state.targetSemesterId : semesters[0]?.id ?? null;
  const chosen = semesters.find((s) => s.id === chosenSemester);
  const checkSem = record?.status === 'planned' ? record.semesterId : chosenSemester;
  const warnings = checkSem && (!record || record.status === 'planned') ? courseWarnings(course, d.plan, checkSem, d.catalog).filter((w) => w.kind !== 'hidden') : [];
  const unlocks = d.catalog.filter((c) => c.visible && (c.prereq?.courses ?? []).some((g) => g.some((i) => i.code === course.code)));
  const flags = courseFlags(course);
  const statusLabel = record
    ? record.status === 'completed'
      ? `Completed${record.grade && record.grade !== 'Unknown' ? ` · ${record.grade}` : ''}`
      : record.status === 'in-progress'
        ? 'In progress'
        : `Planned · ${recordTerm ? termLabel(recordTerm) : ''}`
    : 'Not planned';

  const article = h(
    'article',
    { class: 'course-article' },
    h(
      'header',
      { class: 'course-band', dataset: { kind } },
      h('div', { class: 'ring-deco', 'aria-hidden': 'true' }),
      h('p', {}, `${meta.label}${kind === 'major' || kind === 'major-elective' ? ` · ${d.major.name} ${d.major.degree}` : ''}`),
      h('h1', {}, course.title),
      h('div', { class: 'band-tags' }, h('span', {}, course.code), h('span', {}, plural(course.credits, 'credit')), h('span', {}, subjectName(course.code))),
    ),
    h(
      'div',
      { class: 'course-body' },
      prereqSection(course, d, checkSem),
      minGrade && h('p', { class: 'note-line', style: { fontSize: '14px', marginTop: '12px' } }, icon('info', 'icon-sm is-info-icon'), h('span', {}, 'Earn at least a ', h('strong', { style: { color: 'var(--ink)' } }, minGrade), ` for this course to count toward your ${d.major.name} degree.`)),
      h(
        'section',
        { 'aria-labelledby': 'about-h' },
        h('h2', { id: 'about-h' }, 'In Kent’s catalog'),
        flags.length ? h('ul', { class: 'flag-list' }, flags.map((f) => h('li', {}, f))) : h('p', { class: 'muted mt-2' }, 'No Kent Core, writing-intensive or experiential-learning designation.'),
        h('p', { class: 'note-line mt-3', style: { fontSize: '14px' } }, icon('calendar-days', 'icon-sm is-info-icon'), h('span', {}, SCHEDULE_NOTE)),
      ),
      !course.visible && h('div', { class: 'edge-note is-problem' }, h('p', {}, 'No longer offered'), h('p', {}, 'This course was withdrawn from the catalog. It stays in plans that already include it, but it can’t be added again.')),
      warnings.length > 0 &&
        chosen &&
        h('div', { class: 'edge-note' }, h('p', {}, record?.status === 'planned' ? `In ${termLabel(recordTerm)}` : `If you add it to ${termLabel(chosen.term)}`), h('ul', {}, warnings.map((w) => h('li', {}, w.message)))),
      unlocks.length > 0 &&
        h(
          'section',
          { 'aria-labelledby': 'unlock-h' },
          h('h2', { id: 'unlock-h' }, 'Unlocks'),
          h('p', { class: 'small muted mt-1' }, `Finishing ${course.code} opens the door to:`),
          h('ul', { class: 'unlock-list' }, unlocks.map((u) => h('li', {}, h('a', { href: coursePath(u.code), title: u.title }, u.code)))),
        ),
    ),
  );

  const facts = h(
    'dl',
    { class: 'facts' },
    [
      ['Credit hours', String(course.credits)],
      ['When it’s offered', 'See Kent’s schedule'],
      ['Minimum grade', minGrade ?? 'None for your major'],
    ].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))),
    h('div', {}, h('dt', {}, 'Your status'), h('dd', {}, record ? pill(record.status, statusLabel) : pill('not-planned'))),
  );

  let actions;
  if (record && !retake) {
    actions = h(
      'div',
      { class: 'side-actions' },
      button({ variant: 'secondary', full: true, icon: 'pencil', label: 'Update status', onClick: () => openUpdateStatus(course.code) }),
      button({ variant: 'quiet', full: true, iconRight: 'arrow-right', label: 'View my plan', href: 'plan.html' }),
    );
  } else {
    actions = h(
      'div',
      { class: 'side-actions' },
      retake && h('p', { class: 'callout callout-warn' }, `Your ${record.grade} doesn’t count toward your degree${minGrade ? ` (you need a ${minGrade} or better)` : ''}. Plan a retake to earn the credit. Kent allows up to three attempts and counts the highest grade.`),
      !course.visible
        ? null
        : semesters.length
          ? [
              h('label', { for: 'add-sem', class: 'field-label', style: { display: 'block' } }, 'Add to semester'),
              h(
                'select',
                {
                  id: 'add-sem',
                  class: 'select',
                  onChange: (e) => {
                    chosenSemester = e.target.value;
                    keepFocus(() => draw(store.getState()));
                  },
                },
                semesters.map((s) => h('option', { value: s.id, selected: s.id === chosenSemester }, termLabel(s.term))),
              ),
              button({
                variant: 'accent',
                full: true,
                icon: 'plus',
                label: `${retake ? 'Retake in' : 'Add to'} ${chosen ? termLabel(chosen.term) : 'semester'}`,
                disabled: !chosen,
                onClick: () => addOrAsk(course.code, chosen.id),
              }),
              button({ variant: 'ghost', full: true, label: 'Trouble adding it? Ask your advisor', disabled: !chosen, onClick: () => openAskAdvisor(course.code, chosen.id) }),
            ]
          : h('p', { class: 'callout callout-warn' }, 'Add an upcoming semester in My plan to schedule this course.'),
      button({ variant: 'secondary', full: true, label: 'Record progress', onClick: () => openUpdateStatus(course.code) }),
    );
  }

  render(
    box,
    h(
      'div',
      { class: 'course-layout' },
      article,
      h('aside', {}, h('section', { class: 'card card-pad', 'aria-labelledby': 'side-h' }, h('h2', { id: 'side-h', class: 'card-title-sm' }, 'Make it part of your route'), facts, actions)),
    ),
  );
}

const initial = startPage({ role: 'student', title: code || 'Course', needsPlan: true });
if (initial) {
  draw(initial);
  store.subscribe((s) => keepFocus(() => draw(s)));
}
