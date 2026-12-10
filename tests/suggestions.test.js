import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { makePlan } from './helpers/fixtures.js';
import { createStore, memoryStorage, STORAGE_KEY } from '../js/store.js';
import { comparePlans, previewPlan } from '../js/domain/suggestions.js';
import { estimateGraduation } from '../js/domain/progress.js';
import { checkPlan } from '../js/domain/routeCheck.js';
import { describeActivity } from '../js/domain/activity.js';
import { addCourse, removeCourse } from '../js/domain/planOps.js';
import { nextTerm, termId } from '../js/domain/terms.js';
import { COURSES } from '../js/data/catalog.js';
import { majorById } from '../js/data/majors.js';
import { sampleAdvisees } from '../js/data/advisees.js';

const STUDENT = 'student1@kent.edu';
const ADVISOR = 'jhayes@kent.edu';
const OTHER_ADVISOR = 'dreyes@kent.edu';

/** A student with an empty upcoming semester. asAdvisor/asStudent switch who is signed in. */
function setup(completed = []) {
  const storage = memoryStorage();
  const store = createStore(storage);
  const asStudent = () => store.signIn('student', STUDENT);
  const asAdvisor = (email = ADVISOR) => store.signIn('advisor', email);
  asStudent();
  store.completeSetup({ name: 'Sam', majorId: 'marketing', completed });
  const sem = store.getState().targetSemesterId;
  const codes = () => store.getState().plan.records.map((r) => r.code);
  const proposals = () => store.getState().review.proposals ?? [];
  return { store, storage, asStudent, asAdvisor, sem, codes, proposals };
}

describe('advisor suggestions', () => {
  test('suggesting a class doesn’t change the plan until the student accepts', () => {
    const t = setup();
    t.asAdvisor();
    expect(t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem }).ok).toBe(true);
    expect(t.codes()).toEqual([]);
    expect(t.proposals()).toHaveLength(1);
    t.asStudent();
    expect(t.store.acceptSuggestions([t.proposals()[0].id])).toMatchObject({ ok: true, accepted: 1 });
    expect(t.codes()).toEqual(['ECON 22060']);
    expect(t.proposals()).toHaveLength(0);
  });

  test('an advisor can’t accept their own suggestion', () => {
    const t = setup();
    t.asAdvisor();
    t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem });
    expect(t.store.acceptSuggestions([t.proposals()[0].id]).ok).toBe(false);
    expect(t.codes()).toEqual([]);
  });

  test('only the student’s own advisor can suggest changes', () => {
    const t = setup();
    expect(t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem }).ok).toBe(false);
    t.asAdvisor(OTHER_ADVISOR);
    expect(t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem }).ok).toBe(false);
    expect(t.proposals()).toHaveLength(0);
  });

  test('declining leaves the plan alone and tells the advisor', () => {
    const t = setup();
    t.asAdvisor();
    t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem });
    t.asStudent();
    t.store.declineSuggestion(t.proposals()[0].id);
    expect(t.codes()).toEqual([]);
    expect(t.proposals()).toHaveLength(0);
    expect(describeActivity(t.store.getState().activity[0], 'Sam')).toMatch(/^Sam declined your suggestion to add ECON 22060 to /);
  });

  test('a drop waits for the student too', () => {
    const t = setup();
    t.store.addCourse('ECON 22060', t.sem);
    t.asAdvisor();
    expect(t.store.suggestChange('me', { type: 'drop', code: 'ECON 22060' }).ok).toBe(true);
    expect(t.codes()).toEqual(['ECON 22060']);
    t.asStudent();
    t.store.acceptSuggestions(t.proposals().map((p) => p.id));
    expect(t.codes()).toEqual([]);
    expect(describeActivity(t.store.getState().activity[0], 'Sam')).toMatch(/^Sam accepted your suggestion and dropped ECON 22060 from /);
  });

  test('only planned classes can be suggested as drops', () => {
    const t = setup([{ code: 'ECON 22060', term: { season: 'Spring', year: 2026 }, grade: 'B' }]);
    t.asAdvisor();
    expect(t.store.suggestChange('me', { type: 'drop', code: 'ECON 22060' }).ok).toBe(false);
    expect(t.store.suggestChange('me', { type: 'drop', code: 'MKTG 25010' }).ok).toBe(false);
  });

  test('the same class isn’t suggested twice, and one already planned is refused', () => {
    const t = setup();
    t.asAdvisor();
    t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem });
    expect(t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem }).ok).toBe(false);
    t.asStudent();
    t.store.acceptSuggestions(t.proposals().map((p) => p.id));
    t.asAdvisor();
    expect(t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem }).ok).toBe(false);
  });

  test('the advisor can take a suggestion back, the student can’t remove it that way', () => {
    const t = setup();
    t.asAdvisor();
    t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem });
    const id = t.proposals()[0].id;
    t.asStudent();
    t.store.withdrawProposal('me', id);
    expect(t.proposals()).toHaveLength(1);
    t.asAdvisor();
    t.store.withdrawProposal('me', id);
    expect(t.proposals()).toHaveLength(0);
  });

  test('a missing prerequisite needs the advisor to waive it, and the waiver clears the warning', () => {
    const t = setup();
    t.asAdvisor();
    const refused = t.store.suggestChange('me', { type: 'add', code: 'MKTG 25010', semesterId: t.sem });
    expect(refused).toMatchObject({ ok: false, needsWaiver: true });
    expect(t.store.suggestChange('me', { type: 'add', code: 'MKTG 25010', semesterId: t.sem, waive: true }).ok).toBe(true);
    t.asStudent();
    expect(t.store.acceptSuggestions(t.proposals().map((p) => p.id)).ok).toBe(true);
    expect(checkPlan(t.store.getState().plan, COURSES).filter((w) => w.kind === 'prerequisite')).toEqual([]);
  });

  test('a suggested prerequisite counts for a later suggestion, and accepting out of order explains why not', () => {
    const t = setup();
    const later = termId(nextTerm(t.store.getState().plan.semesters.at(-1).term));
    t.asAdvisor();
    t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem });
    // The later semester isn't in the plan yet; accepting adds it.
    expect(t.store.suggestChange('me', { type: 'add', code: 'MKTG 25010', semesterId: later }).ok).toBe(true);
    t.asStudent();
    const second = t.proposals().find((p) => p.code === 'MKTG 25010');
    const early = t.store.acceptSuggestions([second.id]);
    expect(early.ok).toBe(false);
    expect(early.message).toMatch('ECON 22060');
    // Accepting everything works whatever the order.
    expect(t.store.acceptSuggestions([...t.proposals()].reverse().map((p) => p.id))).toMatchObject({ ok: true, accepted: 2 });
    expect(t.store.getState().plan.semesters.some((s) => s.id === later)).toBe(true);
  });

  test('the 21-credit limit still holds, counting what’s already suggested', () => {
    const t = setup();
    t.asAdvisor();
    const threes = COURSES.filter((c) => c.visible && c.credits === 3 && !c.prereq).slice(0, 8);
    const results = threes.map((c) => t.store.suggestChange('me', { type: 'add', code: c.code, semesterId: t.sem }).ok);
    expect(results).toEqual([true, true, true, true, true, true, true, false]);
  });

  test('a suggestion clears itself when the student makes the change on their own', () => {
    const t = setup();
    t.asAdvisor();
    t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem });
    t.asStudent();
    t.store.addCourse('ECON 22060', t.sem);
    expect(t.proposals()).toHaveLength(0);
  });

  test('suggestions are saved, and broken ones are dropped on load', () => {
    const t = setup();
    t.asAdvisor();
    t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem });
    expect(createStore(t.storage).getState().review.proposals).toHaveLength(1);
    const raw = JSON.parse(t.storage.getItem(STORAGE_KEY));
    raw.state.review.proposals.push({ id: 'x', type: 'explode', code: 4 });
    t.storage.setItem(STORAGE_KEY, JSON.stringify(raw));
    expect(createStore(t.storage).getState().review.proposals).toHaveLength(1);
  });

  test('an open tab picks up a suggestion made in another tab', () => {
    const t = setup();
    const studentTab = createStore(t.storage);
    t.asAdvisor();
    t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem });
    expect(studentTab.receive(t.storage.getItem(STORAGE_KEY))).toBe(true);
    expect(studentTab.getState().review.proposals).toHaveLength(1);
  });

  test('a saved activity entry from an accepted suggestion loads back', () => {
    const t = setup();
    t.asAdvisor();
    t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem });
    t.asStudent();
    t.store.acceptSuggestions(t.proposals().map((p) => p.id));
    expect(createStore(t.storage).getState().activity).toHaveLength(1);
  });

  test('starting over clears suggestions', () => {
    const t = setup();
    t.asAdvisor();
    t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem });
    t.store.startOver();
    expect(t.proposals()).toHaveLength(0);
  });

  test('works for a sample advisee, with nothing applied', () => {
    const t = setup();
    t.asAdvisor();
    const s = t.store.getState();
    const a = s.advisees.find((x) => s.users[x.email]?.advisorEmail === ADVISOR && x.plan.records.some((r) => r.status === 'planned'));
    const code = a.plan.records.find((r) => r.status === 'planned').code;
    expect(t.store.suggestChange(a.id, { type: 'drop', code }).ok).toBe(true);
    const after = t.store.getState().advisees.find((x) => x.id === a.id);
    expect(after.review.proposals).toHaveLength(1);
    expect(after.plan.records.some((r) => r.code === code)).toBe(true);
  });
});

describe('student requests', () => {
  test('a refusal for a prerequisite says the student can ask', () => {
    const t = setup();
    expect(t.store.addCourse('MKTG 25010', t.sem)).toMatchObject({ ok: false, canAsk: true });
    expect(t.store.addCourse('NOPE 10000', t.sem).canAsk).toBeUndefined();
  });

  test('the advisor adds a requested class straight to the plan, and the student is told', () => {
    const t = setup();
    expect(t.store.askAdvisor('MKTG 25010', t.sem, 'I took it at Tri-C').ok).toBe(true);
    expect(t.codes()).toEqual([]);
    expect(describeActivity(t.store.getState().activity[0], 'Sam')).toMatch(/^Sam asked you to add MKTG 25010 to /);
    t.asAdvisor();
    expect(t.store.answerRequest('me', t.proposals()[0].id, true).ok).toBe(true);
    expect(t.codes()).toEqual(['MKTG 25010']);
    expect(t.proposals()).toHaveLength(0);
    expect(t.store.getState().review.comments.at(-1)).toMatchObject({ author: 'advisor', courseCode: 'MKTG 25010' });
    // The advisor isn't notified about their own change.
    expect(t.store.getState().activity[0].read).toBe(true);
    expect(checkPlan(t.store.getState().plan, COURSES).filter((w) => w.kind === 'prerequisite')).toEqual([]);
  });

  test('declining a request leaves the plan alone and passes on the reason', () => {
    const t = setup();
    t.store.askAdvisor('MKTG 25010', t.sem);
    t.asAdvisor();
    t.store.answerRequest('me', t.proposals()[0].id, false, 'Take ECON first.');
    expect(t.codes()).toEqual([]);
    expect(t.proposals()).toHaveLength(0);
    expect(t.store.getState().review.comments.at(-1).text).toMatch('Take ECON first.');
  });

  test('a student can’t approve their own request, but can cancel it', () => {
    const t = setup();
    t.store.askAdvisor('MKTG 25010', t.sem);
    const id = t.proposals()[0].id;
    expect(t.store.answerRequest('me', id, true).ok).toBe(false);
    expect(t.store.acceptSuggestions([id]).ok).toBe(false);
    expect(t.codes()).toEqual([]);
    t.store.withdrawProposal('me', id);
    expect(t.proposals()).toHaveLength(0);
  });

  test('an advisor can’t turn their own suggestion into an add', () => {
    const t = setup();
    t.asAdvisor();
    t.store.suggestChange('me', { type: 'add', code: 'ECON 22060', semesterId: t.sem });
    expect(t.store.answerRequest('me', t.proposals()[0].id, true).ok).toBe(false);
    expect(t.codes()).toEqual([]);
  });

  test('an approved plan stays approved when the advisor adds the class themselves', () => {
    const t = setup();
    t.store.submitForReview('');
    t.asAdvisor();
    t.store.decide('me', 'approved');
    t.asStudent();
    t.store.askAdvisor('MKTG 25010', t.sem);
    t.asAdvisor();
    t.store.answerRequest('me', t.proposals()[0].id, true);
    const s = t.store.getState();
    expect(s.review.reviewedRevision).toBe(s.plan.revision);
  });

  test('asking twice is refused', () => {
    const t = setup();
    t.store.askAdvisor('MKTG 25010', t.sem);
    expect(t.store.askAdvisor('MKTG 25010', t.sem).ok).toBe(false);
  });
});

describe('effect on graduation', () => {
  const TODAY = new Date(2026, 11, 7);
  const maya = () => sampleAdvisees().find((a) => a.name === 'Maya Thompson').plan;

  test('dropping a required class shows the requirement it leaves open', () => {
    const plan = maya();
    const rec = plan.records.find((r) => r.status === 'planned' && r.code.startsWith('MKTG'));
    const c = comparePlans(plan, removeCourse(plan, rec.code), majorById(plan.majorId), COURSES, TODAY);
    expect(c.opened.length).toBeGreaterThan(0);
    expect(c.creditsAfter).toBeLessThan(c.creditsBefore);
    expect(c.outcome).toBe('worse');
  });

  test('filling in what’s missing reads as better', () => {
    const plan = maya();
    const planned = plan.records.filter((r) => r.status === 'planned' && r.code.startsWith('MKTG'));
    const short = planned.slice(0, 2).reduce((p, r) => removeCourse(p, r.code), plan);
    const c = comparePlans(short, plan, majorById(plan.majorId), COURSES, TODAY);
    expect(c.outcome).toBe('better');
    expect(c.covered.length).toBeGreaterThan(0);
  });

  test('a light or skipped term never makes an added class push graduation back', () => {
    const major = majorById('marketing');
    const plan = makePlan('marketing', [['Fall 2026', [['ECON 22060', 'in-progress']]], ['Spring 2027', []]]);
    const base = estimateGraduation(plan, major, COURSES, TODAY).term;
    const adds = [
      { type: 'add', code: 'ENG 11011', semesterId: '2027-spring' },
      { type: 'add', code: 'COMM 15000', semesterId: '2027-fall' },
      { type: 'add', code: 'ECON 22061', semesterId: '2028-spring' },
    ];
    const spread = previewPlan(plan, adds, major, COURSES);
    expect(estimateGraduation(spread, major, COURSES, TODAY).term).toEqual(base);
  });

  test('dropping a class never makes graduation look sooner', () => {
    const major = majorById('marketing');
    const plan = maya();
    const last = plan.semesters.at(-1).id;
    const inLast = plan.records.filter((r) => r.semesterId === last).map((r) => r.code);
    const oneLeft = inLast.slice(1).reduce((p, code) => removeCourse(p, code), plan);
    const c = comparePlans(oneLeft, removeCourse(oneLeft, inLast[0]), major, COURSES, TODAY);
    expect(c.shift).toBeGreaterThanOrEqual(0);
  });

  test('preview drops and adds without touching the original', () => {
    const major = majorById('marketing');
    const plan = addCourse(makePlan('marketing', [['Spring 2027', []]]), 'ECON 22060', '2027-spring');
    const changes = [{ type: 'drop', code: 'ECON 22060' }, { type: 'add', code: 'ENG 11011', semesterId: '2027-spring' }];
    expect(previewPlan(plan, changes, major, COURSES).records.map((r) => r.code)).toEqual(['ENG 11011']);
    expect(plan.records.map((r) => r.code)).toEqual(['ECON 22060']);
  });

  test('says which requirement a class counts toward', () => {
    const major = majorById('marketing');
    const plan = makePlan('marketing', [['Spring 2027', []]]);
    const c = comparePlans(plan, addCourse(plan, 'ECON 22060', '2027-spring'), major, COURSES, TODAY);
    expect(c.toward.length).toBeGreaterThan(0);
  });

  test('a class for a requirement that’s already met doesn’t count toward it', () => {
    const major = majorById('marketing');
    const plan = makePlan('marketing', [['Fall 2025', [['MATH 11010', 'completed', 'B']]], ['Spring 2027', []]]);
    const c = comparePlans(plan, addCourse(plan, 'MATH 10051', '2027-spring'), major, COURSES, TODAY);
    expect(c.toward.filter((n) => /^Kent Core Math/.test(n))).toEqual([]);
  });

  const threes = COURSES.filter((c) => c.visible && c.credits === 3 && !c.prereq).map((c) => c.code);
  const load = (n) => makePlan('marketing', [['Spring 2027', threes.slice(0, n).map((code) => [code, 'planned'])]]);
  const loadNotes = (before, after) => comparePlans(load(before), load(after), majorById('marketing'), COURSES, TODAY).warnings.filter((m) => /credits planned/.test(m));

  test('going over 18 credits or under full-time is flagged, with the semester', () => {
    expect(loadNotes(6, 7)).toHaveLength(1);
    expect(loadNotes(6, 7)[0]).toMatch(/^Spring 2027: 21 credits planned/);
    expect(loadNotes(4, 3)).toHaveLength(1);
    expect(loadNotes(4, 3)[0]).toMatch(/^Spring 2027: 9 credits planned/);
  });

  test('filling up a light semester isn’t flagged', () => {
    expect(loadNotes(0, 1)).toEqual([]);
    expect(loadNotes(1, 2)).toEqual([]);
    expect(loadNotes(4, 6)).toEqual([]);
  });
});
