/* What switching majors would do to a student's record so far. */
import { earnsCredit } from './grades.js';
import { categoryOf, evaluate, findCourse } from './progress.js';

export function compareMajor(plan, current, other, catalog) {
  const now = evaluate(plan, current, catalog);
  const then = evaluate({ ...plan, majorId: other.id }, other, catalog);
  const carried = [];
  const reclassified = [];
  for (const r of plan.records) {
    if (r.status === 'planned') continue;
    if (r.status === 'completed' && !earnsCredit(r.grade)) continue;
    const course = findCourse(catalog, r.code);
    const before = categoryOf(r.code, current, catalog);
    const after = categoryOf(r.code, other, catalog);
    if ((before === 'major' || before === 'major-elective') && after === 'general-elective') reclassified.push(course);
    else carried.push(course);
  }
  const newRequirements = then.requirements
    .filter((r) => r.req.kind === 'major')
    .flatMap((r) => r.items.filter((i) => i.status === 'open' && i.code).map((i) => findCourse(catalog, i.code)))
    .filter((c) => c.visible);
  return {
    major: other,
    requirementPct: then.summary.requirementPct,
    requirementPctNow: now.summary.requirementPct,
    openCredits: then.summary.openRequiredCredits,
    openCreditsNow: now.summary.openRequiredCredits,
    carried,
    reclassified,
    newRequirements,
  };
}
