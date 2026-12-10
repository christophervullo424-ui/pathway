import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { COURSES } from '../js/data/catalog.js';
import { majorById } from '../js/data/majors.js';
import { cleanGoals, describeGoalChange, graduationGoal, targetTermOptions } from '../js/domain/goals.js';
import { chosenCourseCounts, graduationGoals, majorChangeCounts, minorCounts } from '../js/domain/insights.js';
import { createStore, memoryStorage, STORAGE_KEY } from '../js/store.js';
import { makePlan, TODAY } from './helpers/fixtures.js';

const done = (code, grade = 'B') => [code, 'completed', grade];

describe('goals', () => {
  test('cleans what a student types, dropping unknown fields', () => {
    expect(cleanGoals({ targetTerm: '2029-spring', minor: '  Entrepreneurship  ', other: 1 })).toEqual({ targetTerm: '2029-spring', minor: 'Entrepreneurship' });
    expect(cleanGoals({ targetTerm: 'whenever', minor: '   ' })).toEqual({});
  });

  test('target terms start with the next fall or spring', () => {
    const terms = targetTermOptions(TODAY, 3);
    expect(terms).toEqual([
      { season: 'Spring', year: 2027 },
      { season: 'Fall', year: 2027 },
      { season: 'Spring', year: 2028 },
    ]);
  });

  test('a plan that runs past the target is late by the right number of terms', () => {
    const plan = { ...makePlan('marketing', [['Fall 2026', [done('ENG 11011')]]]), goals: { targetTerm: '2027-spring' } };
    const g = graduationGoal(plan, majorById('marketing'), COURSES, TODAY);
    expect(g.status).toBe('late');
    expect(g.termsLate).toBeGreaterThan(1);
    expect(g.message).toMatch(/after the Spring 2027 goal/);
  });

  test('no target means nothing to check', () => {
    expect(graduationGoal(makePlan('marketing', []), majorById('marketing'), COURSES, TODAY).status).toBe('none');
  });

  test('describes a goal change for the advisor', () => {
    expect(describeGoalChange({}, { targetTerm: '2029-spring', minor: 'Finance' })).toBe('graduate in Spring 2029; minor or second interest: Finance');
    expect(describeGoalChange({ minor: 'Finance' }, { minor: 'Finance' })).toBe('');
  });
});

describe('advisor insights', () => {
  const student = (name, majorId, rows, extra = {}) => ({ name, id: name, plan: { ...makePlan(majorId, rows, name), ...extra } });

  test('major changes are counted from and to, most common first', () => {
    const students = [
      student('A', 'finance', [], { majorChanges: [{ from: 'accounting', to: 'finance', at: '2026-01-01' }] }),
      student('B', 'finance', [], { majorChanges: [{ from: 'accounting', to: 'finance', at: '2026-02-01' }] }),
      student('C', 'marketing', [], { majorChanges: [{ from: 'general-business', to: 'marketing', at: '2026-03-01' }] }),
    ];
    const rows = majorChangeCounts(students);
    expect(rows.map((r) => [r.from, r.to, r.count])).toEqual([
      ['accounting', 'finance', 2],
      ['general-business', 'marketing', 1],
    ]);
    expect(majorChangeCounts(students, 'marketing')).toHaveLength(1);
  });

  test('only courses students chose are counted, once per student', () => {
    const students = [
      student('A', 'marketing', [['Fall 2026', [done('PSYC 11762'), done('ENG 11011'), done('MUS 22121')]]]),
      student('B', 'finance', [['Fall 2026', [done('PSYC 11762'), done('ENG 11011')]]]),
    ];
    const rows = chosenCourseCounts(students, COURSES);
    expect(rows[0]).toMatchObject({ code: 'PSYC 11762', count: 2, kind: 'kent-core' });
    expect(rows.some((r) => r.code === 'ENG 11011')).toBe(false);
  });

  test('a failed course is not counted as chosen', () => {
    const rows = chosenCourseCounts([student('A', 'marketing', [['Fall 2026', [done('PSYC 11762', 'F')]]])], COURSES);
    expect(rows).toEqual([]);
  });

  test('minors are grouped regardless of capitalisation', () => {
    const rows = minorCounts([student('A', 'finance', [], { goals: { minor: 'Entrepreneurship' } }), student('B', 'finance', [], { goals: { minor: 'entrepreneurship' } })]);
    expect(rows).toEqual([{ minor: 'Entrepreneurship', count: 2 }]);
  });

  test('students behind their graduation goal come first', () => {
    const late = student('Late', 'marketing', [['Fall 2026', [done('ENG 11011')]]], { goals: { targetTerm: '2027-spring' } });
    const none = student('None', 'marketing', [['Fall 2026', [done('ENG 11011')]]]);
    const rows = graduationGoals([none, late], COURSES, TODAY);
    expect(rows.map((r) => [r.student.name, r.goal.status])).toEqual([['Late', 'late']]);
  });
});

describe('goals and major changes in the store', () => {
  const setup = { name: 'Sam', majorId: 'marketing', completed: [] };

  test('saving goals notifies the advisor and keeps an approval valid', () => {
    const store = createStore();
    store.completeSetup(setup);
    store.submitForReview();
    store.decide('me', 'approved');
    const revision = store.getState().plan.revision;
    store.setGoals({ targetTerm: '2030-spring', minor: 'Finance' });
    const s = store.getState();
    expect(s.plan.goals).toEqual({ targetTerm: '2030-spring', minor: 'Finance' });
    expect(s.plan.revision).toBe(revision);
    expect(s.activity[0]).toMatchObject({ kind: 'goals', message: 'graduate in Spring 2030; minor or second interest: Finance' });
  });

  test('saving the same goals again does nothing', () => {
    const store = createStore();
    store.completeSetup(setup);
    store.setGoals({ minor: 'Finance' });
    store.setGoals({ minor: 'Finance' });
    expect(store.getState().activity).toHaveLength(1);
  });

  test('switching majors is remembered', () => {
    const store = createStore();
    store.completeSetup(setup);
    store.changeMajor('finance');
    expect(store.getState().plan.majorChanges).toMatchObject([{ from: 'marketing', to: 'finance' }]);
  });

  test('goals and major changes survive a reload, bad ones are dropped', () => {
    const storage = memoryStorage();
    const store = createStore(storage);
    store.completeSetup(setup);
    store.setGoals({ targetTerm: '2030-spring' });
    store.changeMajor('finance');
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    saved.state.plan.majorChanges.push({ from: 'astrology', to: 'finance', at: 'x' });
    storage.setItem(STORAGE_KEY, JSON.stringify(saved));
    const plan = createStore(storage).getState().plan;
    expect(plan.goals).toEqual({ targetTerm: '2030-spring' });
    expect(plan.majorChanges).toHaveLength(1);
  });
});
