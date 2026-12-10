export const GRADES = ['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'F', 'Unknown'];
const POINTS = {
  A: 4,
  'A-': 3.7,
  'B+': 3.3,
  B: 3,
  'B-': 2.7,
  'C+': 2.3,
  C: 2,
  'C-': 1.7,
  'D+': 1.3,
  D: 1,
  F: 0,
};
/** Grade points for GPA. Unknown grades are left out of GPA. */
export function gradePoints(grade) {
  if (!grade)
    return null;
  return POINTS[grade] ?? null;
}
export function earnsCredit(grade) {
  return grade !== 'F';
}
/** An unknown grade never meets a minimum. */
export function meetsMinimum(grade, min) {
  if (!earnsCredit(grade))
    return false;
  if (!min)
    return true;
  if (!grade || grade === 'Unknown')
    return false;
  const value = POINTS[grade];
  const floor = POINTS[min];
  if (value === undefined || floor === undefined)
    return false;
  return value >= floor;
}
export function gpa(grades) {
  let points = 0;
  let credits = 0;
  for (const g of grades) {
    const p = gradePoints(g.grade);
    if (p === null)
      continue;
    points += p * g.credits;
    credits += g.credits;
  }
  return credits > 0 ? Math.round((points / credits) * 100) / 100 : null;
}
