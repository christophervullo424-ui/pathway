import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { checkCsvImport, CSV_TEMPLATE, parseCsv } from '../js/domain/csvImport.js';
import { COURSES } from '../js/data/catalog.js';
import { createStore } from '../js/store.js';

describe('CSV parsing', () => {
  test('handles quotes, commas inside quotes, doubled quotes and Windows line endings', () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\r\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
    ]);
  });

  test('skips blank lines', () => {
    expect(parseCsv('a\n\n\nb\n')).toEqual([['a'], ['b']]);
  });
});

describe('checking a course import', () => {
  test('the template imports cleanly', () => {
    const { rows } = checkCsvImport(CSV_TEMPLATE, COURSES);
    expect(rows.map((r) => [r.code, r.action, r.errors])).toEqual([
      ['MKTG 45099', 'add', []],
      ['BUS 20001', 'add', []],
    ]);
    expect(rows[0].course).toMatchObject({ credits: 3, prereq: { courses: [[{ code: 'MKTG 25010', minGrade: 'C' }]], standing: 'junior' }, visible: true });
  });

  test('every bad row is explained, with its line number', () => {
    const csv = 'code,title,credits,prerequisites,standing,kent_core\nnot a code,X,3,,,\nMKTG 45098,,9,,freshman,KZZ\nMKTG 45097,Ghost prereq,3,FAKE 10000,,\nMKTG 45096,Dup,3,,,\nmktg45096,Dup again,3,,,\n';
    const { rows } = checkCsvImport(csv, COURSES);
    expect(rows[0].errors[0]).toMatch(/isn’t a course code/);
    expect(rows[1].errors.length).toBe(4);
    expect(rows[2].errors[0]).toMatch(/FAKE 10000 isn’t in the catalog/);
    expect(rows[3].errors).toEqual([]);
    expect(rows[4].errors[0]).toMatch(/more than once/);
    expect(rows.map((r) => r.line)).toEqual([2, 3, 4, 5, 6]);
  });

  test('an existing code updates that course and keeps its other rules', () => {
    const { rows } = checkCsvImport('code,title,credits\nMKTG 35030,Marketing Applications,4\n', COURSES);
    expect(rows[0].action).toBe('update');
    expect(rows[0].course.prereq.majors).toEqual(['marketing']);
  });

  test('a loop created by the file is refused', () => {
    const csv = 'code,title,credits,prerequisites\nMKTG 45099,A,3,MKTG 45098\nMKTG 45098,B,3,MKTG 45099\n';
    const { rows } = checkCsvImport(csv, COURSES);
    expect(rows.every((r) => r.course === null && r.errors.some((e) => /loop/.test(e)))).toBe(true);
  });

  test('a file without the required columns, or too big, is refused as a whole', () => {
    expect(checkCsvImport('name,hours\nX,3\n', COURSES).error).toMatch(/missing code, title, credits/);
    expect(checkCsvImport('code,title,credits\n', COURSES).error).toMatch(/at least one course/);
    expect(checkCsvImport('x'.repeat(1_000_001), COURSES).error).toMatch(/larger than 1 MB/);
  });

  test('importing saves clean rows as drafts, for admins only', () => {
    const { rows } = checkCsvImport(CSV_TEMPLATE, COURSES);
    const courses = rows.map((r) => r.course);
    const student = createStore();
    student.signIn('student', 'kid1@kent.edu');
    expect(student.importDrafts(courses).ok).toBe(false);
    const admin = createStore();
    admin.signIn('admin', 'akim@kent.edu');
    expect(admin.importDrafts(courses)).toEqual({ ok: true, count: 2 });
    expect(Object.keys(admin.getState().drafts).sort()).toEqual(['BUS 20001', 'MKTG 45099']);
  });
});
