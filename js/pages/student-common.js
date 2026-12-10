/*
  Pieces the student pages share: the numbers derived from a plan, course rows,
  the message thread, and the dialogs for updating, moving, submitting and
  generating a route.
*/
import { isMyComment, myAdvisor, store } from '../store.js';
import { majorById } from '../data/majors.js';
import { KENT_CORE_PICKS } from '../data/suggestions.js';
import { GRADES } from '../domain/grades.js';
import { categoryOf, estimateGraduation, evaluate, findCourse, KCORE_LABELS, minGradeFor } from '../domain/progress.js';
import { checkPlan } from '../domain/routeCheck.js';
import { generateRoute, LOADS, MAX_ROUTE_TERMS } from '../domain/generateRoute.js';
import { plannableSemesters, recordFor } from '../domain/planOps.js';
import { compareTerms, currentTerm, parseTermId, previousTerm, termId, termLabel, upcomingTerm } from '../domain/terms.js';
import { coursePath, formatDateTime, initials, plural } from '../lib/format.js';
import { MINOR_MAX, MINOR_SUGGESTIONS, targetTermOptions } from '../domain/goals.js';
import { button, h, iconButton, render, uniqueId } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { confirmDialog, openDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { chip } from '../ui/parts.js';

/** Everything the student screens derive from the saved plan. */
export function planData(state) {
  const plan = state.plan;
  const major = majorById(plan.majorId);
  const catalog = state.catalog;
  const result = evaluate(plan, major, catalog);
  return {
    plan,
    major,
    catalog,
    requirements: result.requirements,
    summary: result.summary,
    warnings: checkPlan(plan, catalog),
    graduation: estimateGraduation(plan, major, catalog),
    review: state.review,
  };
}

export const termOfRecord = (plan, record) => plan.semesters.find((s) => s.id === record?.semesterId)?.term;

/** Credits a requirement has in progress and planned, from its item list. */
export function requirementCredits(r) {
  const sum = (status) => (r.items ?? []).filter((i) => i.status === status).reduce((s, i) => s + (i.credits ?? 0), 0);
  return { completed: Math.min(r.done ?? 0, r.needed ?? 0), inProgress: sum('in-progress'), planned: sum('planned') };
}

const SUBJECTS = {
  ACCT: 'Accounting',
  ANTH: 'Anthropology',
  ARCH: 'Architecture',
  ARTH: 'Art History',
  BA: 'Business Analytics',
  BSCI: 'Biological Sciences',
  BUS: 'Business Administration',
  CHEM: 'Chemistry',
  CIS: 'Computer Information Systems',
  CLAS: 'Classics',
  COMM: 'Communication Studies',
  DAN: 'Dance',
  ECON: 'Economics',
  ENG: 'English',
  ENTR: 'Entrepreneurship',
  ESCI: 'Earth Sciences',
  FIN: 'Finance',
  GEOG: 'Geography',
  HIST: 'History',
  HRM: 'Human Resource Management',
  MATH: 'Mathematics',
  MCLS: 'Modern and Classical Languages',
  MDJ: 'Media and Journalism',
  MGMT: 'Management',
  MKTG: 'Marketing',
  MUS: 'Music',
  NUTR: 'Nutrition',
  PHIL: 'Philosophy',
  PHY: 'Physics',
  POL: 'Political Science',
  PSYC: 'Psychology',
  REL: 'Religion',
  SOC: 'Sociology',
  THEA: 'Theatre',
  UC: 'University College',
};
export const subjectName = (code) => SUBJECTS[code.split(' ')[0]] ?? code.split(' ')[0];

/** Kent's catalog flags for a course, as short labels. */
export function courseFlags(course) {
  const out = [];
  if (course.kcore) out.push(`Kent Core: ${KCORE_LABELS[course.kcore] ?? course.kcore}`);
  if (course.lab) out.push('Laboratory');
  if (course.wic) out.push('Writing-intensive');
  if (course.elr) out.push('Experiential learning');
  if (course.civic) out.push('American Civic Literacy');
  return out;
}

export const SCHEDULE_NOTE = 'Kent’s catalog doesn’t list which semesters a course runs. Check Kent’s schedule of classes before you register.';

/** One course in a list: code, category chip, title, a meta line and an optional action. */
export function courseRow({ course, kind, meta, action, link = true }) {
  return h(
    'li',
    { class: 'course-row' },
    h(
      'div',
      { class: 'grow' },
      h('div', { class: 'row', style: { '--gap': '8px' } }, link ? h('a', { href: coursePath(course.code), class: 'course-code' }, course.code) : h('span', { class: 'course-code' }, course.code), chip(kind, { short: true })),
      h('p', { class: 'course-row-title' }, course.title),
      h('p', { class: 'course-row-meta' }, meta),
    ),
    action,
  );
}

async function deleteComment(adviseeId, comment, noun) {
  const yes = await confirmDialog({ title: `Delete this ${noun}?`, description: 'It’s removed for both of you. You can’t undo this.', confirmLabel: 'Delete', danger: true });
  if (!yes) return;
  const result = store.deleteComment(adviseeId, comment.id);
  toast(result.ok ? `${noun[0].toUpperCase()}${noun.slice(1)} deleted.` : result.message, result.ok ? 'neutral' : 'warn');
}

/** The conversation between a student and their advisor. People can delete the comments they wrote. */
export function reviewThread(comments, { adviseeId, noun = 'comment', empty, onCourse, linkCourses = true } = {}) {
  if (comments.length === 0) return h('p', { class: 'small muted' }, empty);
  return h(
    'ol',
    { class: 'thread' },
    comments.map((c) =>
      h(
        'li',
        {},
        h('span', { class: `thread-avatar${c.author === 'advisor' ? ' is-advisor' : ''}`, 'aria-hidden': 'true' }, initials(c.authorName)),
        h(
          'div',
          { class: 'grow' },
          h('p', { class: 'thread-meta' }, h('strong', {}, c.authorName), h('span', {}, `${c.author === 'advisor' ? 'Advisor' : 'Student'} · ${formatDateTime(c.at)}`)),
          c.courseCode &&
            (onCourse
              ? h('button', { type: 'button', class: 'about-tag', onClick: () => onCourse(c.courseCode) }, `About ${c.courseCode}`)
              : linkCourses
                ? h('a', { href: coursePath(c.courseCode), class: 'about-tag' }, `About ${c.courseCode}`)
                : h('span', { class: 'about-tag' }, `About ${c.courseCode}`)),
          h('p', { class: 'thread-text' }, c.text),
        ),
        isMyComment(store.getState(), c) &&
          iconButton('trash-2', `Delete your ${noun} from ${formatDateTime(c.at)}`, { class: 'icon-btn-sm is-muted thread-delete', title: `Delete ${noun}`, dataset: { key: `delete-${c.id}` }, onClick: () => deleteComment(adviseeId, c, noun) }),
      ),
    ),
  );
}

/** A labelled form control. control is built with the generated id. */
export function field(label, makeControl, { hint, class: extra } = {}) {
  const id = uniqueId('field');
  const hintId = hint ? `${id}-hint` : undefined;
  return h('div', { class: ['field', extra].filter(Boolean).join(' ') }, h('label', { class: 'field-label', for: id }, label), makeControl(id, hintId), hint && h('p', { id: hintId, class: 'field-hint' }, hint));
}

export function select(id, options, value, props = {}) {
  return h(
    'select',
    { id, class: 'select', ...props },
    options.map(([v, label]) => h('option', { value: v, selected: v === value }, label)),
  );
}

/** Terms from now going back, summers included, for recording finished courses. */
export function recentTerms(today, count = 18) {
  const out = [];
  let t = currentTerm(today);
  for (let i = 0; i < count; i++) {
    out.push(t);
    t = t.season === 'Fall' ? { season: 'Summer', year: t.year } : t.season === 'Summer' ? { season: 'Spring', year: t.year } : { season: 'Fall', year: t.year - 1 };
  }
  return out;
}

/** "Update course status": completed (term and grade), in progress, planned (semester) or not planned. */
export function openUpdateStatus(code) {
  const state = store.getState();
  const plan = state.plan;
  const course = findCourse(state.catalog, code);
  const today = new Date();
  const rec = recordFor(plan, code);
  const recTerm = termOfRecord(plan, rec);
  const semesters = plannableSemesters(plan, today);
  const minGrade = minGradeFor(majorById(plan.majorId), code, state.catalog);
  const defaultTerm = rec?.status === 'completed' || rec?.status === 'in-progress' ? recTerm : previousTerm(currentTerm(today));
  const target = state.targetSemesterId;
  const defaultSem = rec?.status === 'planned' ? rec.semesterId : target && semesters.some((s) => s.id === target) ? target : semesters[0]?.id ?? '';

  let status = rec?.status ?? 'planned';
  const statusSel = field('Status', (id) =>
    select(
      id,
      [
        ['completed', 'Completed'],
        ['in-progress', 'In progress'],
        ['planned', 'Planned'],
        ['not-planned', 'Not planned'],
      ],
      status,
      { onChange: (e) => ((status = e.target.value), draw()) },
    ),
  );
  const termSel = field('Term', (id) => select(id, recentTerms(today).map((t) => [termId(t), termLabel(t)]), termId(defaultTerm ?? previousTerm(currentTerm(today)))));
  const gradeSel = field('Grade', (id, hintId) => select(id, GRADES.map((g) => [g, g]), rec?.grade ?? 'Unknown', { 'aria-describedby': hintId }), {
    hint: minGrade ? `Counts toward your degree with a ${minGrade} or better.` : 'An F earns no credit. Leave it as Unknown if you’re not sure.',
  });
  const semSel = semesters.length
    ? field('Semester', (id) => select(id, semesters.map((s) => [s.id, termLabel(s.term)]), defaultSem))
    : h('p', { class: 'callout callout-warn' }, 'Add an upcoming semester in My plan first.');
  const completedBox = h('div', { class: 'form-grid-2' }, termSel, gradeSel);
  const inProgressNote = h('p', { class: 'callout callout-plain' }, `In-progress courses go in your current term, ${termLabel(currentTerm(today))}.`);
  const removeNote = h('p', { class: 'callout callout-plain' }, `This removes ${code} from your plan and history.`);
  const body = h('div', { class: 'stack', style: { '--gap': '20px' } }, statusSel, completedBox, semSel, inProgressNote, removeNote);
  let saveBtn;

  function draw() {
    completedBox.hidden = status !== 'completed';
    semSel.hidden = status !== 'planned';
    inProgressNote.hidden = status !== 'in-progress';
    removeNote.hidden = !(status === 'not-planned' && rec);
    if (saveBtn) saveBtn.disabled = status === 'planned' && !semesters.length;
  }
  draw();

  openDialog({
    title: 'Update course status',
    description: h('span', {}, h('strong', { style: { color: 'var(--ink)' } }, course.code), ` · ${course.title}`),
    size: 'sm',
    body,
    footer: (close) => {
      saveBtn = button({
        label: 'Save',
        disabled: status === 'planned' && !semesters.length,
        onClick: () => {
          const grade = gradeSel.querySelector('select').value;
          const semesterId = semSel.querySelector?.('select')?.value;
          const result =
            status === 'completed'
              ? store.setStatus(code, { status, term: parseTermId(termSel.querySelector('select').value), grade })
              : status === 'planned'
                ? store.setStatus(code, { status, semesterId })
                : store.setStatus(code, { status });
          if (!result.ok) {
            toast(result.message, 'warn');
            return;
          }
          const words = {
            completed: `marked completed${grade === 'F' ? ' (an F earns no credit)' : ''}`,
            'in-progress': 'marked in progress',
            planned: `planned for ${termLabel(store.getState().plan.semesters.find((s) => s.id === semesterId)?.term ?? currentTerm(today))}`,
            'not-planned': 'removed from your plan',
          };
          toast(`${code} ${words[status]}.`);
          close();
        },
      });
      return [button({ variant: 'ghost', label: 'Cancel', onClick: () => close() }), saveBtn];
    },
  });
}

export function openMoveCourse(code) {
  const plan = store.getState().plan;
  const current = recordFor(plan, code)?.semesterId;
  const choices = plannableSemesters(plan, new Date()).filter((s) => s.id !== current);
  const body = choices.length
    ? field('Semester', (id) => select(id, choices.map((s) => [s.id, termLabel(s.term)]), choices[0].id))
    : h('p', { class: 'callout callout-warn' }, 'There’s no other upcoming semester yet. Add one at the bottom of your plan first.');
  openDialog({
    title: `Move ${code}`,
    description: 'Choose the semester this course should move to.',
    size: 'sm',
    body,
    footer: (close) => [
      button({ variant: 'ghost', label: 'Cancel', onClick: () => close() }),
      button({
        label: 'Move course',
        disabled: !choices.length,
        onClick: () => {
          const target = body.querySelector('select').value;
          const result = store.moveCourse(code, target);
          if (!result.ok) {
            toast(result.message, 'warn');
            return;
          }
          toast(`${code} moved to ${termLabel(choices.find((s) => s.id === target).term)}.`);
          close();
        },
      }),
    ],
  });
}

export function openSubmitReview(resubmit) {
  const note = field('Note to your advisor (optional)', (id) => h('textarea', { id, class: 'textarea', maxlength: 600, placeholder: 'Anything you’d like them to look at?' }));
  openDialog({
    title: resubmit ? 'Resubmit your plan' : 'Send your plan for review',
    description: 'Your advisor sees your whole roadmap and can comment on specific courses. You can keep editing while you wait.',
    size: 'sm',
    body: note,
    footer: (close) => [
      button({ variant: 'ghost', label: 'Cancel', onClick: () => close() }),
      button({
        label: 'Submit plan',
        onClick: () => {
          store.submitForReview(note.querySelector('textarea').value);
          toast(`Plan sent to ${myAdvisor(store.getState()).name}.`);
          close();
        },
      }),
    ],
  });
}

/** "Generate a route": settings on top, a live preview below. Nothing changes until Save. */
export function openGenerateRoute() {
  const state = store.getState();
  const plan = state.plan;
  const today = new Date();
  const starts = plannableSemesters(plan, today).map((s) => s.term);
  if (!starts.length) starts.push(upcomingTerm(today));
  const settings = { load: 'moderate', scope: plan.records.some((r) => r.status === 'planned') ? 'next' : 'degree', count: 2, start: termId(starts[0]) };
  let proposal = null;

  const loadSel = field('Course load', (id) => select(id, Object.entries(LOADS).map(([k, v]) => [k, v.label]), settings.load, { onChange: (e) => ((settings.load = e.target.value), update()) }));
  const scopeSel = field('How far to plan', (id) =>
    select(
      id,
      [
        ['next', 'Next semester only'],
        ['count', 'A number of semesters'],
        ['degree', 'Through graduation'],
      ],
      settings.scope,
      { onChange: (e) => ((settings.scope = e.target.value), update()) },
    ),
  );
  const startSel = field('Start with', (id) => select(id, starts.map((t) => [termId(t), termLabel(t)]), settings.start, { onChange: (e) => ((settings.start = e.target.value), update()) }));
  const countField = field(
    'Number of semesters',
    (id, hintId) =>
      h('input', {
        id,
        class: 'input',
        type: 'number',
        inputmode: 'numeric',
        min: 1,
        max: MAX_ROUTE_TERMS,
        value: settings.count,
        'aria-describedby': hintId,
        onInput: (e) => {
          const n = Number.parseInt(e.target.value, 10);
          settings.count = Number.isNaN(n) ? 1 : Math.max(1, Math.min(MAX_ROUTE_TERMS, n));
          update();
        },
        onBlur: (e) => (e.target.value = settings.count),
      }),
    { hint: `1 to ${MAX_ROUTE_TERMS}` },
  );
  const preview = h('section', { class: 'route-preview', 'aria-live': 'polite' });
  const body = h(
    'div',
    {},
    h('div', { class: 'form-grid-3' }, loadSel, scopeSel, startSel, countField),
    h(
      'p',
      { class: 'callout callout-info mt-4' },
      icon('info', 'icon-sm'),
      h('span', {}, 'A route is planning guidance, not registration. It follows Kent’s official roadmap for your major and assumes you pass each course with the required grade. Confirm sections and eligibility with your advisor.'),
    ),
    preview,
  );
  let saveBtn;

  function rangeText(p) {
    if (p.replaceThrough === null) return `${termLabel(p.replaceFrom)} onward`;
    return compareTerms(p.replaceFrom, p.replaceThrough) === 0 ? termLabel(p.replaceFrom) : `${termLabel(p.replaceFrom)} – ${termLabel(p.replaceThrough)}`;
  }

  function update() {
    countField.hidden = settings.scope !== 'count';
    const current = store.getState();
    proposal = generateRoute(current.plan, majorById(current.plan.majorId), current.catalog, { load: settings.load, scope: settings.scope, count: settings.count, startTerm: parseTermId(settings.start) });
    if (saveBtn) saveBtn.disabled = proposal.semesters.length === 0;
    if (proposal.semesters.length === 0) {
      preview.replaceChildren(h('p', { class: 'route-empty' }, icon(proposal.remainingAfter === 0 ? 'circle-check' : 'triangle-alert', 'icon-lg'), h('span', {}, proposal.reason)));
      return;
    }
    const p = current.plan;
    const inRange = p.records.filter((r) => {
      const t = termOfRecord(p, r);
      return r.status === 'planned' && t && compareTerms(t, proposal.replaceFrom) >= 0 && (proposal.replaceThrough === null || compareTerms(t, proposal.replaceThrough) <= 0);
    }).length;
    // render() skips the `cond && element` placeholders below; replaceChildren() would print them as "false".
    render(
      preview,
      h(
        'div',
        { class: 'spread', style: { alignItems: 'flex-end' } },
        h('div', {}, h('p', { class: 'eyebrow' }, 'Preview'), h('h3', { class: 'route-preview-title' }, `${proposal.totalCredits} proposed credits · ${plural(proposal.semesters.length, 'semester')}`)),
        h('p', { class: 'route-preview-cover' }, proposal.remainingAfter === 0 ? 'Covers every remaining requirement' : `${proposal.remainingAfter} credits still to plan after this`),
      ),
      h('p', { class: 'tiny muted mt-1' }, `Replaces planned courses in ${rangeText(proposal)}${inRange > 0 ? ` (${plural(inRange, 'course')} you planned there today)` : ''}. Completed and in-progress courses never change.`),
      h(
        'ol',
        { class: 'route-terms' },
        proposal.semesters.map((s) => {
          const sid = termId(s.term);
          const warns = proposal.warnings.filter((w) => w.semesterId === sid);
          return h(
            'li',
            {},
            h('div', { class: 'spread' }, h('p', { class: 'route-term-name' }, termLabel(s.term)), h('p', { class: `route-term-credits${s.credits > LOADS[settings.load].max ? ' is-over' : ''}` }, `${s.credits} cr`)),
            h(
              'ul',
              { class: 'route-codes', 'aria-label': `${termLabel(s.term)} courses` },
              s.courses.map((code) => h('li', { title: findCourse(current.catalog, code).title, class: proposal.criticalLate.includes(code) ? 'is-late' : '' }, code)),
            ),
            warns.length > 0 && h('ul', { class: 'route-warns' }, warns.map((w) => h('li', {}, icon('triangle-alert', 'icon-xs'), w.message))),
          );
        }),
      ),
      proposal.criticalLate.length > 0 &&
        h('p', { class: 'callout callout-warn mt-3' }, icon('triangle-alert', 'icon-sm'), h('span', {}, `Kent marks ${proposal.criticalLate.join(', ')} as critical: taking ${proposal.criticalLate.length === 1 ? 'it' : 'them'} later than the roadmap suggests can delay graduation. Ask your advisor.`)),
      proposal.retakes.length > 0 && h('p', { class: 'tiny muted mt-3' }, `Includes ${plural(proposal.retakes.length, 'retake')} of a course that didn’t earn credit: ${proposal.retakes.join(', ')}.`),
      proposal.unplaced.length > 0 &&
        h('p', { class: 'tiny muted mt-3' }, `${plural(proposal.unplaced.length, 'course')} didn’t fit in this range: ${proposal.unplaced.slice(0, 6).join(', ')}${proposal.unplaced.length > 6 ? '…' : ''}. Plan further ahead or add them by hand.`),
    );
  }

  openDialog({
    title: 'Generate a route',
    description: 'PATHWAY drafts a semester-by-semester route from Kent’s roadmap for your major, your requirements and your progress. Nothing changes until you save.',
    size: 'lg',
    body,
    footer: (close) => {
      saveBtn = button({
        label: 'Save route',
        icon: 'sparkles',
        onClick: () => {
          if (!proposal || proposal.semesters.length === 0) return;
          store.applyRoute(proposal);
          const courses = proposal.semesters.reduce((s, x) => s + x.courses.length, 0);
          toast(`Route saved: ${plural(courses, 'course')} across ${plural(proposal.semesters.length, 'semester')}.`);
          close();
        },
      });
      return [button({ variant: 'ghost', label: 'Cancel', onClick: () => close() }), saveBtn];
    },
  });
  update();
}

/** A card with a heading button that shows and hides its body. */
export function collapsible({ title, eyebrow, meta, actions, body, open = true }) {
  const id = uniqueId('collapse');
  const section = h('section', { class: 'card collapsible', 'aria-labelledby': `${id}-title` });
  const content = h('div', { id, class: 'collapsible-body' }, body);
  const toggle = h(
    'button',
    { type: 'button', class: 'collapsible-toggle', 'aria-expanded': String(open), 'aria-controls': id },
    icon('chevron-down', 'icon-lg collapsible-chevron'),
    h('span', { class: 'grow' }, eyebrow && h('span', { class: 'eyebrow', style: { display: 'block', marginBottom: '4px' } }, eyebrow), h('span', { class: 'collapsible-title-row' }, h('span', { id: `${id}-title`, class: 'collapsible-title' }, title), meta && h('span', { class: 'small muted' }, meta))),
  );
  const actionBox = actions ? h('div', { class: 'row', style: { '--gap': '8px' } }, actions) : null;
  const set = (value) => {
    toggle.setAttribute('aria-expanded', String(value));
    content.hidden = !value;
    if (actionBox) actionBox.hidden = !value;
  };
  toggle.addEventListener('click', () => set(toggle.getAttribute('aria-expanded') !== 'true'));
  section.append(h('div', { class: 'collapsible-head' }, toggle, actionBox), content);
  set(open);
  return section;
}

/** Suggested Kent Core courses for a category requirement. */
export function kcoreSuggestions(req) {
  return req.attrs.flatMap((a) => KENT_CORE_PICKS[a] ?? []);
}

export { categoryOf };

/** "Your goals": target graduation term and a minor or second interest. */
export function openGoals() {
  const goals = store.getState().plan.goals ?? {};
  const terms = targetTermOptions(new Date());
  const options = [['', 'No target yet'], ...terms.map((t) => [termId(t), termLabel(t)])];
  if (goals.targetTerm && !options.some(([v]) => v === goals.targetTerm)) options.push([goals.targetTerm, termLabel(parseTermId(goals.targetTerm))]);
  const term = field('Target graduation term', (id, hintId) => select(id, options, goals.targetTerm ?? '', { 'aria-describedby': hintId }), {
    hint: 'PATHWAY lets you know if your plan runs past it.',
  });
  const minor = field(
    'Minor or second interest',
    (id, hintId) =>
      h(
        'div',
        {},
        h('input', { id, class: 'input', list: 'minor-list', maxlength: MINOR_MAX, value: goals.minor ?? '', placeholder: 'e.g. Entrepreneurship', 'aria-describedby': hintId, autocomplete: 'off' }),
        h('datalist', { id: 'minor-list' }, MINOR_SUGGESTIONS.map((m) => h('option', { value: m }))),
      ),
    { hint: 'Pick a Kent State minor from the list or type your own. Leave it empty if you’re not sure yet.' },
  );
  openDialog({
    title: 'Your goals',
    description: `Your advisor, ${myAdvisor(store.getState()).name}, sees these on your roadmap and is notified when they change.`,
    size: 'sm',
    body: h('div', { class: 'stack', style: { '--gap': '20px' } }, term, minor),
    footer: (close) => [
      button({ variant: 'ghost', label: 'Cancel', onClick: () => close() }),
      button({
        label: 'Save goals',
        onClick: () => {
          const before = JSON.stringify(store.getState().plan.goals ?? {});
          store.setGoals({ targetTerm: term.querySelector('select').value, minor: minor.querySelector('input').value });
          toast(JSON.stringify(store.getState().plan.goals ?? {}) === before ? 'No changes to save.' : 'Goals saved. Your advisor can see them.');
          close();
        },
      }),
    ],
  });
}
