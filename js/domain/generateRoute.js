/*
  Generate route: drafts a semester-by-semester plan from the major's official
  Kent roadmap. Courses go in roadmap order; Kent Core, electives and general
  electives are added where the degree still needs them. Each term is filled up
  to the chosen load, and a course is only placed once its prerequisites,
  class standing and major limits are met by earlier terms.
*/
import { compareTerms, nextTerm, termId, termLabel } from './terms.js';
import { DEGREE_CREDITS, UPPER_NEEDED, courseNumber, evaluate, findCourse, isUpper, needsRetake, subjectOf } from './progress.js';
import { checkPrereqs } from './prereqs.js';
import { recordsIn, semesterFor } from './planOps.js';
import { LOAD_MAX, checkPlan } from './routeCheck.js';
import { CIVIC_PICKS, ECON_ELECTIVE_PICKS, GENERAL_ELECTIVE_PICKS, KENT_CORE_PICKS } from '../data/suggestions.js';

export const LOADS = {
  'part-time': { min: 3, max: 11, label: 'Part-time · 3–11 credits' },
  moderate: { min: 12, max: 15, label: 'Moderate · 12–15 credits' },
  heavy: { min: 16, max: 18, label: 'Heavy · 16–18 credits' },
};

export const MAX_ROUTE_TERMS = 18;

const TOKEN_REQ = { CIVIC: 'university', MATH: 'math-elective', MAJOR_ELECTIVE: 'major-electives', ECON_ELECTIVE: 'major-electives', ALLIED_ELECTIVE: 'allied-elective' };
const CODE = /^[A-Z]{2,4} \d{5}$/;

function stepTerms(start, steps) {
  let t = start;
  for (let i = 0; i < steps; i++) t = nextTerm(t);
  return t;
}

function inRange(term, from, through) {
  return compareTerms(term, from) >= 0 && (through === null || compareTerms(term, through) <= 0);
}

function withoutPlannedInRange(plan, from, through) {
  const termOf = new Map(plan.semesters.map((s) => [s.id, s.term]));
  return {
    ...plan,
    records: plan.records.filter((r) => {
      if (r.status !== 'planned') return true;
      const t = termOf.get(r.semesterId);
      return !t || !inRange(t, from, through);
    }),
  };
}

/** Can this student take the course at all? (Major limits, approval-only and internship courses are left to the student.) */
function suggestible(course, majorId) {
  if (!course.visible) return false;
  if (course.prereq?.approval) return false;
  if (courseNumber(course.code) % 100 === 92) return false;
  if (course.prereq?.majors && !course.prereq.majors.includes(majorId)) return false;
  if (course.prereq?.notMajors?.includes(majorId)) return false;
  return true;
}

/** The courses the degree still needs, each with a rank from the roadmap (lower goes first). */
function buildNeeds(working, major, catalog, retakeCodes) {
  const byCode = new Map(catalog.map((c) => [c.code, c]));
  const get = (code) => byCode.get(code) ?? findCourse(catalog, code);
  const recorded = new Set(working.records.filter((r) => !retakeCodes.has(r.code)).map((r) => r.code));
  const needs = [];
  const has = (code) => recorded.has(code) || needs.some((n) => n.code === code);
  const add = (code, rank, critical = false, after = null) => {
    const course = get(code);
    if (has(code) || !course.visible) return false;
    needs.push({ code, rank, critical, course, after });
    return true;
  };
  const hypothetical = () => ({ ...working, records: [...working.records.filter((r) => !retakeCodes.has(r.code)), ...needs.map((n) => ({ code: n.code, status: 'planned', semesterId: 'route' }))] });

  // Roadmap order: concrete courses now, placeholders resolved below.
  const tokens = [];
  const first = evaluate(working, major, catalog);
  const slotFilled = (code) =>
    first.requirements.some((r) => r.req.type === 'slots' && r.items.some((i) => i.options.includes(code) && i.status !== 'open' && i.status !== 'retake' && i.code !== code));
  major.roadmap.forEach((term, ti) =>
    term.forEach((item, pi) => {
      const critical = item.startsWith('!');
      const code = item.replace(/^!/, '');
      const rank = ti * 10 + pi;
      if (CODE.test(code)) {
        if (!slotFilled(code)) add(code, rank, critical);
      } else tokens.push({ token: code, rank, critical, used: false });
    }),
  );
  const takeToken = (kind, fallback) => {
    const t = tokens.find((x) => !x.used && x.token === kind);
    if (!t) return { rank: fallback, critical: false };
    t.used = true;
    return t;
  };

  // Required slots the roadmap doesn't name (or names a different option for).
  const tokenFor = Object.fromEntries(Object.entries(TOKEN_REQ).map(([k, v]) => [v, k]));
  let extra = 900;
  for (const r of evaluate(hypothetical(), major, catalog).requirements) {
    if (r.req.type !== 'slots') continue;
    for (const item of r.items) {
      if (item.status !== 'open' && item.status !== 'retake') continue;
      if (item.options.some(has)) continue;
      const options = item.options.map(get).filter((c) => suggestible(c, major.id));
      if (r.req.id === 'university' && item.options.some((o) => CIVIC_PICKS.includes(o))) options.sort((a, b) => CIVIC_PICKS.indexOf(a.code) - CIVIC_PICKS.indexOf(b.code));
      else options.sort((a, b) => a.credits - b.credits);
      const pick = options[0];
      if (!pick) continue;
      const slotToken = tokenFor[r.req.id];
      const t = slotToken ? takeToken(slotToken, extra++) : { rank: extra++, critical: false };
      add(pick.code, t.rank, t.critical);
    }
  }

  // Elective lists inside the major.
  for (const r of evaluate(hypothetical(), major, catalog).requirements) {
    if (r.req.type !== 'choose' || r.status !== 'open') continue;
    const openLine = r.items.find((i) => i.status === 'open');
    let short = openLine?.credits ?? 0;
    const listed = [...(r.req.from ?? []), ...(r.req.pattern ? ECON_ELECTIVE_PICKS : [])];
    const kind = r.req.id === 'allied-elective' ? 'ALLIED_ELECTIVE' : r.req.pattern ? 'ECON_ELECTIVE' : 'MAJOR_ELECTIVE';
    for (const code of listed) {
      if (short <= 0) break;
      const c = get(code);
      if (has(code) || !suggestible(c, major.id)) continue;
      // Don't take a course another major requirement already uses.
      const t = takeToken(kind, extra++);
      if (add(code, t.rank, t.critical)) short -= c.credits;
    }
  }

  // Kent Core categories.
  const kcoreRank = () => takeToken('KCORE', extra++);
  const pickFrom = (cats, pred = () => true) => {
    for (const cat of cats) for (const code of KENT_CORE_PICKS[cat] ?? []) if (!has(code) && pred(get(code))) return code;
    return null;
  };
  for (let guard = 0; guard < 30; guard++) {
    const reqs = evaluate(hypothetical(), major, catalog).requirements.filter((r) => r.req.type === 'kcore' && r.status === 'open');
    if (reqs.length === 0) break;
    const r = reqs[0];
    const missing = r.items.filter((i) => i.status === 'open').map((i) => i.label);
    let code = null;
    if (r.req.id === 'kcore-humanities') {
      if (missing.some((m) => /Fine Arts/.test(m))) code = pickFrom(['KFA']);
      else if (missing.some((m) => /Humanities/.test(m))) code = pickFrom(['KHUM']);
      else code = pickFrom(['KHUM', 'KFA']);
    } else if (r.req.id === 'kcore-social') {
      const subjects = new Set(r.items.filter((i) => i.code).map((i) => subjectOf(i.code)));
      code = pickFrom(['KSS'], (c) => !subjects.has(subjectOf(c.code)));
    } else if (r.req.id === 'kcore-science') {
      if (missing.some((m) => /laboratory/.test(m))) {
        // Take a lecture and its lab together.
        const list = KENT_CORE_PICKS.KBS;
        for (let i = 0; i < list.length - 1; i++) {
          if (get(list[i + 1]).lab && !has(list[i]) && !has(list[i + 1])) {
            const t1 = kcoreRank();
            add(list[i], t1.rank, t1.critical);
            add(list[i + 1], t1.rank + 0.5, false, list[i]);
            code = 'done';
            break;
          }
          if (get(list[i + 1]).lab && has(list[i]) && !has(list[i + 1])) {
            const t = kcoreRank();
            add(list[i + 1], t.rank, t.critical);
            code = 'done';
            break;
          }
        }
      } else code = pickFrom(['KBS'], (c) => !c.lab);
    } else code = pickFrom(['KHUM', 'KFA', 'KSS', 'KADL']);
    if (!code) break;
    if (code === 'done') continue;
    const t = kcoreRank();
    add(code, t.rank, t.critical);
  }

  // General electives until 120 credits and 39 upper-division.
  const generals = [...GENERAL_ELECTIVE_PICKS.filter((c) => isUpper(c)), ...GENERAL_ELECTIVE_PICKS.filter((c) => !isUpper(c)), ...Object.values(KENT_CORE_PICKS).flat()];
  for (const code of generals) {
    const s = evaluate(hypothetical(), major, catalog).summary;
    const total = s.completed + s.inProgress + s.planned;
    if (total >= DEGREE_CREDITS && s.upper.mapped >= UPPER_NEEDED) break;
    const c = get(code);
    if (has(code) || !suggestible(c, major.id)) continue;
    if (total >= DEGREE_CREDITS && !isUpper(code)) continue;
    const t = takeToken('GEN_ELECTIVE', extra++);
    add(code, t.rank, t.critical);
  }

  return needs.sort((a, b) => a.rank - b.rank);
}

export function generateRoute(plan, major, catalog, settings) {
  const termCount =
    settings.scope === 'next' ? 1 : settings.scope === 'count' ? Math.max(1, Math.min(MAX_ROUTE_TERMS, Math.round(settings.count))) : MAX_ROUTE_TERMS;
  const replaceFrom = settings.startTerm;
  const replaceThrough = settings.scope === 'degree' ? null : stepTerms(settings.startTerm, termCount - 1);
  const { max } = LOADS[settings.load];
  const base = { replaceFrom, replaceThrough, warnings: [], unplaced: [], retakes: [], criticalLate: [], totalCredits: 0 };

  let working = withoutPlannedInRange(plan, replaceFrom, replaceThrough);
  const retakeCodes = new Set(
    working.records
      .filter((r) => {
        const minGrade = major.requirements.flatMap((q) => q.slots ?? []).find((s) => s.options.includes(r.code))?.minGrade;
        return needsRetake(r, minGrade);
      })
      .map((r) => r.code),
  );
  const needs = buildNeeds(working, major, catalog, retakeCodes);

  if (needs.length === 0) {
    const r = evaluate(working, major, catalog);
    const open = r.requirements.filter((x) => x.status === 'open');
    return {
      ...base,
      semesters: [],
      remainingAfter: Math.max(0, DEGREE_CREDITS - (r.summary.completed + r.summary.inProgress + r.summary.planned)),
      reason: open.length
        ? `PATHWAY couldn’t find courses to fill ${open.map((x) => x.req.name).join(', ')}. Add a course by hand or ask your advisor.`
        : 'Your plan already covers every requirement and 120 credits, so there is nothing left to place.',
    };
  }

  // Retakes replace the failed attempt.
  working = { ...working, records: working.records.filter((r) => !retakeCodes.has(r.code)) };

  const remaining = [...needs];
  const semesters = [];
  let term = settings.startTerm.season === 'Summer' ? nextTerm(settings.startTerm) : settings.startTerm;
  let emptyStreak = 0;
  for (let i = 0; i < termCount && remaining.length > 0; i++) {
    const at = semesterFor(working, term);
    working = at.plan;
    const semesterId = at.semesterId;
    let load = recordsIn(working, semesterId).reduce((s, r) => s + findCourse(catalog, r.code).credits, 0);
    const placed = [];
    let credits = 0;
    // Critical roadmap courses that are due by this term go first.
    const termIndex = working.semesters.filter((s) => s.term.season !== 'Summer' && compareTerms(s.term, term) < 0 && working.records.some((r) => r.semesterId === s.id)).length;
    const due = (n) => n.critical && Math.floor(n.rank / 10) <= termIndex;
    const order = [...remaining.filter(due), ...remaining.filter((n) => !due(n))];
    for (const need of order) {
      if (load + need.course.credits > max) continue;
      // A lab goes in the same term as its lecture or later.
      if (need.after && !placed.includes(need.after) && !working.records.some((r) => r.code === need.after)) continue;
      const trial = { ...working, records: [...working.records, ...placed.map((code) => ({ code, status: 'planned', semesterId }))] };
      const res = checkPrereqs(need.course, trial, semesterId, catalog);
      // GPA can't be predicted, so the route assumes it stays at 2.000 or higher.
      if (res.missing.some((m) => !/ overall GPA/.test(m))) continue;
      placed.push(need.code);
      load += need.course.credits;
      credits += need.course.credits;
    }
    if (placed.length > 0) {
      working = { ...working, records: [...working.records, ...placed.map((code) => ({ code, status: 'planned', semesterId }))] };
      for (const code of placed) remaining.splice(remaining.findIndex((n) => n.code === code), 1);
      semesters.push({ term, courses: placed, credits });
      emptyStreak = 0;
    } else if (++emptyStreak >= 2) break;
    term = nextTerm(term);
  }

  // A short last term: move its courses into earlier route terms with room (up to 2 over the load, never past 18).
  const last = semesters.at(-1);
  if (semesters.length > 1 && remaining.length === 0 && last.credits < LOADS[settings.load].min) {
    const cap = Math.min(max + 2, LOAD_MAX);
    let trial = working;
    const moves = [];
    for (const code of last.courses) {
      const course = findCourse(catalog, code);
      const target = semesters.slice(0, -1).find((s) => {
        if (s.credits + course.credits + moves.filter((m) => m.sem === s).reduce((n, m) => n + m.credits, 0) > cap) return false;
        const id = termId(s.term);
        const moved = { ...trial, records: trial.records.map((r) => (r.code === code ? { ...r, semesterId: id } : r)) };
        return checkPrereqs(course, moved, id, catalog).missing.every((m) => / overall GPA/.test(m));
      });
      if (!target) break;
      moves.push({ code, sem: target, credits: course.credits });
      trial = { ...trial, records: trial.records.map((r) => (r.code === code ? { ...r, semesterId: termId(target.term) } : r)) };
    }
    if (moves.length === last.courses.length) {
      for (const m of moves) {
        m.sem.courses.push(m.code);
        m.sem.credits += m.credits;
      }
      semesters.pop();
      working = { ...trial, semesters: trial.semesters.filter((s) => termId(s.term) !== termId(last.term)) };
    }
  }

  // Critical roadmap courses placed later than Kent recommends.
  const order = working.semesters.filter((s) => s.term.season !== 'Summer').sort((a, b) => compareTerms(a.term, b.term));
  const termNumber = (code) => {
    const r = working.records.find((x) => x.code === code);
    return order.findIndex((s) => s.id === r?.semesterId) + 1;
  };
  const criticalLate = needs.filter((n) => n.critical && !remaining.includes(n) && termNumber(n.code) > Math.floor(n.rank / 10) + 1).map((n) => n.code);

  const proposedIds = new Set(semesters.map((s) => termId(s.term)));
  const warnings = checkPlan(working, catalog).filter((w) => proposedIds.has(w.semesterId));
  const after = evaluate(working, major, catalog).summary;
  return {
    ...base,
    semesters,
    totalCredits: semesters.reduce((s, x) => s + x.credits, 0),
    remainingAfter: Math.max(0, DEGREE_CREDITS - (after.completed + after.inProgress + after.planned)),
    warnings,
    unplaced: remaining.map((n) => n.code),
    retakes: semesters.flatMap((s) => s.courses).filter((c) => retakeCodes.has(c)),
    criticalLate,
    ...(semesters.length === 0
      ? { reason: `None of the remaining courses can start in ${termLabel(term)} yet: their prerequisites or class standing don’t line up.` }
      : {}),
  };
}

export function applyRoute(plan, proposal) {
  const { replaceFrom, replaceThrough } = proposal;
  const retakes = new Set(proposal.retakes ?? []);
  let next = withoutPlannedInRange({ ...plan, records: plan.records.filter((r) => !retakes.has(r.code)) }, replaceFrom, replaceThrough);
  const proposedIds = new Set();
  for (const s of proposal.semesters) {
    const at = semesterFor(next, s.term);
    next = at.plan;
    proposedIds.add(at.semesterId);
    const have = new Set(next.records.map((r) => r.code));
    next = {
      ...next,
      records: [...next.records, ...s.courses.filter((c) => !have.has(c)).map((code) => ({ code, status: 'planned', semesterId: at.semesterId }))],
    };
  }
  const semesters = next.semesters.filter(
    (sem) => !inRange(sem.term, replaceFrom, replaceThrough) || proposedIds.has(sem.id) || next.records.some((r) => r.semesterId === sem.id),
  );
  return { ...next, semesters, revision: plan.revision + 1 };
}
