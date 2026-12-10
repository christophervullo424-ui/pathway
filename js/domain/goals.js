/* A student's academic goals: a target graduation term and a minor or second interest. */
import { estimateGraduation } from './progress.js';
import { compareTerms, nextTerm, parseTermId, termLabel, upcomingTerm } from './terms.js';

/** Kent State minors that business students often pair with a B.B.A. Students can also type their own. */
export const MINOR_SUGGESTIONS = [
  'Accounting',
  'Business Analytics',
  'Business Management',
  'Computer Information Systems',
  'Economics',
  'Entrepreneurship',
  'Finance',
  'Human Resource Management',
  'Marketing',
  'Communication Studies',
  'Psychology',
  'Spanish',
  'Sport Administration',
];

export const MINOR_MAX = 60;

/** Fall and spring terms a student could aim to graduate in, starting with the next one. */
export function targetTermOptions(today, count = 12) {
  const out = [];
  let t = upcomingTerm(today);
  for (let i = 0; i < count; i++) {
    out.push(t);
    t = nextTerm(t);
  }
  return out;
}

/** Cleans goals typed by a student or read from storage. Unknown or empty fields are dropped. */
export function cleanGoals(goals) {
  if (!goals || typeof goals !== 'object') return {};
  const out = {};
  if (typeof goals.targetTerm === 'string' && parseTermId(goals.targetTerm)) out.targetTerm = goals.targetTerm;
  if (typeof goals.minor === 'string' && goals.minor.trim()) out.minor = goals.minor.trim().slice(0, MINOR_MAX);
  return out;
}

/** Fall and spring terms from a to a later term b. */
function termsBetween(a, b) {
  let n = 0;
  let t = a;
  while (compareTerms(t, b) < 0 && n < 40) {
    t = nextTerm(t);
    n += 1;
  }
  return n;
}

/**
 * How the plan lines up with the target graduation term.
 * status: 'none' (no target), 'unknown' (no estimate yet), 'on-track' or 'late'.
 */
export function graduationGoal(plan, major, catalog, today = new Date()) {
  const target = plan.goals?.targetTerm ? parseTermId(plan.goals.targetTerm) : null;
  if (!target) return { status: 'none' };
  const est = estimateGraduation(plan, major, catalog, today);
  if (!est.term) return { status: 'unknown', target };
  const late = compareTerms(est.term, target) > 0;
  const terms = late ? termsBetween(target, est.term) : 0;
  return {
    status: late ? 'late' : 'on-track',
    target,
    projected: est.term,
    termsLate: terms,
    message: late
      ? `The plan reaches graduation in ${termLabel(est.term)}, ${terms === 1 ? 'one term' : `${terms} terms`} after the ${termLabel(target)} goal.`
      : `The plan reaches graduation by ${termLabel(est.term)}, in time for the ${termLabel(target)} goal.`,
  };
}

/** One line describing what changed, for the advisor's notifications. */
export function describeGoalChange(before = {}, after = {}) {
  const parts = [];
  if ((before.targetTerm ?? '') !== (after.targetTerm ?? '')) parts.push(after.targetTerm ? `graduate in ${termLabel(parseTermId(after.targetTerm))}` : 'no target graduation term');
  if ((before.minor ?? '') !== (after.minor ?? '')) parts.push(after.minor ? `minor or second interest: ${after.minor}` : 'no minor');
  return parts.join('; ');
}
