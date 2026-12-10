/* A fictional Marketing student two semesters in, for "Try a sample student". */
import { buildInitialPlan, setStatus } from '../domain/planOps.js';
import { currentTerm, previousTerm } from '../domain/terms.js';

export const SAMPLE_STUDENT_NAME = 'Christopher Vullo';

export function buildSampleStudent(today) {
  const lastTerm = previousTerm(currentTerm(today));
  const firstTerm = previousTerm(lastTerm);
  let plan = buildInitialPlan(
    {
      name: SAMPLE_STUDENT_NAME,
      majorId: 'marketing',
      completed: [
        { code: 'ENG 11011', term: firstTerm, grade: 'A' },
        { code: 'MATH 11010', term: firstTerm, grade: 'B' },
        { code: 'UC 10001', term: firstTerm, grade: 'A' },
        { code: 'ECON 22060', term: lastTerm, grade: 'B+' },
        { code: 'BUS 10123', term: lastTerm, grade: 'A-' },
        { code: 'ACCT 23020', term: lastTerm, grade: 'C' },
      ],
    },
    today,
  );
  for (const code of ['MGMT 24163', 'CIS 24053', 'COMM 15000', 'ECON 22061']) plan = setStatus(plan, code, { status: 'in-progress' }, today);
  return { ...plan, revision: 1 };
}
