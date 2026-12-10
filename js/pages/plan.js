/* My plan: every semester as a card of course tiles, with route checks and the advisor review on the side. */
import { MY_ID, myAdvisor, reviewIsStale, store } from '../store.js';
import { DEGREE_CREDITS, findCourse } from '../domain/progress.js';
import { plannableSemesters, recordFor } from '../domain/planOps.js';
import { compareTerms, termLabel, upcomingTerm } from '../domain/terms.js';
import { comparePlans, previewPlan, requestsIn, suggestionsIn } from '../domain/suggestions.js';
import { coursePath, formatDate, plural } from '../lib/format.js';
import { $, button, h, keepFocus, render } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/toast.js';
import { pill, progressRing } from '../ui/parts.js';
import { startPage } from '../ui/shell.js';
import { openGenerateRoute, openMoveCourse, openSubmitReview, openUpdateStatus, planData, reviewThread } from './student-common.js';
import { isProblem, semesterCard } from './semester-card.js';
import { effectList, semesterName } from './suggestion-ui.js';

function drawSummary(d) {
  const credits = (status) => d.plan.records.filter((r) => r.status === status && !(r.status === 'completed' && r.grade === 'F')).reduce((s, r) => s + findCourse(d.catalog, r.code).credits, 0);
  const mapped = d.plan.semesters.filter((s) => d.plan.records.some((r) => r.semesterId === s.id)).length;
  render(
    $('#summary-chips'),
    [
      [credits('planned'), 'planned credits'],
      [credits('in-progress'), 'in-progress credits'],
      [credits('completed'), 'completed credits'],
      [mapped, mapped === 1 ? 'semester mapped' : 'semesters mapped'],
    ].map(([n, label]) => h('li', {}, h('strong', {}, n), label)),
    h(
      'li',
      { class: 'is-grad' },
      icon('calendar-plus', 'icon-sm'),
      d.graduation.term ? h('span', {}, `${d.graduation.projected ? 'Projected graduation' : 'Graduation'} `, h('strong', {}, termLabel(d.graduation.term))) : 'Graduation not estimated yet',
    ),
  );
}

function accept(proposals) {
  const result = store.acceptSuggestions(proposals.map((p) => p.id));
  if (!result.ok) toast(result.accepted ? `${plural(result.accepted, 'change')} made. ${result.message}` : result.message, 'warn');
  else if (proposals.length > 1) toast('Your plan now has your advisor’s suggestions.');
  else toast(proposals[0].type === 'add' ? `${proposals[0].code} added to ${semesterName(proposals[0].semesterId)}.` : `${proposals[0].code} removed from your plan.`);
}

/** Accept and decline buttons for one suggestion, on its tile. */
function answer(p) {
  const add = p.type === 'add';
  return [
    button({ size: 'sm', label: add ? 'Accept' : 'Drop it', 'aria-label': add ? `Accept ${p.code}` : `Drop ${p.code}`, onClick: () => accept([p]) }),
    button({
      variant: 'secondary',
      size: 'sm',
      label: add ? 'No thanks' : 'Keep it',
      'aria-label': add ? `Turn down ${p.code}` : `Keep ${p.code}`,
      onClick: () => {
        store.declineSuggestion(p.id);
        toast(add ? `${p.code} turned down.` : `${p.code} stays in your plan.`);
      },
    }),
  ];
}

/** What the advisor suggested, and what the student is waiting to hear back on. */
function drawSuggestions(d) {
  const open = suggestionsIn(d.review);
  const requests = requestsIn(d.review);
  const box = $('#suggestions');
  box.hidden = !open.length && !requests.length;
  if (box.hidden) return render(box);
  const advisor = myAdvisor(store.getState()).name;
  const goTo = (id) => document.getElementById(`sem-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return render(
    box,
    open.length > 0 && [
      h(
        'div',
        { class: 'spread' },
        h('h2', { id: 'suggestions-h', class: 'card-title' }, `${open[0].byName} suggested ${plural(open.length, 'change')}`),
        open.length > 1 && button({ size: 'sm', icon: 'check-check', label: 'Accept all', onClick: () => accept(open) }),
      ),
      h('p', { class: 'small muted mt-1' }, 'Nothing changes unless you accept. Each one is marked in its semester below.'),
      h(
        'ul',
        { class: 'effect-list' },
        open.map((p) =>
          h(
            'li',
            {},
            icon(p.type === 'add' ? 'plus' : 'minus', 'icon-sm'),
            h(
              'div',
              { class: 'grow' },
              h('button', { type: 'button', class: 'text-link', dataset: { key: `go-${p.id}` }, onClick: () => goTo(p.semesterId) }, `${p.type === 'add' ? 'Add' : 'Drop'} ${p.code} ${findCourse(d.catalog, p.code).title}, ${semesterName(p.semesterId)}`),
              p.note && h('q', { class: 'activity-quote' }, p.note),
            ),
          ),
        ),
      ),
      h('p', { class: 'label-caps mt-4' }, open.length > 1 ? 'If you accept them all' : 'If you accept'),
      effectList(comparePlans(d.plan, previewPlan(d.plan, open, d.major, d.catalog), d.major, d.catalog)),
    ],
    requests.length > 0 &&
      h(
        'div',
        { class: open.length ? 'request mt-4' : '' },
        h('h2', { id: open.length ? undefined : 'suggestions-h', class: 'card-title-sm' }, `Waiting on ${advisor}`),
        h(
          'ul',
          { class: 'effect-list' },
          requests.map((p) =>
            h(
              'li',
              { style: { alignItems: 'center' } },
              icon('clock', 'icon-sm'),
              h('span', { class: 'grow' }, `You asked for ${p.code} in ${semesterName(p.semesterId)}.`),
              button({ variant: 'ghost', size: 'sm', label: 'Cancel', 'aria-label': `Cancel your request for ${p.code}`, onClick: () => store.withdrawProposal('me', p.id) }),
            ),
          ),
        ),
      ),
  );
}

function drawSemesters(d) {
  const today = new Date();
  const upcoming = upcomingTerm(today);
  const proposals = suggestionsIn(d.review);
  const commentsByCode = new Map();
  for (const c of d.review.comments) if (c.author === 'advisor' && c.courseCode) commentsByCode.set(c.courseCode, (commentsByCode.get(c.courseCode) ?? 0) + 1);

  const courseActions = (code) => {
    const rec = recordFor(d.plan, code);
    const items = [
      { label: 'Edit status…', icon: 'pencil', onSelect: () => openUpdateStatus(code) },
      { label: 'Course details', icon: 'book-open', onSelect: () => (location.href = coursePath(code)) },
    ];
    if (rec?.status === 'planned') {
      items.splice(1, 0, { label: 'Move to another semester…', icon: 'arrow-right-left', onSelect: () => openMoveCourse(code) });
      items.push('divider', {
        label: 'Remove from plan',
        icon: 'trash-2',
        danger: true,
        onSelect: () => {
          store.removeCourse(code);
          toast(`${code} removed from your plan.`);
        },
      });
    }
    return items;
  };

  render(
    $('#semesters'),
    d.plan.semesters.length === 0 && h('div', { class: 'card card-pad', style: { textAlign: 'center' } }, h('p', { class: 'muted' }, 'Your plan has no semesters yet.')),
    // A suggestion can be for a semester the plan doesn't have yet; accepting it adds the semester.
    previewPlan(d.plan, proposals, d.major, d.catalog).semesters.map((s, i) =>
      semesterCard({
        plan: d.plan,
        semester: s,
        index: i + 1,
        major: d.major,
        catalog: d.catalog,
        warnings: d.warnings,
        commentsByCode,
        plannable: compareTerms(s.term, upcoming) >= 0 && d.plan.semesters.some((x) => x.id === s.id),
        proposals,
        answer,
        courseActions,
        onAddCourse: (id) => {
          store.setTargetSemester(id);
          location.href = 'courses.html';
        },
        onRemoveSemester: proposals.some((p) => p.type === 'add' && p.semesterId === s.id)
          ? undefined
          : (id) => {
              store.removeSemester(id);
              toast('Semester removed.');
            },
      }),
    ),
  );
  $('#add-summer').hidden = d.plan.semesters.at(-1)?.term.season !== 'Spring';
  const none = plannableSemesters(d.plan, today).length === 0;
  const note = $('#no-upcoming');
  note.hidden = !none;
  if (none) render(note, icon('info', 'icon-sm'), h('span', {}, `Add a semester to start planning ${termLabel(upcoming)} and beyond.`));
}

function drawCompletion(d) {
  const s = d.summary;
  const mapped = s.completed + s.inProgress + s.planned;
  render($('#completion-ring'), progressRing({ value: s.mappedPct, label: 'mapped', size: 104, stroke: 9 }));
  render($('#completion-line'), h('strong', {}, Math.min(mapped, DEGREE_CREDITS)), ` of ${DEGREE_CREDITS} degree credits accounted for`);
}

function drawRouteCheck(d) {
  const bySemester = d.plan.semesters.map((s) => ({ s, items: d.warnings.filter((w) => w.semesterId === s.id) })).filter((x) => x.items.length > 0);
  const problems = d.warnings.filter(isProblem).length;
  render(
    $('#route-check'),
    h('div', { class: 'spread' }, h('h2', { id: 'route-h', class: 'card-title-sm' }, 'Route check'), d.warnings.length === 0 ? pill('approved', 'All clear') : pill('needs-review', `${d.warnings.length} to check`)),
    d.warnings.length === 0
      ? h(
          'p',
          { class: 'note-line mt-3', style: { fontSize: '14px' } },
          icon('circle-check', 'icon-sm is-ok-icon'),
          d.plan.records.some((r) => r.status === 'planned') ? 'Prerequisites, class standing and credit loads in your upcoming semesters all check out.' : 'Add courses to your upcoming semesters and PATHWAY checks them as you go.',
        )
      : [
          h('p', { class: 'small muted mt-3' }, problems > 0 ? `${plural(problems, 'problem')} to fix before you register.` : 'Nothing blocking, but a few things are worth a look.'),
          h(
            'ul',
            { class: 'check-list mt-3' },
            bySemester.map(({ s, items }) =>
              h(
                'li',
                {},
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => {
                      const el = document.getElementById(`sem-${s.id}`);
                      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    },
                  },
                  h('span', {}, icon(items.some(isProblem) ? 'circle-alert' : 'triangle-alert', `icon-sm ${items.some(isProblem) ? 'is-problem-icon' : 'is-warn-icon'}`), termLabel(s.term)),
                  h('span', {}, plural(items.length, 'item')),
                ),
              ),
            ),
          ),
        ],
  );
}

let draft = '';

function drawReview(d) {
  const review = d.review;
  const stale = reviewIsStale(d.plan, review);
  const status = stale ? 'stale' : review.status;
  const canSubmit = review.status === 'not-submitted' || review.status === 'changes-requested' || stale;
  const message = {
    'not-submitted': 'When your plan feels right, send it to your advisor. They can comment on specific courses and approve it.',
    'needs-review': `Submitted ${formatDate(review.submittedAt)}. Your advisor will review it soon. You can keep editing in the meantime.`,
    'changes-requested': 'Your advisor asked for changes. Update your plan using their notes, then resubmit.',
    approved: 'Your advisor approved this plan.',
    stale: 'You’ve changed your plan since it was approved. Resubmit so your advisor can confirm the changes.',
  }[status];
  const textarea = h('textarea', {
    id: 'reply',
    class: 'textarea',
    style: { minHeight: '80px', fontSize: '14px' },
    placeholder: 'Write a message to your advisor…',
    maxlength: 1000,
    value: draft,
    onInput: (e) => {
      draft = e.target.value;
      send.disabled = !draft.trim();
    },
  });
  const send = button({ type: 'submit', variant: 'secondary', size: 'sm', label: 'Send message', class: 'mt-2', disabled: !draft.trim() });
  const hadFocus = document.activeElement?.id === 'reply';
  render(
    $('#review-panel'),
    h('div', { class: 'spread' }, h('h2', { id: 'review-h', class: 'card-title-sm' }, 'Advisor review'), pill(status)),
    h('p', { class: 'small muted mt-3', style: { lineHeight: 1.6 } }, message),
    h('p', { class: 'note-line mt-2' }, icon('bell-ring', 'icon-sm is-info-icon'), h('span', {}, `Your advisor, ${myAdvisor(store.getState()).name}, is notified when you add or drop a course or send a message.`)),
    canSubmit && button({ full: true, class: 'mt-4', icon: 'send', label: review.status === 'not-submitted' ? 'Submit for advisor review' : 'Resubmit for review', onClick: () => openSubmitReview(review.status !== 'not-submitted') }),
    h(
      'div',
      { class: 'panel-section' },
      h('h3', { class: 'label-caps', style: { marginBottom: '12px' } }, 'Messages'),
      reviewThread(review.comments, { adviseeId: MY_ID, noun: 'message', empty: 'No messages yet. Ask your advisor anything here, whether or not you’ve submitted your plan.' }),
      h(
        'form',
        {
          class: 'mt-4',
          onSubmit: (e) => {
            e.preventDefault();
            if (!draft.trim()) return;
            const text = draft;
            draft = '';
            store.addStudentComment(text);
            toast(`Message sent to ${myAdvisor(store.getState()).name}.`);
          },
        },
        h('label', { for: 'reply', class: 'sr-only' }, 'Message your advisor'),
        textarea,
        send,
      ),
    ),
  );
  if (hadFocus) textarea.focus();
}

function draw(state) {
  if (!state.plan) return;
  const d = planData(state);
  drawSummary(d);
  drawSuggestions(d);
  drawSemesters(d);
  drawCompletion(d);
  drawRouteCheck(d);
  drawReview(d);
}

const initial = startPage({ role: 'student', title: 'My plan', needsPlan: true });
if (initial) {
  draw(initial);
  store.subscribe((s) => keepFocus(() => draw(s)));
  $('#generate').addEventListener('click', openGenerateRoute);
  $('#add-semester').addEventListener('click', () => {
    const result = store.addSemester(false);
    toast(result.ok ? 'Semester added.' : result.message, result.ok ? 'neutral' : 'warn');
  });
  $('#add-summer').addEventListener('click', () => {
    const result = store.addSemester(true);
    toast(result.ok ? 'Summer term added.' : result.message, result.ok ? 'neutral' : 'warn');
  });
}
