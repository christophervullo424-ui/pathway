import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { addUser, assignAdvisor, changeRole, DEFAULT_ADVISOR, DEMO_ADMIN, removeUser, seedUsers, signInCheck, studentsOf } from '../js/domain/users.js';
import { createStore, memoryStorage, myAdvisor, myStudentIsAssigned } from '../js/store.js';

const students = [
  { name: 'Maya Thompson', email: 'mthompson84@kent.edu' },
  { name: 'Ethan Brooks', email: 'ebrooks11@kent.edu' },
];
const users = seedUsers(students);

describe('signing in by role', () => {
  test('a registered advisor opens the advisor workspace', () => {
    expect(signInCheck(users, 'advisor', DEFAULT_ADVISOR).ok).toBe(true);
  });

  test('a student email can’t open the admin workspace', () => {
    const r = signInCheck(users, 'admin', 'mthompson84@kent.edu');
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/registered as a student/);
  });

  test('an unknown email can sign up as a student, but not as an advisor or admin', () => {
    expect(signInCheck(users, 'student', 'newkid9@kent.edu')).toEqual({ ok: true, isNew: true });
    expect(signInCheck(users, 'advisor', 'newkid9@kent.edu').message).toMatch(/isn’t registered as an advisor.*jhayes@kent.edu/);
    expect(signInCheck(users, 'admin', 'newkid9@kent.edu').message).toMatch(/isn’t registered as a catalog admin.*akim@kent.edu/);
  });

  test('a non-Kent email is refused before roles are checked', () => {
    expect(signInCheck(users, 'student', 'kid@gmail.com').message).toBe('Use your Kent State email, ending in @kent.edu.');
  });
});

describe('managing users', () => {
  test('adding a student assigns the default advisor', () => {
    const r = addUser(users, { name: 'Ana Ruiz', email: 'ARuiz5@kent.edu', role: 'student' });
    expect(r.ok).toBe(true);
    expect(r.users['aruiz5@kent.edu']).toEqual({ email: 'aruiz5@kent.edu', name: 'Ana Ruiz', role: 'student', advisorEmail: DEFAULT_ADVISOR });
    expect(r.audit.action).toBe('Added user');
  });

  test('adding is refused for duplicates, non-Kent emails and blank names', () => {
    expect(addUser(users, { name: 'Dup', email: DEFAULT_ADVISOR, role: 'advisor' }).message).toMatch(/already an advisor/);
    expect(addUser(users, { name: 'X', email: 'x@gmail.com', role: 'student' }).ok).toBe(false);
    expect(addUser(users, { name: '  ', email: 'x1@kent.edu', role: 'student' }).message).toBe('Enter the person’s name.');
  });

  test('an advisor with students can’t be demoted or removed until they are reassigned', () => {
    expect(changeRole(users, DEFAULT_ADVISOR, 'student', DEMO_ADMIN).message).toMatch(/still advises 2 students/);
    expect(removeUser(users, DEFAULT_ADVISOR, DEMO_ADMIN).ok).toBe(false);
    let u = users;
    for (const s of students) u = assignAdvisor(u, s.email, 'dreyes@kent.edu').users;
    expect(studentsOf(u, DEFAULT_ADVISOR)).toEqual([]);
    expect(removeUser(u, DEFAULT_ADVISOR, DEMO_ADMIN).ok).toBe(true);
  });

  test('admins can’t change or remove themselves, and the last admin stays', () => {
    expect(changeRole(users, DEMO_ADMIN, 'student', DEMO_ADMIN).message).toMatch(/your own role/);
    expect(removeUser(users, DEMO_ADMIN, DEMO_ADMIN).message).toMatch(/remove yourself/);
    expect(changeRole(users, DEMO_ADMIN, 'advisor', 'someone@kent.edu').message).toMatch(/at least one catalog admin/);
  });

  test('only students are assigned to advisors, and only to advisors', () => {
    expect(assignAdvisor(users, DEFAULT_ADVISOR, 'dreyes@kent.edu').ok).toBe(false);
    expect(assignAdvisor(users, 'mthompson84@kent.edu', DEMO_ADMIN).ok).toBe(false);
    expect(assignAdvisor(users, 'mthompson84@kent.edu', DEFAULT_ADVISOR).message).toMatch(/already assigned/);
  });
});

describe('users in the store', () => {
  test('only a signed-in admin can manage users, and changes are audited', () => {
    const store = createStore();
    store.signIn('student', 'kid1@kent.edu');
    expect(store.addUser({ name: 'A', email: 'a1@kent.edu', role: 'student' }).message).toBe('Only catalog admins can manage users.');
    const admin = createStore();
    admin.signIn('admin', DEMO_ADMIN);
    expect(admin.addUser({ name: 'Dr. Lee', email: 'jlee2@kent.edu', role: 'advisor' }).ok).toBe(true);
    expect(admin.getState().audit[0]).toMatchObject({ actor: 'Alex Kim', action: 'Added user', target: 'jlee2@kent.edu' });
  });

  test('a new student signs themselves up and gets the default advisor', () => {
    const store = createStore();
    store.signIn('student', 'Kid1@Kent.edu');
    store.completeSetup({ name: 'Kai', majorId: 'finance', completed: [] });
    expect(store.getState().users['kid1@kent.edu']).toEqual({ email: 'kid1@kent.edu', name: 'Kai', role: 'student', advisorEmail: DEFAULT_ADVISOR });
    expect(myAdvisor(store.getState()).name).toBe('Jordan Hayes');
  });

  test('reassigning the student moves them to the other advisor', () => {
    const shared = memoryStorage();
    const student = createStore(shared);
    student.signIn('student', 'kid1@kent.edu');
    student.completeSetup({ name: 'Kai', majorId: 'finance', completed: [] });
    const admin = createStore(shared);
    admin.signIn('admin', DEMO_ADMIN);
    expect(admin.assignAdvisor('kid1@kent.edu', 'dreyes@kent.edu').ok).toBe(true);
    const ellis = createStore(shared);
    ellis.signIn('advisor', DEFAULT_ADVISOR);
    expect(myStudentIsAssigned(ellis.getState())).toBe(false);
    const reyes = createStore(shared);
    reyes.signIn('advisor', 'dreyes@kent.edu');
    expect(myStudentIsAssigned(reyes.getState())).toBe(true);
  });

  test('advisor comments carry the signed-in advisor’s name', () => {
    const shared = memoryStorage();
    const student = createStore(shared);
    student.signIn('student', 'kid1@kent.edu');
    student.completeSetup({ name: 'Kai', majorId: 'finance', completed: [] });
    const reyes = createStore(shared);
    reyes.signIn('advisor', 'dreyes@kent.edu');
    reyes.addComment('me', 'Hello');
    expect(reyes.getState().review.comments.at(-1).authorName).toBe('Dr. Dana Reyes');
  });
});
