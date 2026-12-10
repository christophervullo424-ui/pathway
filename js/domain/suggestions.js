/*
  Class changes that wait for someone's okay. An advisor suggests adding or
  dropping a class and the student accepts; or a student asks for a class they
  can't add and the advisor adds it. Both live in review.proposals:
  { id, type: 'add' | 'drop', code, semesterId, from: 'advisor' | 'student', byName, at, note, waive }
  waive means the advisor has waived the courses the class requires.
*/
import { addCourse, recordFor, removeCourse, semesterFor, setStatus } from './planOps.js';
import { DEGREE_CREDITS, estimateGraduation, evaluate, minGradeFor, needsRetake } from './progress.js';
import { checkPlan } from './routeCheck.js';
import { graduationGoal } from './goals.js';
import { compareTerms, nextTerm, parseTermId, termLabel } from './terms.js';

export function isProposal(x) {
  return (
    typeof x === 'object' &&
    x !== null &&
    ['id', 'code', 'byName', 'at', 'semesterId'].every((k) => typeof x[k] === 'string') &&
    (x.type === 'add' || x.type === 'drop') &&
    (x.from === 'advisor' || x.from === 'student') &&
    parseTermId(x.semesterId) !== null &&
    (x.note === undefined || typeof x.note === 'string') &&
    (x.waive === undefined || x.waive === true)
  );
}

export const suggestionsIn = (review) => (review.proposals ?? []).filter((p) => p.from === 'advisor');
export const requestsIn = (review) => (review.proposals ?? []).filter((p) => p.from === 'student');

/** Is this class already in the plan, apart from one that has to be retaken? */
export function alreadyPlanned(plan, code, major, catalog) {
  const rec = recordFor(plan, code);
  return Boolean(rec) && !needsRetake(rec, minGradeFor(major, code, catalog));
}

/** The plan has caught up with this proposal, so there is nothing left to answer. */
export function isSettled(proposal, plan, major, catalog) {
  if (proposal.type === 'add') return alreadyPlanned(plan, proposal.code, major, catalog);
  return recordFor(plan, proposal.code)?.status !== 'planned';
}

/** Puts a class in a semester, adding the semester if it isn't in the plan yet. */
export function placeCourse(plan, { code, semesterId, waive }, major, catalog) {
  if (alreadyPlanned(plan, code, major, catalog)) return plan;
  let next = semesterFor(plan, parseTermId(semesterId)).plan;
  next = recordFor(next, code) ? setStatus(next, code, { status: 'planned', semesterId }, new Date()) : addCourse(next, code, semesterId);
  return waive ? { ...next, records: next.records.map((r) => (r.code === code ? { ...r, waived: true } : r)) } : next;
}

export const applyProposal = (plan, p, major, catalog) => (p.type === 'drop' ? removeCourse(plan, p.code) : placeCourse(plan, p, major, catalog));

/** The plan as it would look with these proposals: drops first, to make room. */
export function previewPlan(plan, proposals, major, catalog) {
  const ordered = [...proposals.filter((p) => p.type === 'drop'), ...proposals.filter((p) => p.type === 'add')];
  return ordered.reduce((acc, p) => applyProposal(acc, p, major, catalog), plan);
}

/** Fall and spring terms from a to b; negative when b is sooner. */
function termsApart(a, b) {
  if (!a || !b) return 0;
  if (compareTerms(a, b) > 0) return -termsApart(b, a);
  let n = 0;
  for (let t = a; compareTerms(t, b) < 0 && n < 60; t = nextTerm(t)) n += 1;
  return n;
}

const isOpen = (r) => r.status === 'open' || r.status === 'retake';
/** Credits a requirement has, up to what it needs. */
const filled = (r) => Math.min(r.needed ?? 0, (r.items ?? []).filter((i) => i.code && !isOpen(i)).reduce((s, i) => s + (i.credits ?? 0), 0));

/** Warnings a change causes. A light semester that is only being filled up isn't one. */
function newWarnings(before, after, catalog) {
  const had = checkPlan(before, catalog);
  return checkPlan(after, catalog)
    .filter((w) => {
      if (w.courseCode) return !had.some((x) => x.message === w.message);
      if (had.some((x) => x.kind === w.kind && x.semesterId === w.semesterId)) return false;
      return w.kind !== 'underload' || before.records.some((r) => r.semesterId === w.semesterId);
    })
    .map((w) => (w.courseCode ? w.message : `${termLabel(parseTermId(w.semesterId))}: ${w.message}`));
}

/**
 * What a change does to graduation. shift: terms later (or sooner, negative).
 * covered/opened: requirements the change finishes or leaves unfinished.
 * toward/away: requirements that gain or lose credits. stillOpen: what the plan would still need. outcome: 'better', 'worse' or 'same'.
 */
export function comparePlans(before, after, major, catalog, today = new Date()) {
  const a = evaluate(before, major, catalog);
  const b = evaluate(after, major, catalog);
  const gradBefore = estimateGraduation(before, major, catalog, today);
  const gradAfter = estimateGraduation(after, major, catalog, today);
  const mapped = (s) => Math.min(DEGREE_CREDITS, s.completed + s.inProgress + s.planned);
  const names = (test) => a.requirements.filter((r, i) => test(r, b.requirements[i])).map((r) => r.req.name);
  const covered = names((x, y) => isOpen(x) && !isOpen(y));
  const opened = names((x, y) => !isOpen(x) && isOpen(y));
  const specific = (r) => r.req.type !== 'general' && r.req.id !== 'kcore-total';
  const toward = names((x, y) => specific(x) && isOpen(x) && (filled(y) > filled(x) || !isOpen(y)));
  const away = names((x, y) => specific(x) && isOpen(y) && filled(y) < filled(x));
  const openAfter = b.requirements.filter(isOpen);
  const stillOpen = (openAfter.some(specific) ? openAfter.filter(specific) : openAfter).map((r) => r.req.name);
  const shift = termsApart(gradBefore.term, gradAfter.term);
  const warnings = newWarnings(before, after, catalog);
  const creditsBefore = mapped(a.summary);
  const creditsAfter = mapped(b.summary);
  const fewer = creditsAfter < creditsBefore;
  const more = creditsAfter > creditsBefore;
  const outcome = shift > 0 || opened.length || (shift === 0 && fewer) ? 'worse' : shift < 0 || covered.length || more ? 'better' : 'same';
  return { before: gradBefore, after: gradAfter, shift, creditsBefore, creditsAfter, covered, opened, toward, away, stillOpen, warnings, goal: graduationGoal(after, major, catalog, today), outcome };
}
