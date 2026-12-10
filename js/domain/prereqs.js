/*
  Prerequisites from Kent's catalog: earlier courses (with grade minimums),
  class standing, a declared major and a minimum GPA.
*/
import { earnsCredit, gpa, meetsMinimum } from './grades.js';
import { compareTerms } from './terms.js';
import { findCourse } from './progress.js';
import { MAJORS } from '../data/majors.js';

export const STANDING_CREDITS = { sophomore: 30, junior: 60, senior: 90 };

/** Kent's class standing by earned credits. */
export function standingFor(credits) {
  if (credits >= 90) return 'senior';
  if (credits >= 60) return 'junior';
  if (credits >= 30) return 'sophomore';
  return 'freshman';
}

function termOf(plan, semesterId) {
  return plan.semesters.find((s) => s.id === semesterId)?.term;
}

function isEarlier(plan, recordSemesterId, semesterId) {
  const target = termOf(plan, semesterId);
  const t = termOf(plan, recordSemesterId);
  if (!target) return true;
  return t ? compareTerms(t, target) < 0 : false;
}

/** Credits the student will have before a term starts: completed ones, plus in-progress and planned courses in earlier terms. */
export function creditsBefore(plan, semesterId, catalog) {
  return plan.records
    .filter((r) => isEarlier(plan, r.semesterId, semesterId) && (r.status !== 'completed' || earnsCredit(r.grade)))
    .reduce((s, r) => s + findCourse(catalog, r.code).credits, 0);
}

export function describeItem(item) {
  return item.minGrade ? `${item.code} (${item.minGrade} or better)` : item.code;
}

export function describeGroup(group) {
  return group.map(describeItem).join(' or ');
}

function majorNames(ids) {
  const names = ids.map((id) => MAJORS.find((m) => m.id === id)?.name ?? id);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0];
}

/** Every prerequisite in plain words, for course pages. */
export function describePrereqs(course) {
  const p = course.prereq;
  if (!p) return [];
  const parts = (p.courses ?? []).map(describeGroup);
  if (p.standing) parts.push(`${p.standing[0].toUpperCase()}${p.standing.slice(1)} standing (${STANDING_CREDITS[p.standing]}+ credits)`);
  if (p.majors) parts.push(`${majorNames(p.majors)} ${p.orMinor ? 'majors and minors' : 'majors'} only`);
  if (p.notMajors) parts.push(`Not open to ${majorNames(p.notMajors)} majors`);
  if (p.minGpa) parts.push(`A ${p.minGpa.toFixed(3)} overall GPA`);
  if (p.approval) parts.push('Special approval from the department');
  return parts;
}

/**
 * Checks a course's prerequisites for a given semester of a plan.
 * missing: sentences describing unmet prerequisites; pending: courses that will meet one once finished.
 */
export function checkPrereqs(course, plan, semesterId, catalog) {
  const p = course.prereq ?? {};
  const missing = [];
  const pending = [];
  const notes = [];

  const stateOf = (item) => {
    const r = plan.records.find((x) => x.code === item.code);
    if (!r || !isEarlier(plan, r.semesterId, semesterId)) return 'unmet';
    if (r.status !== 'completed') return 'pending';
    if (r.grade === 'Unknown' && item.minGrade) return 'pending';
    if (!r.grade || r.grade === 'Unknown') return earnsCredit(r.grade) ? 'met' : 'unmet';
    return meetsMinimum(r.grade, item.minGrade) ? 'met' : 'unmet';
  };

  for (const group of p.courses ?? []) {
    const states = group.map((item) => ({ item, state: stateOf(item) }));
    if (states.some((s) => s.state === 'met')) continue;
    const waiting = states.find((s) => s.state === 'pending');
    if (waiting) pending.push(waiting.item);
    else missing.push(describeGroup(group));
  }

  if (p.standing) {
    const have = creditsBefore(plan, semesterId, catalog);
    const need = STANDING_CREDITS[p.standing];
    if (have < need) missing.push(`${p.standing} standing (${need} credits) by then; you’ll have ${have}`);
  }

  if (p.majors && !p.majors.includes(plan.majorId)) missing.push(`is for ${majorNames(p.majors)} ${p.orMinor ? 'majors and minors' : 'majors'}`);
  if (p.notMajors?.includes(plan.majorId)) missing.push(`isn’t open to ${majorNames(p.notMajors)} majors`);

  if (p.minGpa) {
    const graded = plan.records.filter((r) => r.status === 'completed').map((r) => ({ grade: r.grade, credits: findCourse(catalog, r.code).credits }));
    const current = gpa(graded);
    if (current !== null && current < p.minGpa) missing.push(`a ${p.minGpa.toFixed(3)} overall GPA (yours is ${current.toFixed(2)})`);
  }

  if (p.approval) notes.push('needs special approval from the department');

  return { ok: missing.length === 0, missing, pending, notes };
}
