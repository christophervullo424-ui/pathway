/*
  Class suggestions and requests, for both sides: what a change does to
  graduation, the advisor's class picker, and the student's "ask your advisor".
*/
import { myAdvisor, NOTE_MAX, store } from '../store.js';
import { categoryOf, DEGREE_CREDITS, findCourse } from '../domain/progress.js';
import { checkPrereqs } from '../domain/prereqs.js';
import { alreadyPlanned, comparePlans, placeCourse, previewPlan, suggestionsIn } from '../domain/suggestions.js';
import { removeCourse, semesterFor } from '../domain/planOps.js';
import { matchesQuery } from '../domain/search.js';
import { parseTermId, termLabel } from '../domain/terms.js';
import { firstName, plural } from '../lib/format.js';
import { button, h, render } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { confirmDialog, openDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { chip } from '../ui/parts.js';
import { field } from './student-common.js';

const KIND_ORDER = ['major', 'major-elective', 'business', 'kent-core', 'university', 'general-elective'];
const SHOWN = 25;

export const semesterName = (semesterId) => termLabel(parseTermId(semesterId));
const terms = (n) => (n === 1 ? 'one term' : `${n} terms`);

/** The courses a class still needs, as one phrase, or null. */
export function missingCourses(course, plan, semesterId, catalog) {
  if (!course.prereq?.courses?.length) return null;
  const at = semesterFor(plan, parseTermId(semesterId)).plan;
  const { missing } = checkPrereqs({ prereq: { courses: course.prereq.courses } }, at, semesterId, catalog);
  return missing.length ? missing.join(' and ') : null;
}

/** One line: what a change does to the graduation term. */
export function graduationLine(c) {
  if (!c.after.term) return { tone: 'same', text: 'No graduation estimate yet' };
  const to = termLabel(c.after.term);
  if (!c.before.term) return { tone: 'same', text: `Estimated graduation: ${to}` };
  if (c.shift > 0) return { tone: 'worse', text: `Graduation moves back ${terms(c.shift)}, from ${termLabel(c.before.term)} to ${to}` };
  if (c.shift < 0) return { tone: 'better', text: `Graduation moves up ${terms(-c.shift)}, from ${termLabel(c.before.term)} to ${to}` };
  if (!c.before.projected && c.after.projected) return { tone: 'worse', text: `Graduation stays ${to} only if ${c.creditsAfter < c.creditsBefore ? 'those credits are' : 'that requirement is'} made up` };
  return { tone: 'same', text: `Graduation stays ${to}` };
}

const TONE = {
  better: { icon: 'circle-check', class: 'is-better' },
  worse: { icon: 'triangle-alert', class: 'is-worse' },
  same: { icon: 'info', class: '' },
};
const effectLine = (tone, text, strong) => h('li', { class: TONE[tone].class }, icon(TONE[tone].icon, 'icon-sm'), strong ? h('strong', {}, text) : h('span', {}, text));

/** Everything a change does: graduation term, credits, requirements, new warnings and the student's goal. */
export function effectList(c) {
  const grad = graduationLine(c);
  return h(
    'ul',
    { class: 'effect-list' },
    effectLine(grad.tone, `${grad.text}.`, true),
    c.creditsAfter !== c.creditsBefore && effectLine(c.creditsAfter > c.creditsBefore ? 'better' : 'worse', `Credits mapped go from ${c.creditsBefore} to ${c.creditsAfter} of ${DEGREE_CREDITS}.`),
    c.covered.length > 0 && effectLine('better', `Finishes: ${c.covered.join(', ')}.`),
    c.covered.length === 0 && c.toward.length > 0 && effectLine('better', `Counts toward ${c.toward.join(', ')}.`),
    c.opened.length > 0 && effectLine('worse', `No longer covered: ${c.opened.join(', ')}.`),
    c.opened.length === 0 && c.away.length > 0 && effectLine('worse', `Takes credits from ${c.away.join(', ')}.`),
    c.stillOpen.length > 0 && effectLine('same', c.stillOpen.length > 4 ? `${c.stillOpen.length} requirements still need classes.` : `Still needed to graduate: ${c.stillOpen.join(', ')}.`),
    c.warnings.map((m) => effectLine('worse', m)),
    (c.goal.status === 'late' || c.goal.status === 'on-track') && effectLine(c.goal.status === 'late' ? 'worse' : 'better', c.goal.message),
  );
}

/** The plan with the advisor's open suggestions applied. */
export const suggestedPlan = ({ advisee, data }) => previewPlan(advisee.plan, suggestionsIn(advisee.review), data.major, data.catalog);

/** Confirms a suggestion: what it does, and an optional reason. Resolves to { note }, or null when cancelled. */
async function confirmSuggestion({ first, effect, example, ...dialog }) {
  const reason = field(`Tell ${first} why (optional)`, (id) => h('textarea', { id, class: 'textarea', maxlength: NOTE_MAX, placeholder: `For example: ${example}` }), { class: 'mt-4' });
  const yes = await confirmDialog({ ...dialog, size: 'md', body: [effectList(effect), reason] });
  return yes ? { note: reason.querySelector('textarea').value } : null;
}

/** The advisor picks a class to suggest for one semester. */
export function openSuggestPicker(row, semesterId) {
  const { advisee, data } = row;
  const { major, catalog } = data;
  const first = firstName(advisee.name);
  const label = semesterName(semesterId);
  const base = suggestedPlan(row);
  const taken = new Set((advisee.review.proposals ?? []).map((p) => p.code));
  const options = catalog
    .filter((c) => c.visible && !taken.has(c.code) && !alreadyPlanned(advisee.plan, c.code, major, catalog) && !alreadyPlanned(base, c.code, major, catalog))
    .map((course) => ({
      course,
      kind: categoryOf(course.code, major, catalog),
      missing: missingCourses(course, base, semesterId, catalog),
      effect: comparePlans(base, placeCourse(base, { code: course.code, semesterId }, major, catalog), major, catalog),
    }));
  // Most useful first: needed for the degree, then ready to take, then by requirement.
  const rank = (o) => (o.effect.toward.length ? 0 : 100) + (o.missing ? 50 : o.effect.warnings.length ? 20 : 0) + KIND_ORDER.indexOf(o.kind);
  options.sort((a, b) => rank(a) - rank(b) || a.course.code.localeCompare(b.course.code));

  const list = h('div', { class: 'mt-4' });
  let dialog = null;

  async function suggest(course, missing) {
    const waive = Boolean(missing);
    const answer = await confirmSuggestion({
      title: waive ? `Waive the prerequisite for ${course.code}?` : `Suggest ${course.code}?`,
      description: waive
        ? `${course.code} needs ${missing} first. As ${first}’s advisor you can waive that. ${first} still has to accept the class.`
        : `${course.title}, ${label}. ${first}’s plan doesn’t change until they accept.`,
      confirmLabel: waive ? 'Waive and suggest' : 'Suggest class',
      first,
      effect: comparePlans(base, placeCourse(base, { code: course.code, semesterId, waive }, major, catalog), major, catalog),
      example: 'This counts toward your Kent Core.',
    });
    if (!answer) return;
    const result = store.suggestChange(advisee.id, { type: 'add', code: course.code, semesterId, waive, ...answer });
    toast(result.ok ? `Suggested ${course.code} for ${label}. ${first} decides whether to add it.` : result.message, result.ok ? 'neutral' : 'warn');
    if (result.ok) dialog.close();
  }

  function optionRow({ course, kind, missing, effect }) {
    const grad = graduationLine(effect);
    const toward = effect.toward.length ? `Counts toward ${effect.toward[0]}` : effect.creditsAfter > effect.creditsBefore ? 'Elective credit' : 'Not needed for the degree';
    return h(
      'li',
      { class: 'course-row' },
      h(
        'div',
        { class: 'grow' },
        h('div', { class: 'row', style: { '--gap': '8px' } }, h('span', { class: 'course-code' }, course.code), chip(kind, { short: true }), h('span', { class: 'tiny muted' }, plural(course.credits, 'credit'))),
        h('p', { class: 'course-row-title' }, course.title),
        h('p', { class: 'course-row-meta' }, toward, ' · ', h('span', { class: `effect-text ${TONE[grad.tone].class}` }, grad.text), missing && [' · ', h('span', { class: 'is-bad' }, `Needs ${missing} first`)]),
        !missing && effect.warnings.length > 0 && h('p', { class: 'course-row-meta' }, h('span', { class: 'is-bad' }, effect.warnings[0])),
      ),
      button({ variant: 'secondary', size: 'sm', icon: 'plus', label: 'Suggest', 'aria-label': `Suggest ${course.code} for ${label}`, onClick: () => suggest(course, missing) }),
    );
  }

  function draw(query) {
    const hits = options.filter((o) => matchesQuery(o.course, query));
    render(
      list,
      hits.length === 0
        ? h('p', { class: 'small muted' }, `No courses match “${query}”. Classes already in the plan aren’t listed.`)
        : h('ul', { class: 'divided' }, hits.slice(0, SHOWN).map(optionRow)),
      hits.length > SHOWN && h('p', { class: 'tiny muted mt-3' }, `Showing ${SHOWN} of ${hits.length}. Search to narrow it down.`),
    );
  }
  draw('');

  dialog = openDialog({
    title: `Suggest a class for ${label}`,
    description: `${first}’s plan doesn’t change until they accept. Each class shows what it does to graduation.`,
    size: 'lg',
    initialFocus: 'input',
    class: 'is-picker',
    body: [
      h('div', { class: 'search' }, icon('search'), h('input', { type: 'search', class: 'input', 'aria-label': 'Search courses', placeholder: 'Search by course name or code', onInput: (e) => draw(e.target.value) })),
      list,
    ],
  });
}

/** The advisor suggests dropping a planned class, after seeing what it does. */
export async function suggestDrop(row, code) {
  const { advisee, data } = row;
  const base = suggestedPlan(row);
  const first = firstName(advisee.name);
  const answer = await confirmSuggestion({
    title: `Suggest dropping ${code}?`,
    description: `${first}’s plan doesn’t change until they accept.`,
    confirmLabel: 'Suggest drop',
    first,
    effect: comparePlans(base, removeCourse(base, code), data.major, data.catalog),
    example: 'You don’t need it for your degree.',
  });
  if (!answer) return;
  const result = store.suggestChange(advisee.id, { type: 'drop', code, ...answer });
  toast(result.ok ? `Suggested dropping ${code}. ${first} decides.` : result.message, result.ok ? 'neutral' : 'warn');
}

/** The card on the review page: what graduation looks like with every open suggestion. */
export function effectCard(row) {
  const { advisee, data } = row;
  const open = suggestionsIn(advisee.review);
  if (!open.length) return null;
  const first = firstName(advisee.name);
  return h(
    'section',
    { class: 'card card-pad', 'aria-labelledby': 'effect-h' },
    h('h2', { id: 'effect-h', class: 'card-title' }, 'Effect on graduation'),
    h('p', { class: 'small muted mt-1' }, `If ${first} accepts your ${open.length === 1 ? 'suggestion' : `${open.length} suggestions`}:`),
    effectList(comparePlans(advisee.plan, suggestedPlan(row), data.major, data.catalog)),
  );
}

/** The student's requests, with what adding each one would do. */
export function requestCard(row, requests) {
  if (!requests.length) return null;
  const { advisee, data } = row;
  const first = firstName(advisee.name);
  return h(
    'section',
    { class: 'card card-pad', 'aria-labelledby': 'requests-h' },
    h('h2', { id: 'requests-h', class: 'card-title' }, `${first} asked you to add ${requests.length === 1 ? 'a class' : `${requests.length} classes`}`),
    requests.map((p) => {
      const course = findCourse(data.catalog, p.code);
      const missing = missingCourses(course, advisee.plan, p.semesterId, data.catalog);
      const after = placeCourse(advisee.plan, { ...p, waive: Boolean(missing) }, data.major, data.catalog);
      return h(
        'div',
        { class: 'request' },
        h('p', {}, h('strong', {}, p.code), ` ${course.title}, for ${semesterName(p.semesterId)}`),
        p.note && h('q', { class: 'activity-quote' }, p.note),
        missing && h('p', { class: 'small muted mt-2' }, `PATHWAY stopped ${first} because ${p.code} needs ${missing} first. Adding it waives that.`),
        effectList(comparePlans(advisee.plan, after, data.major, data.catalog)),
        h(
          'div',
          { class: 'row mt-4', style: { '--gap': '8px' } },
          button({
            size: 'sm',
            icon: 'plus',
            label: `Add it for ${first}`,
            'aria-label': `Add ${p.code} for ${first}`,
            onClick: () => {
              const result = store.answerRequest(advisee.id, p.id, true);
              toast(result.ok ? `${p.code} added to ${first}’s ${semesterName(p.semesterId)}.` : result.message, result.ok ? 'neutral' : 'warn');
            },
          }),
          button({ variant: 'secondary', size: 'sm', label: 'Decline', 'aria-label': `Decline ${p.code}`, onClick: () => openDeclineRequest(advisee, p) }),
        ),
      );
    }),
  );
}

function openDeclineRequest(advisee, p) {
  const first = firstName(advisee.name);
  const reason = field(`Tell ${first} why (optional)`, (id) => h('textarea', { id, class: 'textarea', maxlength: 600 }));
  openDialog({
    title: `Decline ${p.code}?`,
    description: `${first} sees your answer in their messages. Their plan stays the same.`,
    size: 'sm',
    body: reason,
    footer: (close) => [
      button({ variant: 'ghost', label: 'Cancel', onClick: () => close() }),
      button({
        label: 'Decline',
        onClick: () => {
          const result = store.answerRequest(advisee.id, p.id, false, reason.querySelector('textarea').value);
          toast(result.ok ? `${first} will see that you didn’t add ${p.code}.` : result.message, result.ok ? 'neutral' : 'warn');
          close();
        },
      }),
    ],
  });
}

/** The student asks their advisor for a class. message: why PATHWAY wouldn't add it, if it didn't. */
export function openAskAdvisor(code, semesterId, message) {
  const name = myAdvisor(store.getState()).name;
  const note = field(`Note to ${name} (optional)`, (id) => h('textarea', { id, class: 'textarea', maxlength: 600, placeholder: 'For example: I took the prerequisite at another college.' }));
  openDialog({
    title: message ? `You can’t add ${code} yet` : `Ask for ${code}`,
    description: message,
    size: 'sm',
    body: [h('p', { class: 'small', style: { marginBottom: '16px' } }, `You can ask your advisor, ${name}, to add it to ${semesterName(semesterId)} for you.`), note],
    footer: (close) => [
      button({ variant: 'ghost', label: 'Cancel', onClick: () => close() }),
      button({
        icon: 'send',
        label: 'Ask my advisor',
        onClick: () => {
          const result = store.askAdvisor(code, semesterId, note.querySelector('textarea').value);
          toast(result.ok ? `Asked ${name} to add ${code}.` : result.message, result.ok ? 'neutral' : 'warn');
          close();
        },
      }),
    ],
  });
}

/** Adds a class for the student. When PATHWAY refuses and the advisor can fix it, offers to ask them. */
export function addOrAsk(code, semesterId) {
  const result = store.addCourse(code, semesterId);
  if (result.canAsk) openAskAdvisor(code, semesterId, result.message);
  else toast(result.ok ? `${code} added to ${semesterName(semesterId)}.` : result.message, result.ok ? 'neutral' : 'warn');
}
