/*
  Degree progress: how a student's courses meet their major's requirements.

  Kent lets one course satisfy more than one requirement (COMM 15000 is a
  business requirement and Kent Core Additional), so every requirement is
  checked on its own, while credits count only once toward the 120.
  Inside the major, a course counts toward one major requirement only.
*/
import { earnsCredit, gpa, meetsMinimum } from './grades.js';
import { compareTerms, nextTerm, upcomingTerm } from './terms.js';
import { COURSES } from '../data/catalog.js';

export const DEGREE_CREDITS = 120;
export const UPPER_NEEDED = 39;
const TYPICAL_LOAD = 15;

const STATUS_RANK = { completed: 0, 'in-progress': 1, planned: 2 };
const KCORE_NAMES = {
  KCMP: 'Composition',
  KMCR: 'Mathematics and Critical Reasoning',
  KHUM: 'Humanities',
  KFA: 'Fine Arts',
  KSS: 'Social Sciences',
  KBS: 'Basic Sciences',
  KADL: 'Kent Core Additional',
};

export function findCourse(catalog, code) {
  return (
    catalog.find((c) => c.code === code) ?? {
      code,
      title: 'Course not in the catalog',
      credits: 3,
      visible: false,
    }
  );
}

export function courseNumber(code) {
  return Number(code.split(' ')[1]) || 0;
}

/** Upper-division courses are numbered 30000–49999. */
export function isUpper(code) {
  const n = courseNumber(code);
  return n >= 30000 && n < 50000;
}

export function subjectOf(code) {
  return code.split(' ')[0];
}

/** Does a recorded course count? Planned and in-progress always do; completed needs a credit-earning grade. */
function counts(record) {
  return record.status !== 'completed' || earnsCredit(record.grade);
}

/** A completed grade that meets a minimum. Unknown grades are given the benefit of the doubt for counting. */
function gradeOk(record, minGrade) {
  if (record.status !== 'completed') return true;
  if (!earnsCredit(record.grade)) return false;
  if (!minGrade || !record.grade || record.grade === 'Unknown') return true;
  return meetsMinimum(record.grade, minGrade);
}

/** A completed course that earns no credit toward a requirement (an F, or a grade under the course minimum). */
export function needsRetake(record, minGrade) {
  if (record.status !== 'completed' || !record.grade || record.grade === 'Unknown') return false;
  return !earnsCredit(record.grade) || (minGrade ? !meetsMinimum(record.grade, minGrade) : false);
}

function bestRecord(records) {
  return [...records].sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status])[0];
}

function statusFor(records) {
  if (records.length === 0) return 'open';
  return bestRecord(records).status;
}

function overall(parts) {
  if (parts.every((p) => p === 'completed' || p === 'met')) return 'met';
  if (parts.some((p) => p === 'open' || p === 'retake')) return 'open';
  if (parts.some((p) => p === 'in-progress')) return 'in-progress';
  return 'planned';
}

function matchesPattern(code, pattern) {
  if (!pattern) return false;
  return pattern.prefixes.includes(subjectOf(code)) && courseNumber(code) >= pattern.minNumber && !(pattern.exclude ?? []).includes(code);
}

/** Codes a requirement can take, for categorising courses and picking electives. */
export function requirementAccepts(req, course) {
  if (req.type === 'slots') return req.slots.some((s) => s.options.includes(course.code));
  if (req.type === 'choose') return (req.from ?? []).includes(course.code) || matchesPattern(course.code, req.pattern);
  if (req.type === 'kcore') return Boolean(course.kcore && req.attrs.includes(course.kcore));
  return false;
}

function evaluateSlots(req, recordsByCode, catalog, claimed) {
  const items = req.slots.map((s) => {
    const label = s.options.join(' or ');
    const candidates = s.options.flatMap((code) => recordsByCode.get(code) ?? []).filter((r) => !claimed?.has(r.code));
    const usable = candidates.filter((r) => counts(r) && gradeOk(r, s.minGrade));
    const failed = candidates.filter((r) => needsRetake(r, s.minGrade));
    const chosen = usable.length ? bestRecord(usable) : failed[0];
    if (chosen && claimed && usable.length) claimed.add(chosen.code);
    const status = usable.length ? chosen.status : failed.length ? 'retake' : 'open';
    const course = findCourse(catalog, chosen?.code ?? s.options[0]);
    return { label, code: chosen?.code ?? s.options[0], options: s.options, minGrade: s.minGrade, status, grade: chosen?.grade, credits: course.credits };
  });
  const needed = items.reduce((sum, i) => sum + i.credits, 0);
  const doneCredits = items.filter((i) => i.status === 'completed').reduce((sum, i) => sum + i.credits, 0);
  return { status: overall(items.map((i) => i.status)), done: doneCredits, needed, items };
}

function evaluateChoose(req, records, catalog, claimed) {
  const pool = records
    .filter((r) => !claimed.has(r.code) && requirementAccepts(req, findCourse(catalog, r.code)) && counts(r) && gradeOk(r, req.minGrade))
    .sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status]);
  const items = [];
  let mapped = 0;
  let doneCredits = 0;
  for (const r of pool) {
    if (mapped >= req.credits) break;
    const course = findCourse(catalog, r.code);
    claimed.add(r.code);
    mapped += course.credits;
    if (r.status === 'completed') doneCredits += course.credits;
    items.push({ label: r.code, code: r.code, status: r.status, grade: r.grade, credits: course.credits });
  }
  if (mapped < req.credits) items.push({ label: `${req.credits - mapped} more credits`, status: 'open', credits: req.credits - mapped });
  const status = mapped < req.credits ? 'open' : doneCredits >= req.credits ? 'met' : overall(items.map((i) => i.status));
  return { status, done: Math.min(doneCredits, req.credits), needed: req.credits, items };
}

function evaluateKcore(req, records, catalog) {
  const pool = records
    .map((r) => ({ r, course: findCourse(catalog, r.code) }))
    .filter(({ r, course }) => course.kcore && req.attrs.includes(course.kcore) && counts(r));
  const sum = (list) => list.reduce((s, x) => s + x.course.credits, 0);
  const completed = pool.filter((x) => x.r.status === 'completed');
  const check = (list) => {
    const missing = [];
    const credits = sum(list);
    if (credits < req.credits) missing.push(`${req.credits - credits} more credits`);
    for (const attr of req.oneEach ?? []) if (!list.some((x) => x.course.kcore === attr)) missing.push(`Needs a ${KCORE_NAMES[attr]} course`);
    if (req.distinctSubjects && new Set(list.map((x) => subjectOf(x.course.code))).size < req.distinctSubjects)
      missing.push(`Needs courses from ${req.distinctSubjects} different subjects`);
    if (req.labRequired && !list.some((x) => x.course.lab)) missing.push('Needs a laboratory course');
    return missing;
  };
  const missingAll = check(pool);
  const missingDone = check(completed);
  const items = pool
    .sort((a, b) => STATUS_RANK[a.r.status] - STATUS_RANK[b.r.status])
    .map(({ r, course }) => ({ label: r.code, code: r.code, status: r.status, grade: r.grade, credits: course.credits }));
  for (const m of missingAll) items.push({ label: m, status: 'open' });
  const status = missingDone.length === 0 ? 'met' : missingAll.length ? 'open' : overall(items.map((i) => i.status));
  return { status, done: Math.min(sum(completed), req.credits), needed: req.credits, items };
}

function uniqueRecords(plan) {
  const seen = new Map();
  for (const r of plan.records) seen.set(r.code, r);
  return [...seen.values()];
}

function creditsOf(records, catalog, status) {
  return records.filter((r) => r.status === status && counts(r)).reduce((s, r) => s + findCourse(catalog, r.code).credits, 0);
}

export function evaluate(plan, major, catalog) {
  const records = uniqueRecords(plan);
  const recordsByCode = new Map();
  for (const r of records) recordsByCode.set(r.code, [...(recordsByCode.get(r.code) ?? []), r]);
  const majorClaimed = new Set();

  const completed = creditsOf(records, catalog, 'completed');
  const inProgress = creditsOf(records, catalog, 'in-progress');
  const planned = creditsOf(records, catalog, 'planned');
  const upperOf = (statuses) =>
    records.filter((r) => statuses.includes(r.status) && counts(r) && isUpper(r.code)).reduce((s, r) => s + findCourse(catalog, r.code).credits, 0);

  const usedElsewhere = new Set();
  const requirements = major.requirements.map((req) => {
    let result;
    const inMajor = req.kind === 'major' || req.kind === 'major-elective';
    if (req.type === 'slots') result = evaluateSlots(req, recordsByCode, catalog, inMajor ? majorClaimed : null);
    else if (req.type === 'choose') result = evaluateChoose(req, records, catalog, majorClaimed);
    else if (req.type === 'kcore') result = evaluateKcore(req, records, catalog);
    else result = null;
    if (result) for (const i of result.items) if (i.code && i.status !== 'open' && i.status !== 'retake') usedElsewhere.add(i.code);
    return { req, ...(result ?? {}) };
  });

  // General electives and totals: reach 120 credits with 39 upper-division.
  const mappedTotal = completed + inProgress + planned;
  const upper = { completed: upperOf(['completed']), mapped: upperOf(['completed', 'in-progress', 'planned']), needed: UPPER_NEEDED };
  const general = requirements.find((r) => r.req.type === 'general');
  if (general) {
    const extras = records.filter((r) => counts(r) && !usedElsewhere.has(r.code));
    general.items = [
      ...extras.map((r) => ({ label: r.code, code: r.code, status: r.status, grade: r.grade, credits: findCourse(catalog, r.code).credits })),
      ...(mappedTotal < DEGREE_CREDITS ? [{ label: `${DEGREE_CREDITS - mappedTotal} more credits to reach 120`, status: 'open' }] : []),
      ...(upper.mapped < UPPER_NEEDED ? [{ label: `${UPPER_NEEDED - upper.mapped} more upper-division credits to reach 39`, status: 'open' }] : []),
    ];
    general.done = Math.min(completed, DEGREE_CREDITS);
    general.needed = DEGREE_CREDITS;
    general.status =
      completed >= DEGREE_CREDITS && upper.completed >= UPPER_NEEDED ? 'met' : mappedTotal >= DEGREE_CREDITS && upper.mapped >= UPPER_NEEDED ? (inProgress ? 'in-progress' : 'planned') : 'open';
  }

  const graded = records.filter((r) => r.status === 'completed').map((r) => ({ grade: r.grade, credits: findCourse(catalog, r.code).credits }));
  const counted = requirements.filter((r) => r.req.type !== 'general' && r.req.id !== 'kcore-total');
  const requiredNeeded = counted.reduce((s, r) => s + r.needed, 0);
  const requiredDone = counted.reduce((s, r) => s + Math.min(r.done, r.needed), 0);
  const remaining = Math.max(0, DEGREE_CREDITS - completed);

  return {
    requirements,
    summary: {
      total: DEGREE_CREDITS,
      completed,
      inProgress,
      planned,
      remaining,
      earnedPct: Math.min(100, Math.round((completed / DEGREE_CREDITS) * 100)),
      mappedPct: Math.min(100, Math.round((mappedTotal / DEGREE_CREDITS) * 100)),
      upper,
      gpa: gpa(graded),
      coursesRemaining: Math.ceil(remaining / 3),
      requirementsMet: requirements.filter((r) => r.status === 'met').length,
      requirementsTotal: requirements.length,
      requirementPct: requiredNeeded ? Math.round((requiredDone / requiredNeeded) * 100) : 0,
      openRequiredCredits: requiredNeeded - requiredDone,
    },
  };
}

/** The kind of requirement a course counts toward in this major, for labels and colours. */
export function categoryOf(code, major, catalog = COURSES) {
  const course = findCourse(catalog, code);
  const order = ['major', 'major-elective', 'business', 'kent-core', 'university'];
  for (const kind of order) {
    for (const req of major.requirements.filter((r) => r.kind === kind)) {
      if (req.type === 'kcore') {
        if (course.kcore && req.attrs.includes(course.kcore)) return kind;
        continue;
      }
      if (requirementAccepts(req, course)) return kind;
    }
  }
  return 'general-elective';
}

/** Graduation term: the last planned term once everything is mapped, otherwise a projection at 15 credits a term. */
export function estimateGraduation(plan, major, catalog, today = new Date()) {
  if (plan.records.length === 0) return { term: null, projected: false };
  const withRecords = plan.semesters.filter((s) => plan.records.some((r) => r.semesterId === s.id)).sort((a, b) => compareTerms(a.term, b.term));
  const last = withRecords.at(-1);
  if (!last) return { term: null, projected: false };
  const { requirements, summary } = evaluate(plan, major, catalog);
  const mapped = summary.completed + summary.inProgress + summary.planned;
  if (requirements.every((r) => r.status !== 'open')) return { term: last.term, projected: false };
  const openRequired = requirements
    .filter((r) => r.req.type === 'slots' || r.req.type === 'choose')
    .flatMap((r) => r.items)
    .reduce((s, i) => s + (i.status === 'open' || i.status === 'retake' ? (i.credits ?? 0) : 0), 0);
  let left = Math.max(1, DEGREE_CREDITS - mapped, mapped >= DEGREE_CREDITS ? openRequired : 0);
  // Room in upcoming terms up to the last planned one is used first; then new terms are added.
  const upcoming = upcomingTerm(today);
  const creditsAt = (t) => {
    const ids = plan.semesters.filter((s) => compareTerms(s.term, t) === 0).map((s) => s.id);
    return plan.records.filter((r) => ids.includes(r.semesterId)).reduce((n, r) => n + findCourse(catalog, r.code).credits, 0);
  };
  for (let t = upcoming; compareTerms(t, last.term) <= 0; t = nextTerm(t)) left -= Math.max(0, TYPICAL_LOAD - creditsAt(t));
  if (left <= 0) return { term: last.term, projected: true };
  let term = nextTerm(last.term);
  if (compareTerms(term, upcoming) < 0) term = upcoming;
  for (left -= TYPICAL_LOAD; left > 0; left -= TYPICAL_LOAD) term = nextTerm(term);
  return { term, projected: true };
}

export const KCORE_LABELS = KCORE_NAMES;

/** The lowest grade the major accepts for a course, if it sets one. */
export function minGradeFor(major, code, catalog = COURSES) {
  for (const req of major.requirements) {
    const slot = req.slots?.find((s) => s.options.includes(code));
    if (slot?.minGrade) return slot.minGrade;
    if (req.type === 'choose' && req.minGrade && requirementAccepts(req, findCourse(catalog, code))) return req.minGrade;
  }
  return undefined;
}
