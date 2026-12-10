import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { addCourse, addSemester, buildInitialPlan, changeMajor, defaultTargetSemester, moveCourse, removeCourse, removeSemester, semesterFor, semesterState, setStatus, } from '../js/domain/planOps.js';
import { termLabel } from '../js/domain/terms.js';
import { makePlan, TODAY } from './helpers/fixtures.js';
describe('buildInitialPlan', () => {
  test('places completed courses in their own terms, before the upcoming term', () => {
    const plan = buildInitialPlan({
      name: 'Sam',
      majorId: 'marketing',
      completed: [
        { code: 'ENG 11011', term: { season: 'Fall', year: 2025 }, grade: 'A' },
        { code: 'ACCT 23020', term: { season: 'Spring', year: 2026 }, grade: 'C' },
      ],
    }, TODAY);
    expect(plan.semesters.map((s) => termLabel(s.term))).toEqual(['Fall 2025', 'Spring 2026', 'Spring 2027']);
    expect(plan.records).toEqual([
      { code: 'ENG 11011', status: 'completed', grade: 'A', semesterId: '2025-fall' },
      { code: 'ACCT 23020', status: 'completed', grade: 'C', semesterId: '2026-spring' },
    ]);
    expect(plan.revision).toBe(1);
  });
  test('a new student starts with one empty upcoming semester', () => {
    const plan = buildInitialPlan({ name: 'Ava', majorId: 'finance', completed: [] }, TODAY);
    expect(plan.semesters.map((s) => termLabel(s.term))).toEqual(['Spring 2027']);
    expect(plan.records).toEqual([]);
  });
});
describe('editing a plan', () => {
  const base = makePlan('marketing', [
    ['Fall 2025', [['ENG 11011', 'completed', 'A']]],
    ['Spring 2027', [['MKTG 25010', 'planned']]],
  ]);
  test('adding a course plans it and bumps the revision', () => {
    const next = addCourse(base, 'BA 24056', '2027-spring');
    expect(next.records).toContainEqual({ code: 'BA 24056', status: 'planned', semesterId: '2027-spring' });
    expect(next.revision).toBe(base.revision + 1);
  });
  test('adding a course twice does not duplicate the record', () => {
    const once = addCourse(base, 'BA 24056', '2027-spring');
    const twice = addCourse(once, 'BA 24056', '2027-spring');
    expect(twice.records.filter((r) => r.code === 'BA 24056')).toHaveLength(1);
    expect(twice).toBe(once);
  });
  test('moving and removing a course', () => {
    const withFall = addSemester(base);
    const moved = moveCourse(withFall, 'MKTG 25010', '2027-fall');
    expect(moved.records.find((r) => r.code === 'MKTG 25010')?.semesterId).toBe('2027-fall');
    const removed = removeCourse(moved, 'MKTG 25010');
    expect(removed.records.some((r) => r.code === 'MKTG 25010')).toBe(false);
  });
  test('addSemester follows the last semester and skips summer unless asked', () => {
    expect(termLabel(addSemester(base).semesters.at(-1).term)).toBe('Fall 2027');
    expect(termLabel(addSemester(base, true).semesters.at(-1).term)).toBe('Summer 2027');
  });
  test('a semester can only be removed when it is empty', () => {
    const withFall = addSemester(base);
    expect(removeSemester(withFall, '2027-fall').semesters).toHaveLength(2);
    expect(removeSemester(withFall, '2027-spring')).toBe(withFall);
  });
  test('semesterFor finds or creates a semester in term order', () => {
    const { plan, semesterId } = semesterFor(base, { season: 'Spring', year: 2026 });
    expect(semesterId).toBe('2026-spring');
    expect(plan.semesters.map((s) => s.id)).toEqual(['2025-fall', '2026-spring', '2027-spring']);
    expect(semesterFor(plan, { season: 'Spring', year: 2026 }).plan).toBe(plan);
  });
  test('changing major keeps every course record', () => {
    const next = changeMajor(base, 'accounting');
    expect(next.majorId).toBe('accounting');
    expect(next.records).toEqual(base.records);
  });
});
describe('setStatus', () => {
  const base = makePlan('marketing', [['Spring 2027', [['MKTG 25010', 'planned']]]]);
  test('completing a course records its term and grade', () => {
    const next = setStatus(base, 'MKTG 25010', { status: 'completed', term: { season: 'Spring', year: 2026 }, grade: 'B' }, TODAY);
    expect(next.records.find((r) => r.code === 'MKTG 25010')).toEqual({
      code: 'MKTG 25010',
      status: 'completed',
      grade: 'B',
      semesterId: '2026-spring',
    });
  });
  test('marking a course in progress puts it in the current term', () => {
    const next = setStatus(base, 'ECON 22060', { status: 'in-progress' }, TODAY);
    expect(next.records.find((r) => r.code === 'ECON 22060')).toEqual({ code: 'ECON 22060', status: 'in-progress', semesterId: '2026-fall' });
    expect(next.semesters.map((s) => s.id)).toEqual(['2026-fall', '2027-spring']);
  });
  test('not planned removes the record', () => {
    const next = setStatus(base, 'MKTG 25010', { status: 'not-planned' }, TODAY);
    expect(next.records).toEqual([]);
  });
  test('planned moves a completed course back into a semester without its grade', () => {
    const done = makePlan('marketing', [
      ['Spring 2026', [['ECON 22060', 'completed', 'B']]],
      ['Spring 2027', []],
    ]);
    const next = setStatus(done, 'ECON 22060', { status: 'planned', semesterId: '2027-spring' }, TODAY);
    expect(next.records).toEqual([{ code: 'ECON 22060', status: 'planned', semesterId: '2027-spring' }]);
  });
});
describe('semester state and default target', () => {
  const plan = makePlan('marketing', [
    ['Spring 2026', [['ECON 22060', 'completed', 'B']]],
    ['Fall 2026', [['MKTG 25010', 'in-progress']]],
    ['Spring 2027', [['BA 24056', 'planned']]],
    ['Fall 2027', []],
  ]);
  test('describes each semester', () => {
    expect(plan.semesters.map((s) => semesterState(plan, s.id))).toEqual(['completed', 'in-progress', 'planned', 'empty']);
  });
  test('new courses go to the first upcoming semester', () => {
    expect(defaultTargetSemester(plan, TODAY)).toBe('2027-spring');
    expect(defaultTargetSemester(makePlan('marketing', [['Spring 2026', []]]), TODAY)).toBeNull();
  });
});
