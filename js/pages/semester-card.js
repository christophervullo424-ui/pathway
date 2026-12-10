/* Semester cards and course tiles, shared by My plan and the advisor's roadmap review. */
import { categoryOf, findCourse } from '../domain/progress.js';
import { recordsIn, semesterState } from '../domain/planOps.js';
import { termLabel } from '../domain/terms.js';
import { coursePath, plural } from '../lib/format.js';
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { createMenu } from '../ui/menu.js';
import { chip, pill } from '../ui/parts.js';

const SLOTS = 5;
export const isProblem = (w) => w.kind === 'prerequisite' || w.kind === 'hidden' || w.kind === 'major';

/** One course in a semester card. */
export function courseTile({ course, record, kind, warnings, comments = 0, actions, selected, flagNumber, onSelect, dropAnswer }) {
  const blocking = warnings.some(isProblem);
  const caution = !blocking && warnings.length > 0;
  const first = warnings[0]?.kind;
  const cautionLabel = first === 'grade-pending' ? 'Grade needed' : first === 'standing' ? 'Check standing' : first === 'gpa' ? 'Check GPA' : 'Check load';
  const blockLabel = warnings.some((w) => w.kind === 'hidden') ? 'No longer offered' : warnings.some((w) => w.kind === 'major') ? 'Major restriction' : 'Prerequisite missing';
  const statusText = record.status === 'completed' ? `Completed${record.grade && record.grade !== 'Unknown' ? ` · ${record.grade}` : ''}` : record.status === 'in-progress' ? 'In progress' : record.waived ? 'Planned · prereq waived' : 'Planned';
  const footClass = blocking ? 'is-bad' : caution ? 'is-warn' : record.status === 'completed' ? 'is-ok' : '';
  return h(
    'div',
    { class: ['tile', `is-${record.status}`, blocking && 'is-blocked', caution && 'is-caution', selected && 'is-selected', dropAnswer && 'is-dropping'].filter(Boolean).join(' ') },
    flagNumber !== undefined && h('span', { class: 'flag-num', 'aria-label': `Comment ${flagNumber}` }, flagNumber),
    h(
      'div',
      { class: 'tile-top' },
      chip(kind, { short: true }),
      h(
        'div',
        { class: 'tile-tools' },
        comments > 0 && h('span', { class: 'comment-count', 'aria-label': `${plural(comments, 'advisor comment')}` }, icon('message-square', 'icon-xs'), comments),
        actions && actions.length > 0 && createMenu({ label: `Actions for ${course.code}`, trigger: icon('ellipsis', 'icon-sm'), triggerClass: 'tile-menu-btn', items: actions }),
      ),
    ),
    h(
      'div',
      { class: 'tile-name' },
      onSelect
        ? h('button', { type: 'button', class: 'tile-code', dataset: { key: `tile-${course.code}` }, 'aria-pressed': String(Boolean(selected)), onClick: onSelect }, course.code)
        : h('a', { href: coursePath(course.code), class: 'tile-code' }, course.code),
      h('p', { class: 'tile-title' }, course.title),
    ),
    h(
      'div',
      { class: 'tile-foot' },
      h('span', { class: footClass }, blocking && icon('circle-alert', 'icon-xs'), caution && icon('triangle-alert', 'icon-xs'), blocking ? blockLabel : caution ? cautionLabel : statusText),
      h('span', {}, `${course.credits} cr`),
    ),
    dropAnswer && h('div', { class: 'tile-answer' }, h('span', { class: 'tile-note is-drop' }, icon('minus', 'icon-xs'), 'Drop suggested'), dropAnswer),
  );
}

/** Why the advisor suggested it, if they said. */
const reason = (note) => note && h('q', { class: 'tile-why', title: note }, note);

/** A class the advisor has suggested: in the semester, but not in the plan until the student accepts. */
function suggestedTile({ course, kind, waive, note, answer }) {
  return h(
    'div',
    { class: 'tile is-suggested' },
    h('div', { class: 'tile-top' }, chip(kind, { short: true })),
    h('div', { class: 'tile-name' }, h('span', { class: 'tile-code' }, course.code), h('p', { class: 'tile-title' }, course.title)),
    h('div', { class: 'tile-foot' }, h('span', {}, waive ? 'Prereq waived' : 'Not in the plan yet'), h('span', {}, `${course.credits} cr`)),
    h('div', { class: 'tile-answer' }, h('span', { class: 'tile-note' }, icon('sparkles', 'icon-xs'), 'Suggested'), reason(note), answer),
  );
}

/**
 * A semester card: heading, route-check notes and a grid of course tiles.
 * proposals: the advisor's open suggestions; answer(p) gives the buttons for one.
 */
export function semesterCard({ plan, semester, index, major, catalog, warnings, commentsByCode = new Map(), plannable, courseActions, onAddCourse, onRemoveSemester, selectedCode, onSelectCourse, flagNumbers, proposals = [], answer, slotLabel = 'Add course', maxSlots = SLOTS }) {
  const state = semesterState(plan, semester.id);
  const records = recordsIn(plan, semester.id);
  const credits = records.reduce((s, r) => s + findCourse(catalog, r.code).credits, 0);
  const label = termLabel(semester.term);
  const headingId = `sem-${semester.id}-h`;
  const cardWarnings = warnings.filter((w) => w.semesterId === semester.id);
  const suggested = proposals.filter((p) => p.type === 'add' && p.semesterId === semester.id);
  const dropping = new Map(proposals.filter((p) => p.type === 'drop').map((p) => [p.code, p]));
  const creditsWith = credits + suggested.reduce((s, p) => s + findCourse(catalog, p.code).credits, 0) - records.reduce((s, r) => s + (dropping.has(r.code) ? findCourse(catalog, r.code).credits : 0), 0);
  const shown = records.length + suggested.length;
  const slots = plannable && onAddCourse ? Math.min(maxSlots, Math.max(SLOTS - shown, 1)) : 0;
  return h(
    'section',
    { id: `sem-${semester.id}`, class: `semester is-${state}`, 'aria-labelledby': headingId },
    h(
      'div',
      { class: 'semester-head' },
      h('span', { class: 'semester-num', 'aria-hidden': 'true' }, index),
      h(
        'div',
        { class: 'grow' },
        h('h2', { id: headingId }, h('span', { class: 'sr-only' }, `Semester ${index}: `), label),
        h('p', { class: 'tiny muted' }, h('span', {}, plural(credits, 'credit')), creditsWith !== credits && h('span', {}, ` · ${creditsWith} with suggestions`), cardWarnings.length > 0 && h('span', { class: 'is-warn' }, ` · ${cardWarnings.length} to check`)),
      ),
      state === 'empty' ? h('span', { class: 'tiny muted', style: { fontWeight: 600 } }, 'Empty') : pill(state),
      state === 'empty' && onRemoveSemester && h('button', { type: 'button', class: 'remove-sem', onClick: () => onRemoveSemester(semester.id) }, icon('trash-2', 'icon-xs'), 'Remove semester'),
    ),
    cardWarnings.length > 0 &&
      h(
        'ul',
        { class: 'semester-warns' },
        cardWarnings.map((w) =>
          h('li', { class: isProblem(w) ? 'is-problem' : '' }, icon(isProblem(w) ? 'circle-alert' : 'triangle-alert', 'icon-sm'), h('span', {}, h('span', { class: 'sr-only' }, isProblem(w) ? 'Problem: ' : 'Check: '), w.message)),
        ),
      ),
    (shown > 0 || slots > 0) &&
      h(
        'ul',
        { class: 'tiles' },
        records.map((r) =>
          h(
            'li',
            {},
            courseTile({
              course: findCourse(catalog, r.code),
              record: r,
              kind: categoryOf(r.code, major, catalog),
              warnings: cardWarnings.filter((w) => w.courseCode === r.code),
              comments: commentsByCode.get(r.code) ?? 0,
              actions: courseActions?.(r.code),
              selected: selectedCode === r.code,
              onSelect: onSelectCourse ? () => onSelectCourse(r.code) : undefined,
              flagNumber: flagNumbers?.get(r.code),
              dropAnswer: dropping.has(r.code) ? [reason(dropping.get(r.code).note), answer(dropping.get(r.code))] : undefined,
            }),
          ),
        ),
        suggested.map((p) => h('li', {}, suggestedTile({ course: findCourse(catalog, p.code), kind: categoryOf(p.code, major, catalog), waive: p.waive, note: p.note, answer: answer(p) }))),
        Array.from({ length: slots }, () => h('li', {}, h('button', { type: 'button', class: 'add-slot dashed', 'aria-label': `${slotLabel} ${slotLabel === 'Add course' ? 'to' : 'for'} ${label}`, onClick: () => onAddCourse(semester.id) }, icon('plus', 'icon-sm'), slotLabel))),
      ),
    state === 'empty' && slots === 0 && suggested.length === 0 && h('p', { class: 'small muted mt-3' }, 'No courses in this semester.'),
  );
}

