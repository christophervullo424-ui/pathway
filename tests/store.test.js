import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { createStore, memoryStorage, reviewIsStale, STORAGE_KEY, syncFromStorage } from '../js/store.js';
import { generateRoute } from '../js/domain/generateRoute.js';
import { findCourse } from '../js/domain/progress.js';
import { COURSES } from '../js/data/catalog.js';
import { majorById } from '../js/data/majors.js';

// ECON 22060 is done, so MKTG 25010 (which needs it) can be added in these tests.
const setup = { name: 'Sam', majorId: 'marketing', completed: [{ code: 'ECON 22060', term: { season: 'Spring', year: 2026 }, grade: 'B' }] };

function student(storage = memoryStorage()) {
  const store = createStore(storage);
  store.completeSetup(setup);
  return store;
}

describe('student plan', () => {
  test('completeSetup creates a plan with an upcoming target semester', () => {
    const s = student().getState();
    expect(s.plan.name).toBe('Sam');
    expect(s.targetSemesterId).toBe(s.plan.semesters.at(-1).id);
  });

  test('startOver clears the plan and review but keeps the catalog and sign-in', () => {
    const store = createStore();
    store.signIn('student', 'student1@kent.edu');
    store.completeSetup(setup);
    store.submitForReview('Please check my plan');
    store.startOver();
    const s = store.getState();
    expect(s.plan).toBe(null);
    expect(s.review).toEqual({ status: 'not-submitted', comments: [] });
    expect(s.catalog.length).toBeGreaterThan(100);
    expect(s.session).toEqual({ role: 'student', email: 'student1@kent.edu' });
  });

  test('the sample student has completed and in-progress courses', () => {
    const store = createStore();
    store.loadSampleStudent();
    const plan = store.getState().plan;
    expect(plan.records.filter((r) => r.status === 'completed')).toHaveLength(6);
    expect(plan.records.some((r) => r.status === 'in-progress')).toBe(true);
  });

  test('saves to storage and loads it back', () => {
    const storage = memoryStorage();
    const a = student(storage);
    a.addCourse('MKTG 25010', a.getState().targetSemesterId);
    expect(createStore(storage).getState().plan.records.map((r) => r.code)).toEqual(['ECON 22060', 'MKTG 25010']);
  });

  test('subscribers hear about changes and can stop listening', () => {
    const store = student();
    let calls = 0;
    const stop = store.subscribe(() => calls++);
    store.addCourse('MKTG 25010', store.getState().targetSemesterId);
    stop();
    store.removeCourse('MKTG 25010');
    expect(calls).toBe(1);
  });

  test('a course under the major’s minimum grade is planned again as a retake', () => {
    const store = createStore();
    store.completeSetup({ name: 'Sam', majorId: 'accounting', completed: [{ code: 'ACCT 23020', term: { season: 'Fall', year: 2025 }, grade: 'C' }] });
    store.addCourse('ACCT 23020', store.getState().targetSemesterId);
    const recs = store.getState().plan.records.filter((r) => r.code === 'ACCT 23020');
    expect(recs).toHaveLength(1);
    expect(recs[0].status).toBe('planned');
  });
});

// Found by hand in Chrome: a class could be added before its prerequisite was taken.
describe('prerequisites when adding a course', () => {
  const fresh = (completed = []) => {
    const store = createStore();
    store.completeSetup({ name: 'Sam', majorId: 'marketing', completed });
    return store;
  };

  test('a class is refused, naming the missing prerequisite', () => {
    const store = fresh();
    const result = store.addCourse('MKTG 35030', store.getState().targetSemesterId);
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/^MKTG 35030 needs MKTG 25010 \(C or better\) first\./);
    expect(store.getState().plan.records).toHaveLength(0);
  });

  test('a prerequisite finished with too low a grade still blocks the class', () => {
    const store = fresh([{ code: 'ECON 22060', term: { season: 'Spring', year: 2026 }, grade: 'B' }, { code: 'MKTG 25010', term: { season: 'Spring', year: 2026 }, grade: 'D' }]);
    expect(store.addCourse('MKTG 35030', store.getState().targetSemesterId).message).toMatch(/needs MKTG 25010 \(C or better\)/);
  });

  test('a completed prerequisite lets the class in', () => {
    const store = fresh([{ code: 'ECON 22060', term: { season: 'Spring', year: 2026 }, grade: 'B' }]);
    expect(store.addCourse('MKTG 25010', store.getState().targetSemesterId).ok).toBe(true);
  });

  test('a prerequisite planned in an earlier semester lets the class in, but not one in the same semester', () => {
    const store = fresh([{ code: 'ECON 22060', term: { season: 'Spring', year: 2026 }, grade: 'B' }]);
    const first = store.getState().targetSemesterId;
    store.addCourse('MKTG 25010', first);
    expect(store.addCourse('MKTG 35030', first).ok).toBe(false);
    store.addSemester();
    const second = store.getState().plan.semesters.at(-1).id;
    expect(store.addCourse('MKTG 35030', second).ok).toBe(true);
  });

  test('"one of" prerequisites need only one of the courses', () => {
    const store = fresh([{ code: 'ECON 22060', term: { season: 'Spring', year: 2026 }, grade: 'B' }, { code: 'MKTG 25010', term: { season: 'Spring', year: 2026 }, grade: 'B' }]);
    // MKTG 35046 needs MKTG 25010 or MKTG 35035.
    expect(store.addCourse('MKTG 35046', store.getState().targetSemesterId).ok).toBe(true);
  });
});

describe('advisor review', () => {
  test('approving records the plan revision, and a later edit makes it stale', () => {
    const store = student();
    store.submitForReview();
    store.decide('me', 'approved');
    let s = store.getState();
    expect(s.review.status).toBe('approved');
    expect(reviewIsStale(s.plan, s.review)).toBe(false);
    store.addCourse('MKTG 25010', s.targetSemesterId);
    s = store.getState();
    expect(reviewIsStale(s.plan, s.review)).toBe(true);
  });

  test('requesting changes needs an advisor comment first', () => {
    const store = student();
    store.submitForReview();
    expect(() => store.decide('me', 'changes-requested')).toThrow(/comment/i);
    store.addComment('me', 'Take MKTG 35030 after MKTG 25010.', 'MKTG 35030');
    store.decide('me', 'changes-requested');
    expect(store.getState().review.status).toBe('changes-requested');
    expect(store.getState().review.comments.at(-1)).toMatchObject({ author: 'advisor', courseCode: 'MKTG 35030' });
  });

  test('advisor decisions on sample advisees are saved', () => {
    const storage = memoryStorage();
    const store = createStore(storage);
    const target = store.getState().advisees.find((a) => a.review.status === 'needs-review');
    store.decide(target.id, 'approved');
    expect(createStore(storage).getState().advisees.find((a) => a.id === target.id).review.status).toBe('approved');
  });

  test('every sample advisee has a full plan', () => {
    for (const a of createStore().getState().advisees) expect([a.name, a.plan.records.length > 30]).toEqual([a.name, true]);
  });
});

describe('student activity for the advisor', () => {
  test('setup itself is not reported', () => {
    expect(student().getState().activity).toEqual([]);
  });

  test('adding a course records one unread entry', () => {
    const store = student();
    store.addCourse('MKTG 25010', store.getState().targetSemesterId);
    expect(store.getState().activity).toMatchObject([{ added: [{ code: 'MKTG 25010', term: 'Spring 2027' }], dropped: [], via: 'manual', read: false }]);
  });

  test('dropping a course records a drop, newest first', () => {
    const store = student();
    store.addCourse('MKTG 25010', store.getState().targetSemesterId);
    store.removeCourse('MKTG 25010');
    expect(store.getState().activity.map((a) => [a.added.length, a.dropped.length])).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });

  test('moving a course is not reported', () => {
    const store = student();
    store.addSemester();
    store.addCourse('MKTG 25010', store.getState().targetSemesterId);
    store.moveCourse('MKTG 25010', '2027-fall');
    expect(store.getState().activity).toHaveLength(1);
  });

  test('a generated route is one entry', () => {
    const store = student();
    const p = generateRoute(store.getState().plan, majorById('marketing'), COURSES, { load: 'moderate', scope: 'next', count: 1, startTerm: { season: 'Spring', year: 2027 } });
    store.applyRoute(p);
    expect(store.getState().activity).toHaveLength(1);
    expect(store.getState().activity[0]).toMatchObject({ via: 'route' });
    expect(store.getState().activity[0].added.length).toBe(p.semesters[0].courses.length);
  });

  test('the advisor can mark everything read', () => {
    const store = student();
    store.addCourse('MKTG 25010', store.getState().targetSemesterId);
    store.markActivityRead();
    expect(store.getState().activity.every((a) => a.read)).toBe(true);
  });

  test('a message reaches the conversation and the advisor’s activity', () => {
    const store = student();
    store.addStudentComment('Can we meet this week?');
    expect(store.getState().review.comments.at(-1)).toMatchObject({ author: 'student', text: 'Can we meet this week?' });
    expect(store.getState().activity[0]).toMatchObject({ kind: 'message', message: 'Can we meet this week?', read: false });
  });

  test('a blank message is ignored', () => {
    const store = student();
    store.addStudentComment('   ');
    expect(store.getState().activity).toEqual([]);
  });

  test('submitting for review is logged, with the note', () => {
    const store = student();
    store.submitForReview('Is this load okay?');
    expect(store.getState().activity[0]).toMatchObject({ kind: 'submitted', message: 'Is this load okay?' });
  });
});

describe('catalog admin', () => {
  test('publishing applies drafts, clears them and writes one audit entry per course', () => {
    const store = createStore();
    store.saveDraft({ ...findCourse(store.getState().catalog, 'MKTG 35046'), title: 'Professional Selling and Negotiation' });
    store.saveDraft({ ...findCourse(store.getState().catalog, 'FIN 36054'), credits: 4 });
    expect(Object.keys(store.getState().drafts)).toHaveLength(2);
    store.publishDrafts();
    const s = store.getState();
    expect(s.drafts).toEqual({});
    expect(findCourse(s.catalog, 'MKTG 35046').title).toBe('Professional Selling and Negotiation');
    expect(s.audit).toHaveLength(2);
    expect(s.audit.map((a) => a.details).sort()).toEqual(['Changed credits from 3 to 4', 'Changed title to “Professional Selling and Negotiation”']);
  });

  test('a class-standing change is named in the audit log', () => {
    const store = createStore();
    const course = findCourse(store.getState().catalog, 'MKTG 35046');
    store.saveDraft({ ...course, prereq: { ...course.prereq, standing: 'junior' } });
    store.publishDrafts();
    expect(store.getState().audit[0].details).toBe('Changed class standing to junior');
  });

  test('a new course can be drafted and published', () => {
    const store = createStore();
    store.saveDraft({ code: 'MKTG 45099', title: 'Marketing with AI', credits: 3, prereq: { courses: [[{ code: 'MKTG 25010' }]] }, visible: true });
    store.publishDrafts();
    expect(store.getState().catalog.some((c) => c.code === 'MKTG 45099')).toBe(true);
    expect(store.getState().audit[0].action).toBe('Added course');
  });

  test('a plan keeps a course the admin later hides', () => {
    const store = createStore();
    // MKTG 35046 needs MKTG 25010, so this student has finished it.
    store.completeSetup({ ...setup, completed: [...setup.completed, { code: 'MKTG 25010', term: { season: 'Spring', year: 2026 }, grade: 'B' }] });
    expect(store.addCourse('MKTG 35046', store.getState().targetSemesterId).ok).toBe(true);
    store.saveDraft({ ...findCourse(store.getState().catalog, 'MKTG 35046'), visible: false });
    store.publishDrafts();
    const s = store.getState();
    expect(s.plan.records.map((r) => r.code)).toContain('MKTG 35046');
    expect(s.audit[0].action).toBe('Hid course');
  });
});

describe('saved data problems', () => {
  test('unreadable saved data opens fresh', () => {
    const storage = memoryStorage();
    storage.setItem(STORAGE_KEY, '{not json');
    const s = createStore(storage).getState();
    expect(s.plan).toBe(null);
    expect(s.catalog.length).toBeGreaterThan(100);
  });

  test('data saved by an older version opens fresh', () => {
    const storage = memoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, state: { plan: { name: 'Old' }, session: { role: 'student' } } }));
    const s = createStore(storage).getState();
    expect(s.plan).toBe(null);
    expect(s.session).toBe(null);
  });

  test('a saved plan with the wrong shape is ignored, the rest is kept', () => {
    const storage = memoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 4, state: { plan: { foo: 1 }, session: { role: 'student', email: 'student1@kent.edu' } } }));
    const s = createStore(storage).getState();
    expect(s.plan).toBe(null);
    expect(s.session).toEqual({ role: 'student', email: 'student1@kent.edu' });
  });

  test('a plan for a major that no longer exists is ignored', () => {
    const storage = memoryStorage();
    const a = student(storage);
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    saved.state.plan.majorId = 'astrology';
    storage.setItem(STORAGE_KEY, JSON.stringify(saved));
    expect(createStore(storage).getState().plan).toBe(null);
    expect(a.getState().plan.majorId).toBe('marketing');
  });

  test('the store works when storage throws', () => {
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    const safe = { getItem: (k) => { try { return broken.getItem(k); } catch { return null; } }, setItem: (k, v) => { try { broken.setItem(k, v); } catch { /* ignore */ } } };
    const store = createStore(safe);
    store.completeSetup(setup);
    expect(store.getState().plan.name).toBe('Sam');
  });
});

describe('keeping open tabs in sync', () => {
  test('each tab keeps its own sign-in across page loads', () => {
    const shared = memoryStorage();
    const studentTab = memoryStorage();
    const advisorTab = memoryStorage();
    createStore(shared, studentTab).signIn('student', 'student1@kent.edu');
    createStore(shared, advisorTab).signIn('advisor', 'jhayes@kent.edu');
    expect(createStore(shared, studentTab).getState().session).toEqual({ role: 'student', email: 'student1@kent.edu' });
    expect(createStore(shared, advisorTab).getState().session).toEqual({ role: 'advisor', email: 'jhayes@kent.edu' });
    expect(createStore(shared, memoryStorage()).getState().session).toEqual({ role: 'advisor', email: 'jhayes@kent.edu' });
  });

  test('signing out in one tab leaves the other signed in', () => {
    const shared = memoryStorage();
    const a = memoryStorage();
    const b = memoryStorage();
    createStore(shared, a).signIn('student', 'student1@kent.edu');
    createStore(shared, b).signIn('student', 'student1@kent.edu');
    createStore(shared, a).signOut();
    expect(createStore(shared, a).getState().session).toBe(null);
    expect(createStore(shared, b).getState().session).toEqual({ role: 'student', email: 'student1@kent.edu' });
  });

  test('another tab’s change arrives without changing who is signed in here', () => {
    const shared = memoryStorage();
    const studentTab = student(shared);
    studentTab.signIn('student', 'student1@kent.edu');
    const advisorTab = createStore(memoryStorage());
    advisorTab.signIn('advisor', 'jhayes@kent.edu');
    studentTab.addCourse('MKTG 25010', studentTab.getState().targetSemesterId);
    expect(syncFromStorage(advisorTab, shared.getItem(STORAGE_KEY))).toBe(true);
    expect(advisorTab.getState().activity).toHaveLength(1);
    expect(advisorTab.getState().plan.name).toBe('Sam');
    expect(advisorTab.getState().session).toEqual({ role: 'advisor', email: 'jhayes@kent.edu' });
  });

  test('nothing happens when the data is already the same or unreadable', () => {
    const shared = memoryStorage();
    const store = student(shared);
    expect(syncFromStorage(store, shared.getItem(STORAGE_KEY))).toBe(false);
    expect(syncFromStorage(store, '{bad json')).toBe(false);
  });
});
