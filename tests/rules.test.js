import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { COURSES } from '../js/data/catalog.js';
import { majorById } from '../js/data/majors.js';
import { evaluate, categoryOf, isUpper, estimateGraduation } from '../js/domain/progress.js';
import { checkPrereqs, creditsBefore } from '../js/domain/prereqs.js';
import { checkPlan } from '../js/domain/routeCheck.js';
import { compareMajor } from '../js/domain/carryOver.js';
import { findCourse } from '../js/domain/progress.js';
import { makePlan, TODAY } from './helpers/fixtures.js';

const marketing = majorById('marketing');
const req = (result, id) => result.requirements.find((r) => r.req.id === id);
const done = (codes, grade = 'A') => codes.map((c) => [c, 'completed', grade]);

describe('progress', () => {
  test('a course that meets two requirements counts once toward 120 but ticks both', () => {
    const plan = makePlan('marketing', [['Fall 2025', done(['COMM 15000', 'ECON 22060'])]]);
    const r = evaluate(plan, marketing, COURSES);
    expect(r.summary.completed).toBe(6);
    expect(req(r, 'business').items.find((i) => i.code === 'COMM 15000').status).toBe('completed');
    expect(req(r, 'kcore-total').done).toBe(6);
    expect(req(r, 'kcore-social').done).toBe(3);
  });

  test('a grade below the slot minimum does not fill the slot', () => {
    const plan = makePlan('accounting', [['Fall 2025', [['ACCT 23020', 'completed', 'C']]]]);
    const r = evaluate(plan, majorById('accounting'), COURSES);
    expect(req(r, 'business').items.find((i) => i.code === 'ACCT 23020').status).toBe('retake');
    expect(r.summary.completed).toBe(3);
  });

  test('an F earns no credit', () => {
    const plan = makePlan('marketing', [['Fall 2025', [['BUS 10123', 'completed', 'F']]]]);
    expect(evaluate(plan, marketing, COURSES).summary.completed).toBe(0);
  });

  test('Kent Core humanities needs one humanities and one fine arts course', () => {
    const plan = makePlan('marketing', [['Fall 2025', done(['HIST 11051', 'PHIL 21001', 'HIST 11050'])]]);
    const h = req(evaluate(plan, marketing, COURSES), 'kcore-humanities');
    expect(h.done).toBe(9);
    expect(h.status).toBe('open');
    expect(h.items.some((i) => /Fine Arts/.test(i.label))).toBe(true);
  });

  test('Kent Core social sciences needs two subjects, and basic sciences a lab', () => {
    const plan = makePlan('marketing', [['Fall 2025', done(['ECON 22060', 'ECON 22061', 'BSCI 10001', 'BSCI 10002'])]]);
    const r = evaluate(plan, marketing, COURSES);
    expect(req(r, 'kcore-social').status).toBe('open');
    expect(req(r, 'kcore-science').status).toBe('open');
    const fixed = makePlan('marketing', [['Fall 2025', done(['ECON 22060', 'PSYC 11762', 'BSCI 10001', 'BSCI 10003', 'BSCI 10002'])]]);
    const r2 = evaluate(fixed, marketing, COURSES);
    expect(req(r2, 'kcore-social').status).toBe('met');
    expect(req(r2, 'kcore-science').status).toBe('met');
  });

  test('counts upper-division credits toward 39', () => {
    const plan = makePlan('marketing', [
      ['Fall 2025', done(['BUS 10123'])],
      ['Spring 2027', [['BUS 30062', 'planned'], ['BA 44062', 'planned']]],
    ]);
    const s = evaluate(plan, marketing, COURSES).summary;
    expect(s.upper).toEqual({ completed: 0, mapped: 6, needed: 39 });
    expect(isUpper('BA 44062')).toBe(true);
    expect(isUpper('BA 24056')).toBe(false);
  });

  test('computes GPA from letter grades, credit weighted', () => {
    const plan = makePlan('marketing', [['Fall 2025', [['BUS 10123', 'completed', 'A'], ['UC 10001', 'completed', 'C'], ['COMM 15000', 'completed', 'Unknown']]]]);
    expect(evaluate(plan, marketing, COURSES).summary.gpa).toBe(3.5);
  });

  test('categories put major courses first', () => {
    expect(categoryOf('MKTG 35030', marketing)).toBe('major');
    expect(categoryOf('MKTG 45051', marketing)).toBe('major-elective');
    expect(categoryOf('FIN 36053', marketing)).toBe('business');
    expect(categoryOf('PSYC 11762', marketing)).toBe('kent-core');
    expect(categoryOf('GEOG 17063', marketing)).toBe('kent-core');
    expect(categoryOf('MGMT 34165', marketing)).toBe('general-elective');
  });

  test('graduation is unknown with nothing recorded', () => {
    expect(estimateGraduation(makePlan('marketing', [['Spring 2027', []]]), marketing, COURSES, TODAY)).toEqual({ term: null, projected: false });
  });

  test('a course missing from the catalog still shows', () => {
    expect(findCourse(COURSES, 'XYZ 10000').title).toMatch(/not in the catalog/i);
  });
});

describe('prerequisites', () => {
  const c = (code) => findCourse(COURSES, code);

  test('standing uses credits from earlier terms, including planned ones', () => {
    const terms = [
      ['Fall 2025', done(['BUS 10123', 'COMM 15000', 'MATH 11010', 'UC 10001', 'ENG 11011'])],
      ['Spring 2026', done(['CIS 24053', 'ECON 22060', 'UC 10162', 'MATH 11012', 'ENG 21011', 'PSYC 11762'])],
      ['Fall 2026', done(['ACCT 23020', 'ECON 22061', 'FIN 26074', 'MGMT 24163', 'SOC 12050'])],
      ['Spring 2027', [['ACCT 23021', 'planned'], ['BA 24056', 'planned'], ['BUS 30062', 'planned'], ['MKTG 25010', 'planned'], ['HIST 12061', 'planned'], ['GEOG 17063', 'planned']]],
      ['Fall 2027', [['BA 44062', 'planned']]],
    ];
    const plan = makePlan('marketing', terms);
    expect(creditsBefore(plan, '2027-fall', COURSES)).toBe(62);
    expect(checkPrereqs(c('BA 44062'), plan, '2027-fall', COURSES).ok).toBe(true);
    const early = makePlan('marketing', [...terms.slice(0, 3), ['Spring 2027', [['BA 44062', 'planned']]]]);
    const r = checkPrereqs(c('BA 44062'), early, '2027-spring', COURSES);
    expect(r.ok).toBe(false);
    expect(r.missing[0]).toMatch(/junior standing \(60 credits\)/);
  });

  test('a major-only course warns other majors', () => {
    const plan = makePlan('finance', [
      ['Fall 2025', done(['MKTG 25010'])],
      ['Spring 2027', [['MKTG 35030', 'planned']]],
    ]);
    const r = checkPrereqs(c('MKTG 35030'), plan, '2027-spring', COURSES);
    expect(r.ok).toBe(false);
    expect(r.missing.join(' ')).toMatch(/Marketing majors/);
  });

  test('a grade minimum in a prerequisite is enforced', () => {
    const plan = makePlan('marketing', [
      ['Fall 2025', [['MKTG 25010', 'completed', 'D']]],
      ['Spring 2027', [['MKTG 35030', 'planned']]],
    ]);
    expect(checkPrereqs(c('MKTG 35030'), plan, '2027-spring', COURSES).missing.join(' ')).toMatch(/MKTG 25010 \(C or better\)/);
  });
});

describe('route check', () => {
  test('flags standing, major and load problems with readable messages', () => {
    const plan = makePlan('finance', [
      ['Spring 2027', [['MKTG 35030', 'planned'], ['BA 44062', 'planned'], ['MKTG 25010', 'planned']]],
    ]);
    const w = checkPlan(plan, COURSES);
    const kinds = w.map((x) => x.kind);
    expect(kinds).toContain('major');
    expect(kinds).toContain('standing');
    expect(kinds).toContain('underload');
    expect(w.every((x) => !/undefined/.test(x.message))).toBe(true);
  });

  test('more than 18 credits explains Kent’s overload rule', () => {
    const codes = ['HIST 11051', 'PHIL 21001', 'HIST 11050', 'PHIL 11001', 'MUS 22121', 'ARTH 12001', 'THEA 11000'];
    const plan = makePlan('marketing', [['Spring 2027', codes.map((x) => [x, 'planned'])]]);
    const w = checkPlan(plan, COURSES).find((x) => x.kind === 'overload');
    expect(w.message).toMatch(/18/);
    expect(w.message).toMatch(/2\.5/);
  });
});

describe('switching major', () => {
  test('lists what carries over, what becomes an elective and what the new major adds', () => {
    const plan = makePlan('marketing', [['Fall 2025', done(['BUS 10123', 'COMM 15000', 'MKTG 25010', 'MKTG 35030'])]]);
    const cmp = compareMajor(plan, marketing, majorById('accounting'), COURSES);
    expect(cmp.carried.map((x) => x.code)).toContain('BUS 10123');
    expect(cmp.reclassified.map((x) => x.code)).toEqual(['MKTG 35030']);
    expect(cmp.newRequirements.map((x) => x.code)).toContain('ACCT 33001');
    expect(cmp.requirementPct).toBeLessThan(cmp.requirementPctNow + 1);
  });
});
