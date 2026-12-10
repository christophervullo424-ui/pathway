import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { COURSES } from '../js/data/catalog.js';
import { MAJORS, majorById } from '../js/data/majors.js';
import { applyRoute, generateRoute, LOADS } from '../js/domain/generateRoute.js';
import { buildInitialPlan } from '../js/domain/planOps.js';
import { checkPrereqs } from '../js/domain/prereqs.js';
import { evaluate, findCourse } from '../js/domain/progress.js';
import { makePlan, TODAY } from './helpers/fixtures.js';

const fresh = (majorId) => buildInitialPlan({ name: 'Ava', majorId, completed: [] }, TODAY);
const settings = (o = {}) => ({ load: 'moderate', scope: 'degree', count: 4, startTerm: { season: 'Spring', year: 2027 }, ...o });

describe('generateRoute', () => {
  for (const m of MAJORS) {
    test(`a new ${m.name} student is fully mapped in eight terms, like Kent's roadmap`, () => {
      const plan = fresh(m.id);
      const p = generateRoute(plan, m, COURSES, settings());
      const applied = applyRoute(plan, p);
      const r = evaluate(applied, m, COURSES);
      const open = r.requirements.filter((x) => x.status === 'open').map((x) => x.req.name);
      expect(open).toEqual([]);
      expect(r.summary.mappedPct).toBe(100);
      expect(r.summary.upper.mapped).toBeGreaterThanOrEqual(39);
      expect(p.semesters.length).toBeLessThanOrEqual(8);
      expect(p.remainingAfter).toBe(0);
    });
  }

  for (const load of ['part-time', 'moderate', 'heavy']) {
    test(`no ${load} term goes more than 2 over the load or past Kent's 18`, () => {
      for (const m of MAJORS) {
        const p = generateRoute(fresh(m.id), m, COURSES, settings({ load }));
        for (const s of p.semesters) expect(s.credits).toBeLessThanOrEqual(Math.min(LOADS[load].max + 2, 18));
      }
    });
  }

  test('a lab is never placed before its lecture', () => {
    for (const m of MAJORS) {
      for (const load of Object.keys(LOADS)) {
        const p = generateRoute(fresh(m.id), m, COURSES, settings({ load }));
        const termOf = (code) => p.semesters.findIndex((s) => s.courses.includes(code));
        for (const [lecture, lab] of [['BSCI 10001', 'BSCI 10003'], ['ESCI 11040', 'ESCI 11041'], ['CHEM 10030', 'CHEM 10031']]) {
          if (termOf(lab) >= 0) expect([m.id, load, lab, termOf(lab) >= termOf(lecture)]).toEqual([m.id, load, lab, true]);
        }
      }
    }
  });

  test('a short final term is folded into earlier terms', () => {
    for (const m of MAJORS) {
      const p = generateRoute(fresh(m.id), m, COURSES, settings());
      expect([m.id, p.semesters.at(-1).credits >= 12]).toEqual([m.id, true]);
    }
  });

  test('every placed course has its prerequisites, standing and major in time', () => {
    for (const m of MAJORS) {
      const plan = fresh(m.id);
      const applied = applyRoute(plan, generateRoute(plan, m, COURSES, settings()));
      for (const r of applied.records) {
        const res = checkPrereqs(findCourse(COURSES, r.code), applied, r.semesterId, COURSES);
        expect([m.id, r.code, res.missing]).toEqual([m.id, r.code, []]);
      }
    }
  });

  test('scope "next" proposes one term', () => {
    expect(generateRoute(fresh('finance'), majorById('finance'), COURSES, settings({ scope: 'next' })).semesters).toHaveLength(1);
  });

  test('a course failed with an F is planned again', () => {
    const plan = makePlan('marketing', [
      ['Fall 2025', [['ACCT 23020', 'completed', 'F']]],
      ['Spring 2027', []],
    ]);
    const p = generateRoute(plan, majorById('marketing'), COURSES, settings());
    expect(p.semesters.flatMap((s) => s.courses)).toContain('ACCT 23020');
    expect(p.retakes).toEqual(['ACCT 23020']);
  });

  test('a finished plan returns a reason and no semesters', () => {
    const m = majorById('marketing');
    const plan = fresh('marketing');
    const full = applyRoute(plan, generateRoute(plan, m, COURSES, settings()));
    const again = generateRoute(full, m, COURSES, settings({ startTerm: { season: 'Spring', year: 2032 } }));
    expect(again.semesters).toEqual([]);
    expect(again.reason).toMatch(/already/);
  });

  test('critical roadmap courses are reported when they land late', () => {
    const plan = makePlan('marketing', [
      ['Fall 2024', [['BUS 10123', 'completed', 'A']]],
      ['Spring 2025', []],
      ['Fall 2025', []],
      ['Spring 2026', []],
      ['Fall 2026', []],
      ['Spring 2027', []],
    ]);
    const p = generateRoute(plan, majorById('marketing'), COURSES, settings());
    expect(p.criticalLate).toContain('MKTG 25010');
  });
});
