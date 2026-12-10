/* The advisor's list of students: the sample advisees plus this browser's student, with their numbers. */
import { MY_ID, myStudentIsAssigned } from '../store.js';
import { majorById } from '../data/majors.js';
import { estimateGraduation, evaluate } from '../domain/progress.js';
import { checkPlan } from '../domain/routeCheck.js';

const ORDER = { 'needs-review': 0, 'changes-requested': 1, approved: 2, 'not-submitted': 3 };
const FLAG_KINDS = new Set(['prerequisite', 'major', 'standing', 'underload', 'overload']);

const cache = new Map();

function dataFor(plan, catalog) {
  const key = plan;
  const hit = cache.get(key);
  if (hit && hit.catalog === catalog) return hit.data;
  const major = majorById(plan.majorId);
  const result = evaluate(plan, major, catalog);
  const data = { plan, major, catalog, requirements: result.requirements, summary: result.summary, warnings: checkPlan(plan, catalog), graduation: estimateGraduation(plan, major, catalog) };
  cache.set(key, { catalog, data });
  return data;
}

export function adviseeRows(state) {
  // Advisors see only the students assigned to them in Users & Roles.
  const me = state.session?.email;
  const list = state.advisees.filter((a) => state.users?.[a.email]?.advisorEmail === me);
  if (myStudentIsAssigned(state)) list.unshift({ id: MY_ID, name: state.plan.name, studentId: state.plan.email ?? 'This browser', catalogYear: '2026–27', plan: state.plan, review: state.review });
  const unread = state.activity.filter((a) => !a.read).length;
  return list
    .map((advisee) => {
      const data = dataFor(advisee.plan, state.catalog);
      return {
        advisee,
        data,
        isMe: advisee.id === MY_ID,
        flags: data.warnings.filter((w) => FLAG_KINDS.has(w.kind)).length,
        gpa: data.summary.gpa,
        newChanges: advisee.id === MY_ID ? unread : 0,
      };
    })
    .sort(
      (a, b) =>
        Number(b.newChanges > 0) - Number(a.newChanges > 0) ||
        ORDER[a.advisee.review.status] - ORDER[b.advisee.review.status] ||
        (b.advisee.review.submittedAt ?? '').localeCompare(a.advisee.review.submittedAt ?? '') ||
        a.advisee.name.localeCompare(b.advisee.name),
    );
}
