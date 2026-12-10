/* Problems in a plan's upcoming semesters, written for students. */
import { checkPrereqs } from './prereqs.js';
import { findCourse } from './progress.js';
import { recordsIn, semesterState } from './planOps.js';
import { termLabel } from './terms.js';

export const FULL_TIME_MIN = 12;
export const LOAD_MAX = 18;

/** Warnings for one planned course in one semester. */
export function courseWarnings(course, plan, semesterId, catalog) {
  const out = [];
  const sem = plan.semesters.find((s) => s.id === semesterId);
  const when = sem ? termLabel(sem.term) : 'then';
  if (!course.visible) {
    out.push({ kind: 'hidden', semesterId, courseCode: course.code, message: `${course.code} is no longer offered. Swap it for another course.` });
  }
  const pre = checkPrereqs(course, plan, semesterId, catalog);
  // An advisor can waive the courses a class requires (see suggestions.js).
  const waived = plan.records.some((r) => r.code === course.code && r.waived);
  for (const m of pre.missing) {
    if (m.startsWith('is for ') || m.startsWith('isn’t open')) out.push({ kind: 'major', semesterId, courseCode: course.code, message: `${course.code} ${m}.` });
    else if (/ standing \(/.test(m)) out.push({ kind: 'standing', semesterId, courseCode: course.code, message: `${course.code} needs ${m.replace(' by then', ` by ${when}`)}.` });
    else if (/ overall GPA/.test(m)) out.push({ kind: 'gpa', semesterId, courseCode: course.code, message: `${course.code} needs ${m}.` });
    else if (!waived) out.push({ kind: 'prerequisite', semesterId, courseCode: course.code, message: `${course.code} needs ${m} in an earlier semester.` });
  }
  for (const item of pre.pending) {
    const rec = plan.records.find((r) => r.code === item.code);
    if (!item.minGrade || rec?.status !== 'completed') continue;
    out.push({
      kind: 'grade-pending',
      semesterId,
      courseCode: course.code,
      message: `Record your grade in ${item.code}. ${course.code} needs a ${item.minGrade} or better in it.`,
    });
  }
  return out;
}

export function checkPlan(plan, catalog) {
  const out = [];
  for (const sem of plan.semesters) {
    const state = semesterState(plan, sem.id);
    if (state === 'completed' || state === 'empty') continue;
    const records = recordsIn(plan, sem.id);
    for (const r of records) {
      if (r.status !== 'planned') continue;
      out.push(...courseWarnings(findCourse(catalog, r.code), plan, sem.id, catalog));
    }
    if (state !== 'planned') continue;
    const credits = records.reduce((s, r) => s + findCourse(catalog, r.code).credits, 0);
    if (credits < FULL_TIME_MIN && sem.term.season !== 'Summer') {
      out.push({ kind: 'underload', semesterId: sem.id, message: `${credits} credits planned. Full-time study is ${FULL_TIME_MIN} or more.` });
    } else if (credits > LOAD_MAX) {
      out.push({
        kind: 'overload',
        semesterId: sem.id,
        message: `${credits} credits planned. Kent’s limit is ${LOAD_MAX}; with a 2.5+ GPA and 12 Kent credits you can register for up to 19–21, or ask your advisor.`,
      });
    }
  }
  return out;
}
