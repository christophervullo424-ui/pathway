import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { isKentEmail, kentEmailError } from '../js/domain/email.js';
import { createStore, CREDIT_HARD_MAX, memoryStorage, MESSAGE_MAX } from '../js/store.js';
import { findCourse } from '../js/domain/progress.js';
import { COURSES } from '../js/data/catalog.js';

const setup = { name: 'Sam', majorId: 'marketing', completed: [] };
function student() {
  const store = createStore();
  store.signIn('student', 'sam12@kent.edu');
  store.completeSetup(setup);
  return store;
}
const creditsIn = (store, id) => store.getState().plan.records.filter((r) => r.semesterId === id).reduce((n, r) => n + findCourse(COURSES, r.code).credits, 0);
const openCourses = COURSES.filter((c) => !c.prereq && c.visible && c.credits === 3);

describe('Kent email', () => {
  test('accepts Kent addresses in any case, with spaces trimmed', () => {
    for (const e of ['jdoe12@kent.edu', 'Morgan.Ellis@KENT.EDU', '  sam_r-2@kent.edu ']) expect([e, isKentEmail(e)]).toEqual([e, true]);
  });

  test('rejects other domains, look-alikes and malformed addresses', () => {
    for (const e of ['', 'jdoe@gmail.com', 'jdoe@kent.com', 'jdoe@kent.edu.co', 'jdoe@mail.kent.edu', 'jdoe@kentstate.edu', 'jdoe', '@kent.edu', 'j doe@kent.edu', 'jdoe@@kent.edu', 'j..doe@kent.edu', '.jdoe@kent.edu', 'jdoe.@kent.edu', '<script>@kent.edu']) {
      expect([e, isKentEmail(e)]).toEqual([e, false]);
    }
  });

  test('explains what is wrong', () => {
    expect(kentEmailError('')).toBe('Enter your Kent State email.');
    expect(kentEmailError('jdoe')).toMatch(/@kent\.edu/);
    expect(kentEmailError('jdoe@gmail.com')).toBe('Use your Kent State email, ending in @kent.edu.');
    expect(kentEmailError('j doe@kent.edu')).toMatch(/spaces/);
    expect(kentEmailError('jdoe@kent.edu')).toBe(null);
  });

  test('signing in needs a Kent email, and the address is saved in lowercase', () => {
    const store = createStore();
    expect(store.signIn('student', 'sam@gmail.com')).toEqual({ ok: false, message: 'Use your Kent State email, ending in @kent.edu.' });
    expect(store.getState().session).toBe(null);
    expect(store.signIn('advisor', 'jhayes@kent.edu').ok).toBe(true);
    expect(store.getState().session).toEqual({ role: 'advisor', email: 'jhayes@kent.edu' });
  });

  test('a saved sign-in without a valid Kent email counts as signed out', () => {
    const tab = memoryStorage();
    tab.setItem('pathway:tab-session', JSON.stringify({ role: 'admin', email: 'boss@gmail.com' }));
    expect(createStore(memoryStorage(), tab).getState().session).toBe(null);
    tab.setItem('pathway:tab-session', 'student');
    expect(createStore(memoryStorage(), tab).getState().session).toBe(null);
  });

  test('the student’s email is kept on their plan for the advisor', () => {
    expect(student().getState().plan.email).toBe('sam12@kent.edu');
  });
});

describe('credit limit', () => {
  test(`a semester can’t go past ${CREDIT_HARD_MAX} credits`, () => {
    const store = student();
    const sem = store.getState().targetSemesterId;
    const results = openCourses.slice(0, 9).map((c) => store.addCourse(c.code, sem));
    expect(results.slice(0, 7).every((r) => r.ok)).toBe(true);
    expect(results[7]).toMatchObject({ ok: false });
    expect(results[7].message).toMatch(/24 credits.*dean’s approval above 21/);
    expect(creditsIn(store, sem)).toBe(21);
  });

  test('moving a course into a full semester is refused too', () => {
    const store = student();
    const first = store.getState().targetSemesterId;
    for (const c of openCourses.slice(0, 7)) store.addCourse(c.code, first);
    store.addSemester();
    const second = store.getState().plan.semesters.at(-1).id;
    store.addCourse(openCourses[8].code, second);
    expect(store.moveCourse(openCourses[8].code, first).ok).toBe(false);
    expect(store.setStatus(openCourses[8].code, { status: 'planned', semesterId: first }).ok).toBe(false);
    expect(creditsIn(store, first)).toBe(21);
  });
});

describe('things the pages never offer are refused', () => {
  test('a course that isn’t in the catalog', () => {
    const store = student();
    expect(store.addCourse('FAKE 99999', store.getState().targetSemesterId)).toEqual({ ok: false, message: 'FAKE 99999 isn’t in the catalog.' });
  });

  test('a semester that isn’t in the plan, or one in the past', () => {
    const store = createStore();
    store.completeSetup({ ...setup, completed: [{ code: 'ENG 11011', term: { season: 'Fall', year: 2025 }, grade: 'A' }] });
    expect(store.addCourse('MKTG 25010', '2031-fall').ok).toBe(false);
    expect(store.addCourse('MKTG 25010', '2025-fall').message).toMatch(/already started or ended/);
  });

  test('a hidden course can’t be newly added', () => {
    const store = student();
    store.saveDraft({ ...findCourse(COURSES, 'MKTG 35046'), visible: false });
    store.publishDrafts();
    expect(store.addCourse('MKTG 35046', store.getState().targetSemesterId).message).toMatch(/no longer offered/);
  });

  test('semesters stop eight years ahead', () => {
    const store = student();
    let last;
    for (let i = 0; i < 40; i++) last = store.addSemester();
    expect(last.ok).toBe(false);
    expect(last.message).toMatch(/eight years ahead/);
    expect(store.getState().plan.semesters.length).toBeLessThanOrEqual(17);
  });

  test('setup needs a real name and major', () => {
    expect(createStore().completeSetup({ name: '   ', majorId: 'marketing', completed: [] }).ok).toBe(false);
    expect(createStore().completeSetup({ name: 'Sam', majorId: 'astrology', completed: [] }).ok).toBe(false);
    expect(createStore().completeSetup({ name: 'x'.repeat(41), majorId: 'marketing', completed: [] }).ok).toBe(false);
  });

  test(`messages are cut to ${MESSAGE_MAX} characters`, () => {
    const store = student();
    store.addStudentComment('x'.repeat(5000));
    expect(store.getState().review.comments.at(-1).text.length).toBe(MESSAGE_MAX);
  });

  test('a catalog draft with impossible details is refused', () => {
    const store = createStore();
    const c = findCourse(COURSES, 'MKTG 25010');
    for (const bad of [{ ...c, credits: 99 }, { ...c, credits: 0 }, { ...c, credits: 2.5 }, { ...c, title: '  ' }, { ...c, code: 'mktg25010' }]) expect(store.saveDraft(bad).ok).toBe(false);
    expect(store.getState().drafts).toEqual({});
  });
});

describe('prerequisite loops', () => {
  test('a loop through other courses is found, a normal chain is not', async () => {
    const { findPrereqCycle } = await import('../js/domain/prereqText.js');
    // MKTG 35035 already needs MKTG 25010, so making MKTG 25010 need MKTG 35035 is a loop.
    expect(findPrereqCycle(COURSES, 'MKTG 25010', [[{ code: 'MKTG 35035' }]])).toEqual(['MKTG 25010', 'MKTG 35035', 'MKTG 25010']);
    expect(findPrereqCycle(COURSES, 'MKTG 35035', [[{ code: 'MKTG 25010' }]])).toBe(null);
  });
});
