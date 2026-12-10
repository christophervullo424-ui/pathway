import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { describeActivity, diffCourses } from '../js/domain/activity.js';
import { addCourse, moveCourse, removeCourse, setStatus } from '../js/domain/planOps.js';
import { makePlan, TODAY } from './helpers/fixtures.js';
const base = makePlan('marketing', [
  ['Fall 2025', [['ENG 11011', 'completed', 'A'], ['ACCT 23020', 'completed', 'F']]],
  ['Spring 2027', [['MKTG 25010', 'planned']]],
  ['Fall 2027', []],
]);
describe('diffCourses', () => {
  test('a newly planned course is an add, with its term', () => {
    expect(diffCourses(base, addCourse(base, 'BA 24056', '2027-spring'))).toEqual({
      added: [{ code: 'BA 24056', term: 'Spring 2027' }],
      dropped: [],
    });
  });
  test('a removed planned course is a drop', () => {
    expect(diffCourses(base, removeCourse(base, 'MKTG 25010'))).toEqual({
      added: [],
      dropped: [{ code: 'MKTG 25010', term: 'Spring 2027' }],
    });
  });
  test('marking a course not planned is a drop', () => {
    expect(diffCourses(base, setStatus(base, 'MKTG 25010', { status: 'not-planned' }, TODAY)).dropped).toEqual([{ code: 'MKTG 25010', term: 'Spring 2027' }]);
  });
  test('planning a retake of a failed course is an add', () => {
    const next = setStatus(base, 'ACCT 23020', { status: 'planned', semesterId: '2027-fall' }, TODAY);
    expect(diffCourses(base, next).added).toEqual([{ code: 'ACCT 23020', term: 'Fall 2027' }]);
  });
  test('moving a course or recording a grade is neither', () => {
    expect(diffCourses(base, moveCourse(base, 'MKTG 25010', '2027-fall'))).toEqual({ added: [], dropped: [] });
    const graded = setStatus(base, 'MKTG 25010', { status: 'completed', term: { season: 'Spring', year: 2026 }, grade: 'B' }, TODAY);
    expect(diffCourses(base, graded)).toEqual({ added: [], dropped: [] });
  });
});
describe('describeActivity', () => {
  const entry = (o) => ({ id: 'x', at: '2026-11-24T15:00:00Z', added: [], dropped: [], via: 'manual', read: false, ...o });
  test('one add names the course and term', () => {
    expect(describeActivity(entry({ added: [{ code: 'MKTG 25010', term: 'Spring 2027' }] }), 'Jordan Rivera')).toBe('Jordan Rivera added MKTG 25010 to Spring 2027');
  });
  test('one drop names the course and term', () => {
    expect(describeActivity(entry({ dropped: [{ code: 'BA 24056', term: 'Fall 2027' }] }), 'Jordan Rivera')).toBe('Jordan Rivera dropped BA 24056 from Fall 2027');
  });
  test('a generated route is summarized', () => {
    const added = ['A 1', 'B 2', 'C 3'].map((code) => ({ code, term: 'Spring 2027' }));
    expect(describeActivity(entry({ added, dropped: [{ code: 'D 4', term: 'Spring 2027' }], via: 'route' }), 'Jordan Rivera')).toBe('Jordan Rivera generated a route: added 3 courses and dropped 1 course');
  });
});
