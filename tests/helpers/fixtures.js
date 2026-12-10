import { termId } from '../../js/domain/terms.js';
/** Builds a plan from readable rows: [['Fall 2025', [['ENG 11011', 'completed', 'A']]], ...] */
export function makePlan(majorId, semesters, name = 'Sam') {
  const sems = semesters.map(([label]) => {
    const [season, year] = label.split(' ');
    const term = { season: season, year: Number(year) };
    return { id: termId(term), term };
  });
  const records = semesters.flatMap(([, rows], i) => rows.map(([code, status, grade]) => ({ code, status, semesterId: sems[i].id, ...(grade ? { grade } : {}) })));
  return { name, school: 'kent-state', majorId, semesters: sems, records, revision: 1 };
}
export const TODAY = new Date('2026-11-16T12:00:00');
