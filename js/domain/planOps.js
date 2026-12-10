import { compareTerms, currentTerm, nextTerm, termId, upcomingTerm } from './terms.js';
function bump(plan, changes) {
  return { ...plan, ...changes, revision: plan.revision + 1 };
}
function sortSemesters(semesters) {
  return [...semesters].sort((a, b) => compareTerms(a.term, b.term));
}
function upsert(records, record) {
  const i = records.findIndex((r) => r.code === record.code);
  if (i === -1)
    return [...records, record];
  const next = [...records];
  next[i] = record;
  return next;
}
export function recordFor(plan, code) {
  return plan.records.find((r) => r.code === code);
}
export function recordsIn(plan, semesterId) {
  return plan.records.filter((r) => r.semesterId === semesterId);
}
export function semesterById(plan, semesterId) {
  return plan.semesters.find((s) => s.id === semesterId);
}
export function buildInitialPlan(input, today) {
  const terms = new Map();
  for (const c of input.completed)
    terms.set(termId(c.term), c.term);
  const upcoming = upcomingTerm(today);
  terms.set(termId(upcoming), upcoming);
  const semesters = sortSemesters([...terms.entries()].map(([id, term]) => ({ id, term })));
  const records = input.completed.map((c) => ({
    code: c.code,
    status: 'completed',
    grade: c.grade,
    semesterId: termId(c.term),
  }));
  return { name: input.name.trim(), school: 'kent-state', majorId: input.majorId, semesters, records, revision: 1 };
}
export function semesterFor(plan, term) {
  const id = termId(term);
  if (plan.semesters.some((s) => s.id === id))
    return { plan, semesterId: id };
  return { plan: bump(plan, { semesters: sortSemesters([...plan.semesters, { id, term }]) }), semesterId: id };
}
export function addCourse(plan, code, semesterId) {
  if (recordFor(plan, code))
    return plan;
  return bump(plan, { records: [...plan.records, { code, status: 'planned', semesterId }] });
}
export function moveCourse(plan, code, semesterId) {
  const record = recordFor(plan, code);
  if (!record || record.semesterId === semesterId)
    return plan;
  return bump(plan, { records: upsert(plan.records, { ...record, semesterId }) });
}
export function removeCourse(plan, code) {
  if (!recordFor(plan, code))
    return plan;
  return bump(plan, { records: plan.records.filter((r) => r.code !== code) });
}
export function setStatus(plan, code, update, today) {
  switch (update.status) {
    case 'not-planned':
      return removeCourse(plan, code);
    case 'planned':
      return bump(plan, { records: upsert(plan.records, { code, status: 'planned', semesterId: update.semesterId }) });
    case 'in-progress': {
      const { plan: withTerm, semesterId } = semesterFor(plan, currentTerm(today));
      return bump(withTerm, { records: upsert(withTerm.records, { code, status: 'in-progress', semesterId }) });
    }
    case 'completed': {
      const { plan: withTerm, semesterId } = semesterFor(plan, update.term);
      return bump(withTerm, {
        records: upsert(withTerm.records, { code, status: 'completed', grade: update.grade, semesterId }),
      });
    }
  }
}
export function addSemester(plan, includeSummer = false, today = new Date()) {
  const upcoming = upcomingTerm(today);
  const last = plan.semesters.at(-1);
  let term = last ? nextTerm(last.term, includeSummer) : upcoming;
  if (compareTerms(term, upcoming) < 0)
    term = upcoming;
  return semesterFor(plan, term).plan;
}
export function removeSemester(plan, semesterId) {
  if (recordsIn(plan, semesterId).length > 0)
    return plan;
  if (!semesterById(plan, semesterId))
    return plan;
  return bump(plan, { semesters: plan.semesters.filter((s) => s.id !== semesterId) });
}
export function changeMajor(plan, majorId) {
  if (plan.majorId === majorId)
    return plan;
  return bump(plan, { majorId });
}
export function semesterState(plan, semesterId) {
  const records = recordsIn(plan, semesterId);
  if (records.length === 0)
    return 'empty';
  if (records.every((r) => r.status === 'completed'))
    return 'completed';
  if (records.some((r) => r.status === 'in-progress'))
    return 'in-progress';
  return 'planned';
}
/** The first upcoming semester that can still take new courses. */
export function defaultTargetSemester(plan, today) {
  const upcoming = upcomingTerm(today);
  const s = plan.semesters.find((sem) => compareTerms(sem.term, upcoming) >= 0 && semesterState(plan, sem.id) !== 'completed');
  return s?.id ?? null;
}
/** Semesters that new courses may be added to. */
export function plannableSemesters(plan, today) {
  const upcoming = upcomingTerm(today);
  return plan.semesters.filter((s) => compareTerms(s.term, upcoming) >= 0);
}
