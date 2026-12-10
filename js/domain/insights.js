/*
  Insights for advisors, counted across all their students:
  common major changes, frequently chosen courses, minors of interest and
  students whose plans run past their target graduation term.
  Each student is { name, id, plan } where plan.majorChanges is
  [{ from, to, at }] and plan.goals is { targetTerm, minor }.
*/
import { categoryOf, findCourse } from './progress.js';
import { earnsCredit } from './grades.js';
import { graduationGoal } from './goals.js';
import { majorById } from '../data/majors.js';

const CHOSEN_KINDS = new Set(['major-elective', 'kent-core', 'general-elective']);

/** Students in a major, or everyone for 'all'. */
export function inMajor(students, majorId) {
  return majorId === 'all' ? students : students.filter((s) => s.plan.majorId === majorId);
}

/** From→to major switches, most common first. With a major filter, switches into or out of it. */
export function majorChangeCounts(students, majorId = 'all') {
  const counts = new Map();
  for (const s of students) {
    for (const c of s.plan.majorChanges ?? []) {
      if (majorId !== 'all' && c.from !== majorId && c.to !== majorId) continue;
      const key = `${c.from}>${c.to}`;
      const row = counts.get(key) ?? { from: c.from, to: c.to, count: 0, students: [] };
      row.count += 1;
      row.students.push(s.name);
      counts.set(key, row);
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}

/** Codes a major fixes (single or short-list slots), which every student takes and so aren't "chosen". */
function fixedCodes(major) {
  return new Set(major.requirements.filter((r) => r.type === 'slots').flatMap((r) => r.slots.flatMap((s) => s.options)));
}

/**
 * Courses students chose themselves (major electives, Kent Core and general
 * electives), counted once per student, most popular first.
 */
export function chosenCourseCounts(students, catalog) {
  const counts = new Map();
  for (const s of students) {
    const major = majorById(s.plan.majorId);
    const fixed = fixedCodes(major);
    const seen = new Set();
    for (const r of s.plan.records) {
      if (seen.has(r.code) || fixed.has(r.code)) continue;
      if (r.status === 'completed' && !earnsCredit(r.grade)) continue;
      const kind = categoryOf(r.code, major, catalog);
      if (!CHOSEN_KINDS.has(kind)) continue;
      seen.add(r.code);
      const row = counts.get(r.code) ?? { code: r.code, title: findCourse(catalog, r.code).title, count: 0, kinds: new Map() };
      row.count += 1;
      row.kinds.set(kind, (row.kinds.get(kind) ?? 0) + 1);
      counts.set(r.code, row);
    }
  }
  return [...counts.values()]
    .map((row) => ({ code: row.code, title: row.title, count: row.count, kind: [...row.kinds.entries()].sort((a, b) => b[1] - a[1])[0][0] }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
}

/** Minors or second interests students named, most common first (case-insensitive). */
export function minorCounts(students) {
  const counts = new Map();
  for (const s of students) {
    const minor = s.plan.goals?.minor?.trim();
    if (!minor) continue;
    const key = minor.toLowerCase();
    const row = counts.get(key) ?? { minor, count: 0 };
    row.count += 1;
    counts.set(key, row);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.minor.localeCompare(b.minor));
}

/** Students with a target graduation term, and whether their plan reaches it. Late ones first. */
export function graduationGoals(students, catalog, today = new Date()) {
  return students
    .map((s) => ({ student: s, goal: graduationGoal(s.plan, majorById(s.plan.majorId), catalog, today) }))
    .filter((x) => x.goal.status === 'late' || x.goal.status === 'on-track')
    .sort((a, b) => (b.goal.termsLate ?? 0) - (a.goal.termsLate ?? 0) || a.student.name.localeCompare(b.student.name));
}
