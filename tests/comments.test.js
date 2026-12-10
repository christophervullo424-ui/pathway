import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { createStore, isMyComment, memoryStorage } from '../js/store.js';

const STUDENT = 'student1@kent.edu';
const ADVISOR = 'jhayes@kent.edu';
const OTHER_ADVISOR = 'dreyes@kent.edu';

/** A student and their advisor who have each sent one message. */
function setup() {
  const storage = memoryStorage();
  const store = createStore(storage);
  const asStudent = (email = STUDENT) => store.signIn('student', email);
  const asAdvisor = (email = ADVISOR) => store.signIn('advisor', email);
  asStudent();
  store.completeSetup({ name: 'Sam', majorId: 'marketing', completed: [] });
  store.addStudentComment('From the student');
  asAdvisor();
  store.addComment('me', 'From the advisor', 'ECON 22060');
  const comments = () => store.getState().review.comments;
  const texts = () => comments().map((c) => c.text);
  const idOf = (text) => comments().find((c) => c.text === text).id;
  return { store, storage, asStudent, asAdvisor, comments, texts, idOf };
}

describe('deleting comments', () => {
  test('a student deletes their own message', () => {
    const t = setup();
    t.asStudent();
    expect(t.store.deleteComment('me', t.idOf('From the student')).ok).toBe(true);
    expect(t.texts()).toEqual(['From the advisor']);
  });

  test('a student can’t delete their advisor’s comment', () => {
    const t = setup();
    t.asStudent();
    expect(t.store.deleteComment('me', t.idOf('From the advisor')).ok).toBe(false);
    expect(t.texts()).toHaveLength(2);
  });

  test('an advisor deletes their own comment, but not the student’s', () => {
    const t = setup();
    expect(t.store.deleteComment('me', t.idOf('From the student')).ok).toBe(false);
    expect(t.texts()).toHaveLength(2);
    expect(t.store.deleteComment('me', t.idOf('From the advisor')).ok).toBe(true);
    expect(t.texts()).toEqual(['From the student']);
  });

  test('another advisor, another student or a signed-out visitor can’t delete anything', () => {
    const t = setup();
    const tryBoth = () => {
      for (const c of t.comments()) expect(t.store.deleteComment('me', c.id).ok).toBe(false);
    };
    t.asAdvisor(OTHER_ADVISOR);
    tryBoth();
    t.asStudent('student2@kent.edu');
    tryBoth();
    t.store.signOut();
    tryBoth();
    expect(t.texts()).toHaveLength(2);
  });

  test('a new advisor can’t delete what the previous advisor wrote', () => {
    const t = setup();
    t.store.signIn('admin', 'akim@kent.edu');
    expect(t.store.assignAdvisor(STUDENT, OTHER_ADVISOR).ok).toBe(true);
    t.asAdvisor(OTHER_ADVISOR);
    expect(t.store.deleteComment('me', t.idOf('From the advisor')).ok).toBe(false);
    expect(t.texts()).toHaveLength(2);
  });

  test('the advisor’s notification of a deleted message goes too, and no other', () => {
    const t = setup();
    t.asStudent();
    t.store.addStudentComment('Keep me');
    t.store.deleteComment('me', t.idOf('From the student'));
    expect(t.store.getState().activity.filter((a) => a.kind === 'message').map((a) => a.message)).toEqual(['Keep me']);
  });

  test('deleting a note sent with a submission keeps the submission', () => {
    const t = setup();
    t.asStudent();
    t.store.submitForReview('Please look at spring');
    t.store.deleteComment('me', t.idOf('Please look at spring'));
    const entry = t.store.getState().activity.find((a) => a.kind === 'submitted');
    expect(entry.message).toBe(undefined);
    expect(t.store.getState().review.status).toBe('needs-review');
  });

  test('comments saved before deleting existed still belong to whoever wrote them', () => {
    const t = setup();
    const old = (c) => ({ ...c, by: undefined });
    const [fromStudent, fromAdvisor] = t.comments().map(old);
    t.asStudent();
    expect([fromStudent, fromAdvisor].map((c) => isMyComment(t.store.getState(), c))).toEqual([true, false]);
    t.asAdvisor();
    expect([fromStudent, fromAdvisor].map((c) => isMyComment(t.store.getState(), c))).toEqual([false, true]);
  });

  test('an advisor deletes their comment to a sample student, and it stays deleted', () => {
    const t = setup();
    t.store.addComment('a01', 'Hello Maya');
    const all = (s) => s.getState().advisees.find((a) => a.id === 'a01').review.comments;
    const mine = all(t.store).find((c) => c.text === 'Hello Maya');
    const hers = all(t.store).find((c) => c.author === 'student');
    expect(t.store.deleteComment('a01', hers.id).ok).toBe(false);
    expect(t.store.deleteComment('a01', mine.id).ok).toBe(true);
    expect(all(createStore(t.storage)).map((c) => c.id)).toEqual([hers.id]);
  });
});

describe('a reason with a suggestion', () => {
  const suggest = (note) => {
    const t = setup();
    const sem = t.store.getState().targetSemesterId;
    expect(t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: sem, note }).ok).toBe(true);
    return { ...t, proposal: () => t.store.getState().review.proposals[0] };
  };

  test('is saved with the suggestion', () => {
    const t = suggest('  It counts toward your business core. ');
    expect(t.proposal().note).toBe('It counts toward your business core.');
    expect(createStore(t.storage).getState().review.proposals[0].note).toBe('It counts toward your business core.');
  });

  test('is optional and has a length limit', () => {
    expect('note' in suggest('   ').proposal()).toBe(false);
    expect('note' in suggest(undefined).proposal()).toBe(false);
    expect(suggest('x'.repeat(5000)).proposal().note.length <= 600).toBe(true);
  });
});
