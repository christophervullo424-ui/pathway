/* Clearly fictional students for the guest advisor workspace. */
import { applyRoute, generateRoute } from '../domain/generateRoute.js';
import { semesterFor } from '../domain/planOps.js';
import { compareTerms, currentTerm } from '../domain/terms.js';
import { COURSES } from './catalog.js';
import { KENT_CORE_PICKS } from './suggestions.js';
import { majorById } from './majors.js';

export const ADVISOR_NAME = 'Jordan Hayes';

const SEEDS = [
  { id: 'a01', name: 'Maya Thompson', studentId: '900512384', majorId: 'marketing', startYear: 2024, status: 'needs-review', submittedAt: '2026-11-12T15:20:00Z', comments: [{ author: 'student', text: 'Could I take Digital Marketing (MKTG 45051) earlier? I have an internship lined up for next fall.', at: '2026-11-12T15:20:00Z' }], goals: { targetTerm: '2028-spring', minor: 'Entrepreneurship' }, switched: [['general-business', 'marketing', '2025-02-10']] },
  { id: 'a02', name: 'Ethan Brooks', studentId: '900538811', majorId: 'finance', startYear: 2025, status: 'needs-review', submittedAt: '2026-11-14T18:05:00Z', flag: 'prerequisite', goals: { targetTerm: '2029-spring', minor: 'Economics' }, switched: [['accounting', 'finance', '2026-01-20']] },
  { id: 'a03', name: 'Priya Nair', studentId: '900497215', majorId: 'accounting', startYear: 2023, status: 'approved', submittedAt: '2026-10-28T13:00:00Z', comments: [{ author: 'advisor', text: 'Looks good. Keep Taxation II right after Taxation I, since it builds on it.', courseCode: 'ACCT 43033', at: '2026-10-30T16:45:00Z' }], goals: { targetTerm: '2027-spring', minor: 'Computer Information Systems' } },
  { id: 'a04', name: 'Marcus Bell', studentId: '900541096', majorId: 'management', startYear: 2025, status: 'changes-requested', submittedAt: '2026-11-03T20:10:00Z', flag: 'underload', comments: [{ author: 'advisor', text: 'One of your upcoming semesters is under 12 credits. Add a Kent Core course so you stay full-time.', at: '2026-11-05T14:30:00Z' }], goals: { targetTerm: '2028-fall', minor: 'Human Resource Management' }, switched: [['marketing', 'management', '2026-03-04']] },
  { id: 'a05', name: 'Sofia Alvarez', studentId: '900520478', majorId: 'economics', startYear: 2024, status: 'not-submitted', goals: { targetTerm: '2028-spring', minor: 'Finance' }, switched: [['finance', 'economics', '2025-09-15']] },
  { id: 'a06', name: 'Liam O’Connor', studentId: '900566342', majorId: 'general-business', startYear: 2026, status: 'not-submitted', goals: { targetTerm: '2030-spring' } },
  { id: 'a07', name: 'Hannah Kim', studentId: '900488903', majorId: 'marketing', startYear: 2023, status: 'approved', submittedAt: '2026-10-21T17:00:00Z', comments: [{ author: 'advisor', text: 'Approved. Nice balance of electives.', at: '2026-10-22T13:15:00Z' }], goals: { targetTerm: '2027-spring', minor: 'Psychology' }, switched: [['general-business', 'marketing', '2024-01-22']] },
  { id: 'a08', name: 'Darius Coleman', studentId: '900547720', majorId: 'accounting', startYear: 2025, status: 'needs-review', submittedAt: '2026-11-15T22:40:00Z', goals: { minor: 'Business Analytics' }, switched: [['finance', 'accounting', '2026-02-02']] },
  { id: 'a09', name: 'Grace Whitfield', studentId: '900519957', majorId: 'finance', startYear: 2024, status: 'changes-requested', submittedAt: '2026-11-06T19:25:00Z', flag: 'prerequisite', comments: [{ author: 'advisor', text: 'One course is in the same semester as its prerequisite. Move it one term later.', at: '2026-11-07T15:00:00Z' }], goals: { targetTerm: '2028-spring', minor: 'Entrepreneurship' }, switched: [['accounting', 'finance', '2025-10-06']] },
  { id: 'a10', name: 'Noah Patel', studentId: '900569185', majorId: 'economics', startYear: 2026, status: 'not-submitted' },
  { id: 'a11', name: 'Ava Martinez', studentId: '900525661', majorId: 'management', startYear: 2024, status: 'needs-review', submittedAt: '2026-11-10T16:35:00Z', goals: { targetTerm: '2027-fall', minor: 'Entrepreneurship' }, switched: [['general-business', 'management', '2025-03-17']] },
  { id: 'a12', name: 'Tyler Nguyen', studentId: '900491348', majorId: 'general-business', startYear: 2023, status: 'approved', submittedAt: '2026-10-18T14:10:00Z', goals: { targetTerm: '2027-spring' }, switched: [['marketing', 'general-business', '2024-09-09']] },
];

const GRADE_POOL = ['A', 'A', 'A-', 'B+', 'B', 'B', 'B-', 'A-', 'B+', 'C+'];

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function buildPlan(seed, major, today) {
  const start = { season: 'Fall', year: seed.startYear };
  let plan = { name: seed.name, school: 'kent-state', majorId: major.id, semesters: [], records: [], revision: 1 };
  plan = semesterFor(plan, start).plan;
  plan = applyRoute(plan, generateRoute(plan, major, COURSES, { load: 'moderate', scope: 'degree', count: 8, startTerm: start }));
  plan = varyKentCore(plan, seed);
  const now = currentTerm(today);
  const termOf = new Map(plan.semesters.map((s) => [s.id, s.term]));
  let records = plan.records.map((r) => {
    const c = compareTerms(termOf.get(r.semesterId), now);
    if (c < 0) return { ...r, status: 'completed', grade: GRADE_POOL[hash(seed.name + r.code) % GRADE_POOL.length] };
    if (c === 0) return { ...r, status: 'in-progress' };
    return r;
  });
  const future = plan.semesters.filter((s) => compareTerms(s.term, now) > 0);
  const byCode = new Map(COURSES.map((c) => [c.code, c]));
  const prereqsOf = (code) => (byCode.get(code)?.prereq?.courses ?? []).flat().map((i) => i.code);
  const planned = () => records.filter((r) => r.status === 'planned');
  // A course nothing else in the plan depends on, with no prerequisites of its own.
  const loose = (r) => prereqsOf(r.code).length === 0 && !planned().some((p) => prereqsOf(p.code).includes(r.code));
  if (seed.flag === 'prerequisite') {
    // Swap a course into the same term as its prerequisite, for the advisor to catch.
    for (const r of planned()) {
      const target = planned().find((p) => prereqsOf(r.code).includes(p.code) && p.semesterId !== r.semesterId);
      const partner = target && planned().find((p) => p.semesterId === target.semesterId && p.code !== target.code && loose(p) && byCode.get(p.code)?.credits === byCode.get(r.code)?.credits);
      if (partner) {
        records = records.map((x) => (x.code === r.code ? { ...x, semesterId: target.semesterId } : x.code === partner.code ? { ...x, semesterId: r.semesterId } : x));
        break;
      }
    }
  }
  if (seed.flag === 'underload') {
    // Take two courses nothing depends on out of the first upcoming term that has them.
    const unneeded = (r) => !planned().some((p) => prereqsOf(p.code).includes(r.code));
    for (const sem of future) {
      const drop = planned().filter((r) => r.semesterId === sem.id && unneeded(r)).slice(0, 2).map((r) => r.code);
      if (drop.length < 2) continue;
      records = records.filter((r) => !drop.includes(r.code));
      break;
    }
  }
  return {
    ...plan,
    records,
    revision: 3 + (hash(seed.id) % 9),
    ...(seed.goals ? { goals: seed.goals } : {}),
    ...(seed.switched ? { majorChanges: seed.switched.map(([from, to, day]) => ({ from, to, at: `${day}T15:00:00Z` })) } : {}),
  };
}

/** Students pick different Kent Core courses; vary the sample's picks so they aren't identical. */
function varyKentCore(plan, seed) {
  const byCode = new Map(COURSES.map((c) => [c.code, c]));
  const used = new Set(plan.records.map((r) => r.code));
  const swapped = new Map();
  // Science: swap a lecture and its lab together for another pair without prerequisites.
  const pairs = [];
  const kbs = KENT_CORE_PICKS.KBS;
  for (let i = 0; i < kbs.length - 1; i++) if (byCode.get(kbs[i + 1])?.lab) pairs.push([kbs[i], kbs[i + 1]]);
  const open = (pair) => pair.every((c) => byCode.get(c) && !byCode.get(c).prereq?.courses && !used.has(c));
  for (const pair of pairs) {
    if (!pair.every((c) => used.has(c))) continue;
    const options = [pair, ...pairs.filter((p) => p !== pair && open(p))];
    const pick = options[hash(seed.id + pair[0]) % options.length];
    if (pick === pair) continue;
    pair.forEach((c, i) => {
      swapped.set(c, pick[i]);
      used.delete(c);
      used.add(pick[i]);
    });
  }
  const records = plan.records.map((r) => {
    if (swapped.has(r.code)) return { ...r, code: swapped.get(r.code) };
    for (const cat of ['KHUM', 'KFA', 'KSS']) {
      const list = KENT_CORE_PICKS[cat];
      if (!list.includes(r.code)) continue;
      const credits = byCode.get(r.code)?.credits;
      const options = list.filter((c) => c === r.code || (!used.has(c) && !byCode.get(c)?.prereq && byCode.get(c)?.credits === credits));
      const pick = options[hash(seed.id + r.code) % options.length];
      used.delete(r.code);
      used.add(pick);
      return { ...r, code: pick };
    }
    return r;
  });
  return { ...plan, records };
}

/** A Kent-style address for a sample student: first initial, last name, two digits. */
function emailFor(seed) {
  const parts = seed.name.toLowerCase().normalize('NFKD').replace(/[^a-z ]/g, '').split(' ').filter(Boolean);
  return `${parts[0][0]}${parts.at(-1)}${seed.studentId.slice(-2)}@kent.edu`;
}

let cache = null;

export function sampleAdvisees(today = new Date()) {
  if (cache) return cache;
  cache = SEEDS.map((seed) => {
    const plan = buildPlan(seed, majorById(seed.majorId), today);
    const review = {
      status: seed.status,
      ...(seed.submittedAt ? { submittedAt: seed.submittedAt } : {}),
      ...(seed.status === 'approved' || seed.status === 'changes-requested' ? { reviewedRevision: plan.revision } : {}),
      comments: (seed.comments ?? []).map((c, i) => ({ ...c, id: `${seed.id}-c${i}`, authorName: c.author === 'advisor' ? ADVISOR_NAME : seed.name })),
    };
    return { id: seed.id, name: seed.name, email: emailFor(seed), studentId: seed.studentId, catalogYear: `${seed.startYear}–${String(seed.startYear + 1).slice(2)}`, plan, review };
  });
  return cache;
}
