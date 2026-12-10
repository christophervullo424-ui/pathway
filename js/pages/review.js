/*
  Roadmap review (review.html?student=a01, or ?student=me for this browser's
  student): the plan semester by semester, recent activity, and the feedback
  panel for comments, change requests and approval.
*/
import { MY_ID, reviewIsStale, store } from '../store.js';
import { DEGREE_CREDITS, UPPER_NEEDED } from '../domain/progress.js';
import { compareTerms, nextTerm, parseTermId, termId, termLabel, upcomingTerm } from '../domain/terms.js';
import { recordFor, semesterFor } from '../domain/planOps.js';
import { requestsIn, suggestionsIn } from '../domain/suggestions.js';
import { graduationGoal } from '../domain/goals.js';
import { formatDate, formatDateTime, initials, plural } from '../lib/format.js';
import { $, button, h, keepFocus, render } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { confirmDialog, openDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { pill, progressBar, progressRing } from '../ui/parts.js';
import { setPageTitle, startPage } from '../ui/shell.js';
import { adviseeRows } from './advisor-common.js';
import { semesterCard } from './semester-card.js';
import { requirementCredits, reviewThread } from './student-common.js';
import { effectCard, openSuggestPicker, requestCard, suggestDrop } from './suggestion-ui.js';

const id = new URLSearchParams(location.search).get('student') ?? '';
// extraTerms: semesters the advisor opened to suggest classes in; they join the plan only if the student accepts one.
const ui = { selected: null, text: '', error: null, extraTerms: [] };
const fresh = new Set();
const SHOWN = 6;
/** Activity that isn't a list of adds and drops. */
const NOTES = {
  message: { icon: 'message-square', text: 'Sent you a message' },
  submitted: { icon: 'send', text: 'Submitted the plan for review' },
  goals: { icon: 'target', text: 'Updated their goals' },
  request: { icon: 'plus', text: 'Asked you to add', inline: true },
  declined: { icon: 'x', text: 'Declined your suggestion to', inline: true },
};

function recentActivity(activity) {
  const change = (c, kind) =>
    h(
      'li',
      { class: 'activity-line' },
      h('span', { class: `activity-dot ${kind === 'added' ? 'is-add' : 'is-drop'}`, 'aria-hidden': 'true' }, icon(kind === 'added' ? 'plus' : 'minus', 'icon-xs')),
      h('span', {}, kind === 'added' ? 'Added ' : 'Dropped ', h('strong', {}, c.code), kind === 'added' ? ' to ' : ' from ', c.term),
    );
  return h(
    'section',
    { class: 'card card-pad', 'aria-labelledby': 'recent-h' },
    h('h2', { id: 'recent-h', class: 'card-title' }, 'Recent activity'),
    activity.length === 0
      ? h('p', { class: 'small muted mt-2' }, 'Nothing yet. Course adds and drops, messages and plan submissions show up here and in your notifications.')
      : h(
          'ol',
          { class: 'activity-list' },
          activity.slice(0, SHOWN).map((a) =>
            h(
              'li',
              {},
              h(
                'p',
                { class: 'activity-meta' },
                formatDateTime(a.at),
                a.via === 'route' && h('span', { class: 'activity-route' }, icon('sparkles', 'icon-xs'), 'Generated route'),
                a.via === 'suggestion' && h('span', { class: 'activity-route' }, icon('check', 'icon-xs'), 'Accepted your suggestion'),
                a.via === 'request' && h('span', { class: 'activity-route' }, icon('check', 'icon-xs'), 'You added this at their request'),
                fresh.has(a.id) && h('span', { class: 'tag-new' }, 'New'),
              ),
              h(
                'ul',
                {},
                NOTES[a.kind]
                  ? h(
                      'li',
                      {},
                      h(
                        'span',
                        { class: 'activity-line' },
                        h('span', { class: 'activity-dot is-note', 'aria-hidden': 'true' }, icon(NOTES[a.kind].icon, 'icon-xs')),
                        NOTES[a.kind].inline ? `${NOTES[a.kind].text} ${a.message ?? ''}` : NOTES[a.kind].text,
                      ),
                      a.message && !NOTES[a.kind].inline && h('q', { class: 'activity-quote' }, a.message),
                    )
                  : [a.added.map((c) => change(c, 'added')), a.dropped.map((c) => change(c, 'dropped'))],
              ),
            ),
          ),
        ),
    activity.length > SHOWN && h('p', { class: 'tiny muted mt-3' }, `Showing the ${SHOWN} most recent of ${activity.length} updates.`),
  );
}

function openChecklist(row) {
  const d = row.data;
  const first = row.advisee.name.split(' ')[0];
  openDialog({
    title: `${first}’s degree checklist`,
    description: `${d.major.name} ${d.major.degree} · read-only`,
    body: h(
      'ul',
      { class: 'stack', style: { '--gap': '16px' } },
      d.requirements
        .filter((r) => r.needed)
        .map((r) => {
          const c = requirementCredits(r);
          return h(
            'li',
            {},
            h('div', { class: 'glance-label', style: { fontSize: '14px' } }, h('span', { style: { fontWeight: 700 } }, r.req.name), h('span', {}, `${c.completed} done · ${c.inProgress} in progress · ${c.planned} planned / ${r.needed}`)),
            progressBar({
              size: 'sm',
              label: `${r.req.name} progress`,
              max: r.needed,
              segments: [
                { value: c.completed, tone: 'green' },
                { value: c.inProgress, tone: 'yellow' },
                { value: c.planned, tone: 'blue' },
              ],
            }),
          );
        }),
      h(
        'li',
        {},
        h('div', { class: 'glance-label', style: { fontSize: '14px' } }, h('span', { style: { fontWeight: 700 } }, 'Upper-division credits'), h('span', {}, `${d.summary.upper.completed} done · ${d.summary.upper.mapped} mapped / ${UPPER_NEEDED}`)),
        progressBar({
          size: 'sm',
          label: 'Upper-division progress',
          max: UPPER_NEEDED,
          segments: [
            { value: d.summary.upper.completed, tone: 'green' },
            { value: Math.max(0, d.summary.upper.mapped - d.summary.upper.completed), tone: 'blue' },
          ],
        }),
      ),
    ),
  });
}

function draw(state) {
  const box = $('#review');
  const row = adviseeRows(state).find((r) => r.advisee.id === id);
  if (!row) {
    setPageTitle('Student not found');
    render(
      box,
      h(
        'div',
        { class: 'course-missing' },
        h('h1', {}, 'We couldn’t find that student.'),
        h('p', { class: 'muted mt-3' }, id === MY_ID ? 'There’s no student plan in this browser yet. Create one from the student workspace first.' : 'They may not be assigned to you, or the link is out of date.'),
        button({ href: 'advisor.html', label: 'Back to my advisees', class: 'mt-6' }),
      ),
    );
    return;
  }
  const { advisee, data: d } = row;
  setPageTitle(`Review: ${advisee.name}`);
  const review = advisee.review;
  const stale = reviewIsStale(advisee.plan, review);
  const submitted = review.status !== 'not-submitted';
  const s = d.summary;
  const first = advisee.name.split(' ')[0];

  // Remember what was unread when the advisor arrived, then mark it seen.
  if (id === MY_ID) {
    const unread = state.activity.filter((a) => !a.read);
    if (unread.length) {
      for (const a of unread) fresh.add(a.id);
      queueMicrotask(() => store.markActivityRead());
    }
  }

  const commentsByCode = new Map();
  const flagNumbers = new Map();
  for (const c of review.comments) {
    if (c.author !== 'advisor' || !c.courseCode) continue;
    commentsByCode.set(c.courseCode, (commentsByCode.get(c.courseCode) ?? 0) + 1);
    if (!flagNumbers.has(c.courseCode)) flagNumbers.set(c.courseCode, flagNumbers.size + 1);
  }
  const redraw = () => keepFocus(() => draw(store.getState()));
  const focusCourse = (code) => {
    ui.selected = code;
    redraw();
    const sem = advisee.plan.records.find((r) => r.code === code)?.semesterId;
    if (sem) document.getElementById(`sem-${sem}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // Upcoming semesters, plus any the advisor is suggesting classes in that the plan doesn't have yet.
  const suggestions = suggestionsIn(review);
  const upcoming = upcomingTerm(new Date());
  const { semesters } = [...suggestions.map((p) => p.semesterId), ...ui.extraTerms].reduce((p, sem) => semesterFor(p, parseTermId(sem)).plan, advisee.plan);
  const addTerm = () => {
    const last = semesters.at(-1)?.term;
    const next = last && compareTerms(last, upcoming) >= 0 ? nextTerm(last) : upcoming;
    ui.extraTerms.push(termId(next));
    redraw();
    document.getElementById(`sem-${termId(next)}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const courseActions = (code) => {
    if (recordFor(advisee.plan, code)?.status !== 'planned' || suggestions.some((p) => p.code === code)) return undefined;
    return [{ label: 'Suggest dropping…', icon: 'minus', onSelect: () => suggestDrop(row, code) }];
  };
  const takeBack = (p) =>
    button({
      variant: 'secondary',
      size: 'sm',
      label: 'Take back',
      'aria-label': `Take back your suggestion about ${p.code}`,
      onClick: () => {
        store.withdrawProposal(advisee.id, p.id);
        toast(`Took back your suggestion about ${p.code}.`);
      },
    });

  const header = h(
    'header',
    { class: 'review-header' },
    h(
      'div',
      { class: 'row', style: { '--gap': '16px', flexWrap: 'nowrap' } },
      h('span', { class: 'review-avatar', 'aria-hidden': 'true' }, initials(advisee.name)),
      h(
        'div',
        {},
        h('p', { class: 'eyebrow' }, 'Roadmap review'),
        h('h1', { class: 'review-name' }, advisee.name),
        h(
          'ul',
          { class: 'review-tags' },
          h('li', { class: 'is-strong' }, `${d.major.name} ${d.major.degree}`),
          h('li', {}, `Catalog ${advisee.catalogYear}`),
          h('li', {}, advisee.studentId),
          h('li', {}, `GPA ${row.gpa !== null ? row.gpa.toFixed(2) : '—'}`),
          advisee.plan.goals?.targetTerm && h('li', { class: 'is-goal' }, icon('target', 'icon-xs'), `Goal: graduate ${termLabel(parseTermId(advisee.plan.goals.targetTerm))}`),
          advisee.plan.goals?.minor && h('li', { class: 'is-goal' }, icon('target', 'icon-xs'), `Minor interest: ${advisee.plan.goals.minor}`),
        ),
      ),
    ),
    button({ variant: 'secondary', icon: 'list-checks', label: 'View degree checklist', onClick: () => openChecklist(row) }),
  );

  const numbers = h(
    'div',
    { class: 'card card-pad review-numbers' },
    progressRing({ value: s.mappedPct, label: 'mapped', size: 96, stroke: 9 }),
    h(
      'div',
      { class: 'review-figures' },
      h('div', {}, h('p', { class: 'muted' }, 'Credits earned'), h('p', { class: 'figure' }, s.completed, h('span', {}, ` / ${DEGREE_CREDITS}`))),
      h('div', {}, h('p', { class: 'muted' }, 'Upper-division'), h('p', { class: 'figure' }, s.upper.completed, h('span', {}, ` / ${UPPER_NEEDED}`))),
      h('div', {}, h('p', { class: 'muted' }, 'Est. graduation'), h('p', { class: 'figure' }, d.graduation.term ? termLabel(d.graduation.term) : '—')),
      h(
        'div',
        {},
        h('p', { class: 'muted' }, 'Route check'),
        h('p', { class: `figure figure-icon ${d.warnings.length ? 'is-warn' : 'is-ok'}` }, icon(d.warnings.length ? 'triangle-alert' : 'circle-check', 'icon-lg'), d.warnings.length ? plural(d.warnings.length, 'flag') : 'Clear'),
      ),
    ),
  );

  const goal = graduationGoal(advisee.plan, d.major, d.catalog);
  const goalNote =
    goal.status === 'late'
      ? h('p', { class: 'callout callout-warn' }, icon('triangle-alert', 'icon-sm'), h('span', {}, h('strong', {}, `${first}’s graduation goal: `), goal.message))
      : null;

  const textarea = h('textarea', {
    id: 'advisor-comment',
    class: 'textarea',
    style: { fontSize: '14px' },
    value: ui.text,
    placeholder: ui.selected ? `What should ${first} know about ${ui.selected}?` : 'Write feedback for the whole plan, or select a course first.',
    'aria-describedby': ui.error ? 'review-error' : undefined,
    onInput: (e) => {
      ui.text = e.target.value;
      if (ui.error) {
        ui.error = null;
        $('#review-error')?.remove();
      }
    },
  });

  const feedback = h(
    'section',
    { class: 'card card-pad', 'aria-labelledby': 'feedback-h' },
    h('div', { class: 'spread' }, h('h2', { id: 'feedback-h', class: 'card-title' }, 'Feedback'), pill(stale ? 'stale' : review.status)),
    h('p', { class: 'small muted mt-2' }, `${submitted ? `Submitted ${formatDate(review.submittedAt)}.` : `${first} hasn’t submitted this plan yet. You can still leave comments.`} Comments are visible to ${first} on their plan.`),
    h('div', { class: 'review-thread' }, reviewThread(review.comments, { adviseeId: advisee.id, empty: 'No comments yet.', onCourse: focusCourse })),
    h(
      'form',
      {
        class: 'panel-section',
        onSubmit: (e) => {
          e.preventDefault();
          if (!ui.text.trim()) {
            ui.error = 'Write a comment first.';
            redraw();
            return;
          }
          const about = ui.selected;
          store.addComment(advisee.id, ui.text, about ?? undefined);
          ui.text = '';
          ui.selected = null;
          ui.error = null;
          toast(`Comment added${about ? ` on ${about}` : ''}.`);
          redraw();
        },
      },
      h(
        'div',
        { class: 'spread', style: { marginBottom: '8px', minHeight: '28px' } },
        h('label', { for: 'advisor-comment', class: 'label-caps' }, 'Comment'),
        ui.selected
          ? h(
              'span',
              { class: 'about-chip' },
              `About ${ui.selected}`,
              h(
                'button',
                {
                  type: 'button',
                  'aria-label': `Stop attaching to ${ui.selected}`,
                  onClick: () => {
                    ui.selected = null;
                    redraw();
                    $('#advisor-comment').focus();
                  },
                },
                icon('x', 'icon-xs'),
              ),
            )
          : h('span', { class: 'tiny muted' }, 'General comment'),
      ),
      textarea,
      button({ type: 'submit', variant: 'secondary', size: 'sm', icon: 'message-square-plus', label: 'Add comment', class: 'mt-2' }),
    ),
    ui.error && h('p', { id: 'review-error', role: 'alert', class: 'callout callout-problem mt-3' }, icon('circle-alert', 'icon-sm'), ui.error),
    h(
      'div',
      { class: 'review-decide' },
      button({
        variant: 'secondary',
        icon: 'undo-2',
        label: 'Request changes',
        disabled: !submitted,
        onClick: () => {
          try {
            store.decide(advisee.id, 'changes-requested');
            ui.error = null;
            toast(`${first} will see your request for changes.`);
          } catch (err) {
            ui.error = err instanceof Error ? err.message : 'Add a comment first.';
            redraw();
          }
        },
      }),
      button({
        icon: 'thumbs-up',
        label: 'Approve roadmap',
        disabled: !submitted || (review.status === 'approved' && !stale),
        onClick: async () => {
          const ok = await confirmDialog({
            title: 'Approve this roadmap?',
            description: `${first} will see the plan marked approved. If they change it later, it shows as changed since approval so you can take another look.`,
            confirmLabel: 'Approve',
          });
          if (!ok) return;
          store.decide(advisee.id, 'approved');
          toast(`${first}’s roadmap is approved.`);
        },
      }),
    ),
  );

  const scrolled = $('.review-thread')?.scrollTop ?? 0;
  render(
    box,
    h(
      'div',
      { class: 'stack', style: { '--gap': '24px' } },
      header,
      h(
        'div',
        { class: 'review-layout' },
        h(
          'div',
          { class: 'semesters' },
          numbers,
          goalNote,
          requestCard(row, requestsIn(review)),
          effectCard(row),
          id === MY_ID && recentActivity(state.activity),
          h('p', { class: 'small muted' }, `Select a course to attach your next comment to it. Courses with comments are numbered. Use “Suggest a class” in an upcoming semester to add one, or a planned course’s menu to drop it: ${first} has to accept first.`),
          semesters.map((sem, i) =>
            semesterCard({
              plan: advisee.plan,
              semester: sem,
              index: i + 1,
              major: d.major,
              catalog: d.catalog,
              warnings: d.warnings,
              commentsByCode,
              plannable: compareTerms(sem.term, upcoming) >= 0,
              courseActions,
              onAddCourse: (semesterId) => openSuggestPicker(row, semesterId),
              slotLabel: 'Suggest a class',
              maxSlots: 1,
              proposals: suggestions,
              answer: takeBack,
              selectedCode: ui.selected,
              onSelectCourse: (code) => {
                ui.selected = ui.selected === code ? null : code;
                redraw();
              },
              flagNumbers,
            }),
          ),
          h('button', { type: 'button', class: 'add-semester dashed', style: { width: '100%' }, id: 'suggest-term', onClick: addTerm }, icon('plus', 'icon-sm'), 'Suggest classes in a new semester'),
        ),
        h('aside', { class: 'review-aside' }, feedback),
      ),
    ),
  );
  $('.review-thread').scrollTop = scrolled;
}

const initial = startPage({ role: 'advisor', title: 'Roadmap review' });
if (initial) {
  draw(initial);
  store.subscribe((s) => keepFocus(() => draw(s)));
}
