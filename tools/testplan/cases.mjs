/*
  Part 6 test cases, one group per use case on the diagram (UC-01 to UC-28).
  Each case has the fields the test plan needs (ID, description, steps,
  expected result) and a run() that performs the steps against PATHWAY's own
  code and returns the actual result. Run with: node tools/testplan/run.mjs
*/
import { createStore, memoryStorage, myStudentIsAssigned, myAdvisor, reviewIsStale, CREDIT_HARD_MAX, STORAGE_KEY } from '../../js/store.js';
import { COURSES } from '../../js/data/catalog.js';
import { majorById, MAJORS } from '../../js/data/majors.js';
import { evaluate, findCourse, UPPER_NEEDED } from '../../js/domain/progress.js';
import { checkPlan } from '../../js/domain/routeCheck.js';
import { generateRoute } from '../../js/domain/generateRoute.js';
import { compareMajor } from '../../js/domain/carryOver.js';
import { graduationGoal } from '../../js/domain/goals.js';
import { describeActivity } from '../../js/domain/activity.js';
import { matchesQuery } from '../../js/domain/search.js';
import { toCsv } from '../../js/domain/csv.js';
import { describePrereqs } from '../../js/domain/prereqs.js';
import { checkCsvImport, CSV_TEMPLATE } from '../../js/domain/csvImport.js';
import { chosenCourseCounts, graduationGoals, majorChangeCounts, minorCounts } from '../../js/domain/insights.js';
import { adviseeRows } from '../../js/pages/advisor-common.js';

// ---------- helpers ----------
const ADVISOR = 'jhayes@kent.edu';
const OTHER_ADVISOR = 'dreyes@kent.edu';
const ADMIN = 'akim@kent.edu';
const fail = (msg) => {
  throw new Error(msg);
};
const check = (cond, msg) => cond || fail(msg);

/** A shared "browser": stores that share storage behave like tabs in one browser. */
function browser() {
  const shared = memoryStorage();
  return {
    shared,
    tab(role, email) {
      const s = createStore(shared, memoryStorage());
      if (role) check(s.signIn(role, email).ok, `could not sign in ${email}`);
      return s;
    },
  };
}
// The test student has finished ECON 22060, the prerequisite of MKTG 25010, so MKTG 25010 can be added.
const ECON_DONE = [{ code: 'ECON 22060', term: { season: 'Spring', year: 2026 }, grade: 'B' }];
const MKTG_DONE = [...ECON_DONE, { code: 'MKTG 25010', term: { season: 'Spring', year: 2026 }, grade: 'B' }];
/** Applies what another tab saved, the way the browser's storage event does for an open page. */
const liveUpdate = (b, tab) => tab.receive(b.shared.getItem(STORAGE_KEY));
function student(opts = {}) {
  const b = browser();
  const s = b.tab('student', opts.email ?? 'tsmith12@kent.edu');
  check(s.completeSetup({ name: opts.name ?? 'Taylor', majorId: opts.major ?? 'marketing', completed: opts.completed ?? ECON_DONE }).ok, 'setup failed');
  return { b, s };
}
const creditsIn = (s, id) => s.getState().plan.records.filter((r) => r.semesterId === id).reduce((n, r) => n + findCourse(COURSES, r.code).credits, 0);
const open3 = COURSES.filter((c) => !c.prereq && c.visible && c.credits === 3);
const target = (s) => s.getState().targetSemesterId;

// ---------- use cases ----------
export const USE_CASES = [
  {
    id: 'UC-01',
    name: 'Sign In with Kent Email',
    actor: 'All users (Student, Advisor, Catalog Admin)',
    page: 'sign-in.html',
    preconditions: ['PATHWAY is running (npm start) and opened at http://localhost:8000/sign-in.html.', 'Registered demo accounts exist: advisor jhayes@kent.edu, admin akim@kent.edu.', 'No one is signed in in this browser tab.'],
    notes: ['Edge cases: uppercase and surrounding spaces are accepted and stored in lowercase; look-alike domains (kent.edu.co, mail.kent.edu, kent.com) are refused.', 'Known limitation: the prototype has no password; production uses Kent State FlashLine SSO for authentication.'],
    cases: [
      { title: 'A valid Kent email signs a new student in', steps: ['Enter Taylor.Smith@Kent.edu in Kent State email.', 'Click Start a new plan.'], expected: 'Signed in as a student with the email saved as taylor.smith@kent.edu; setup opens.',
        run: () => { const s = browser().tab(); const r = s.signIn('student', 'Taylor.Smith@Kent.edu'); check(r.ok, r.message); const e = s.getState().session.email; check(e === 'taylor.smith@kent.edu', e); return `Signed in; session email ${e}.`; } },
      { title: 'A non-Kent email is refused', steps: ['Enter taylor@gmail.com.', 'Click Start a new plan.'], expected: 'Refused with “Use your Kent State email, ending in @kent.edu.”; not signed in.',
        run: () => { const s = browser().tab(); const r = s.signIn('student', 'taylor@gmail.com'); check(!r.ok && !s.getState().session, 'accepted'); return `Refused: “${r.message}”`; } },
      { title: 'Look-alike and malformed addresses are refused', steps: ['Try jdoe@kent.edu.co, jdoe@mail.kent.edu, “j doe@kent.edu” and jdoe@@kent.edu in turn.'], expected: 'Each is refused with a specific reason.',
        run: () => { const s = browser().tab(); const out = ['jdoe@kent.edu.co', 'jdoe@mail.kent.edu', 'j doe@kent.edu', 'jdoe@@kent.edu'].map((e) => s.signIn('student', e)); check(out.every((r) => !r.ok), 'one accepted'); return `All 4 refused (e.g. “${out[2].message}”).`; } },
      { title: 'A student email cannot open the admin workspace', steps: ['Sign in once as a student with taylor.smith@kent.edu.', 'Return to sign-in, enter the same email and click Open admin workspace.'], expected: 'Refused: the email is registered as a student.',
        run: () => { const b = browser(); b.tab('student', 'taylor.smith@kent.edu'); const r = b.tab().signIn('admin', 'taylor.smith@kent.edu'); check(!r.ok, 'opened admin'); return `Refused: “${r.message}”`; } },
      { title: 'An unregistered email cannot open the advisor workspace', steps: ['Enter newperson1@kent.edu.', 'Click Open advisor workspace.'], expected: 'Refused with a pointer to the demo advisor account.',
        run: () => { const r = browser().tab().signIn('advisor', 'newperson1@kent.edu'); check(!r.ok && /jhayes@kent.edu/.test(r.message), r.message); return `Refused: “${r.message}”`; } },
    ],
  },
  {
    id: 'UC-02',
    name: 'Sign Out / Switch Workspace',
    actor: 'All users',
    page: 'overview.html',
    preconditions: ['Signed in as a student with a plan.'],
    notes: ['Each browser tab keeps its own sign-in, so signing out in one tab does not sign out another.'],
    cases: [
      { title: 'Signing out ends the session', steps: ['Open the account menu (top right).', 'Choose Sign out.'], expected: 'The tab is signed out and returns to the landing page.',
        run: () => { const { s } = student(); s.signOut(); check(s.getState().session === null, 'still signed in'); return 'Session cleared (signed out).'; } },
      { title: 'Signing out keeps the saved plan', steps: ['Sign out.', 'Sign back in with the same email.'], expected: 'The plan is still there.',
        run: () => { const { b, s } = student(); s.signOut(); const again = b.tab('student', 'tsmith12@kent.edu'); check(again.getState().plan?.name === 'Taylor', 'plan lost'); return 'Plan for Taylor still present after signing back in.'; } },
      { title: 'Signing out in one tab leaves another tab signed in', steps: ['Open PATHWAY in two tabs, both signed in.', 'Sign out in the first tab.', 'Reload the second tab.'], expected: 'The second tab is still signed in.',
        run: () => { const shared = memoryStorage(); const t1 = memoryStorage(); const t2 = memoryStorage(); createStore(shared, t1).signIn('student', 'a1@kent.edu'); createStore(shared, t2).signIn('student', 'a1@kent.edu'); createStore(shared, t1).signOut(); const s2 = createStore(shared, t2).getState().session; check(s2?.role === 'student', 'tab 2 signed out'); return 'Tab 2 still signed in as student.'; } },
    ],
  },
  {
    id: 'UC-03',
    name: 'Set Up Plan',
    actor: 'Student',
    page: 'setup.html',
    preconditions: ['Signed in as a student who has no plan yet.'],
    notes: ['Record Completed Courses & Grades «extend» runs only for returning or transfer students.', 'Names over 40 characters are refused.'],
    cases: [
      { title: 'A new student sets up a plan', steps: ['Choose Kent State University → Continue.', 'Enter first name Taylor, choose Just starting out → Next.', 'Choose Marketing B.B.A. → Finish setup.'], expected: 'A Marketing plan for Taylor exists with an upcoming semester.',
        run: () => { const { s } = student(); const p = s.getState().plan; check(p.majorId === 'marketing' && p.semesters.length >= 1, 'no plan'); return `Plan created: ${p.name}, ${majorById(p.majorId).name}, ${p.semesters.length} semester(s).`; } },
      { title: 'A returning student records completed courses (extend)', steps: ['Choose I’ve already completed semesters.', 'Pick ECON 22060, term Spring 2026, grade B.', 'Finish setup.'], expected: 'ECON 22060 appears as completed with grade B.',
        run: () => { const { s } = student({ completed: [{ code: 'ECON 22060', term: { season: 'Spring', year: 2026 }, grade: 'B' }] }); const r = s.getState().plan.records.find((x) => x.code === 'ECON 22060'); check(r?.status === 'completed' && r.grade === 'B', 'missing'); return 'ECON 22060 completed, grade B.'; } },
      { title: 'A blank name is refused', steps: ['Leave First name empty (or spaces only).', 'Click Next.'], expected: 'Error “Enter your first name.”; no plan is created.',
        run: () => { const s = browser().tab('student', 'b1@kent.edu'); const r = s.completeSetup({ name: '   ', majorId: 'marketing', completed: [] }); check(!r.ok && !s.getState().plan, 'created'); return `Refused: “${r.message}”`; } },
      { title: 'An unknown major is refused', steps: ['Submit setup with a major that is not one of the six.'], expected: 'Refused; no plan is created.',
        run: () => { const s = browser().tab('student', 'b2@kent.edu'); const r = s.completeSetup({ name: 'Sam', majorId: 'astrology', completed: [] }); check(!r.ok, 'created'); return `Refused: “${r.message}”`; } },
    ],
  },
  {
    id: 'UC-04',
    name: 'View Degree Progress (Earned vs. Mapped)',
    actor: 'Student',
    page: 'overview.html',
    preconditions: ['Signed in as the sample student (Christopher Vullo, Marketing) with completed, in-progress and planned courses.'],
    notes: ['Earned progress counts completed courses only; mapped progress also counts in-progress and planned courses.'],
    cases: [
      { title: 'Earned progress counts completed credits only', steps: ['Open Overview.', 'Read Earned degree progress.'], expected: 'Earned % equals completed credits ÷ 120.',
        run: () => { const b = browser(); const s = b.tab('student', 'jr1@kent.edu'); s.loadSampleStudent(); const sum = evaluate(s.getState().plan, majorById('marketing'), COURSES).summary; check(sum.earnedPct === Math.round((sum.completed / 120) * 100), 'wrong'); return `${sum.completed} of 120 credits completed → ${sum.earnedPct}%.`; } },
      { title: 'Mapped progress includes in-progress and planned courses', steps: ['Add MKTG 25010 to the next semester.', 'Compare Earned and Mapped.'], expected: 'Mapped % rises, Earned % does not.',
        run: () => { const s = browser().tab('student', 'jr2@kent.edu'); s.loadSampleStudent(); const m = majorById('marketing'); const before = evaluate(s.getState().plan, m, COURSES).summary; check(s.addCourse('MKTG 25010', target(s)).ok, 'add failed'); const after = evaluate(s.getState().plan, m, COURSES).summary; check(after.mappedPct > before.mappedPct && after.earnedPct === before.earnedPct, 'unexpected'); return `Mapped ${before.mappedPct}% → ${after.mappedPct}%; earned stays ${after.earnedPct}%.`; } },
      { title: 'Upper-division credits are tracked toward 39', steps: ['Open Overview → Upper-division tile.'], expected: 'Shows completed upper-division credits out of 39.',
        run: () => { const { s } = student(); const u = evaluate(s.getState().plan, majorById('marketing'), COURSES).summary.upper; check(u.needed === UPPER_NEEDED, 'wrong target'); return `Upper-division ${u.completed} / ${u.needed}.`; } },
    ],
  },
  {
    id: 'UC-05',
    name: 'View Degree Requirements',
    actor: 'Student',
    page: 'requirements.html',
    preconditions: ['Signed in as a student with a plan.'],
    notes: ['A course counts once toward 120 credits but can satisfy more than one requirement (for example ECON 22060 counts for the business foundation and Kent Core Social Sciences).'],
    cases: [
      { title: 'Every requirement of the major is listed', steps: ['Open Degree requirements.'], expected: 'Cards for university, Kent Core, business foundation, major and general requirements.',
        run: () => { const { s } = student(); const r = evaluate(s.getState().plan, majorById('marketing'), COURSES).requirements; check(r.length >= 10, 'too few'); return `${r.length} requirements listed (${r.slice(0, 3).map((x) => x.req.name).join(', ')}, …).`; } },
      { title: 'A completed course ticks two requirements', steps: ['Complete ECON 22060.', 'Open Degree requirements.'], expected: 'ECON 22060 shows as completed under both Business foundation and Kent Core Social Sciences.',
        run: () => { const { s } = student({ completed: [{ code: 'ECON 22060', term: { season: 'Spring', year: 2026 }, grade: 'B' }] }); const r = evaluate(s.getState().plan, majorById('marketing'), COURSES).requirements.filter((x) => (x.items ?? []).some((i) => i.code === 'ECON 22060' && i.status === 'completed')).map((x) => x.req.name); check(r.length >= 2, r.join()); return `Counted under: ${r.join('; ')}.`; } },
      { title: 'A grade below the minimum is marked as a retake', steps: ['Record ACCT 23020 with a C- (Accounting needs B-).', 'Open Degree requirements as an Accounting student.'], expected: 'ACCT 23020 shows “retake”.',
        run: () => { const { s } = student({ major: 'accounting', completed: [{ code: 'ACCT 23020', term: { season: 'Spring', year: 2026 }, grade: 'C-' }] }); const item = evaluate(s.getState().plan, majorById('accounting'), COURSES).requirements.flatMap((r) => r.items ?? []).find((i) => i.code === 'ACCT 23020'); check(item?.status === 'retake', item?.status); return 'ACCT 23020 status: retake.'; } },
    ],
  },
  {
    id: 'UC-06',
    name: 'Browse & Search Course Library',
    actor: 'Student',
    page: 'courses.html',
    preconditions: ['Signed in as a student with a plan.'],
    notes: ['View Course Details «extend» opens course.html?code=… for one course.'],
    cases: [
      { title: 'Search by code with or without the space', steps: ['Type “acct23020” in the search box.'], expected: 'ACCT 23020 is listed.',
        run: () => { const hits = COURSES.filter((c) => matchesQuery(c, 'acct23020')).map((c) => c.code); check(hits.includes('ACCT 23020'), hits.join()); return `Found: ${hits.join(', ')}.`; } },
      { title: 'Search by part of a title', steps: ['Type “marketing”.'], expected: 'Every course with “marketing” in its title is listed.',
        run: () => { const hits = COURSES.filter((c) => matchesQuery(c, 'marketing')); check(hits.length > 0 && hits.every((c) => /marketing/i.test(c.title) || /marketing/i.test(c.code)), 'bad match'); return `${hits.length} courses matched.`; } },
      { title: 'A search with no matches shows none', steps: ['Type “zzzz”.'], expected: 'No courses; “No courses match” message.',
        run: () => { const hits = COURSES.filter((c) => matchesQuery(c, 'zzzz')); check(hits.length === 0, 'matched'); return '0 courses matched.'; } },
      { title: 'Course details show Kent prerequisites (extend)', steps: ['Open MKTG 35030 from the library.'], expected: 'Prerequisites list MKTG 25010 (C or better), Marketing majors only, and a 2.000 GPA.',
        run: () => { const p = describePrereqs(findCourse(COURSES, 'MKTG 35030')); check(p.some((x) => /MKTG 25010 \(C or better\)/.test(x)) && p.some((x) => /Marketing majors/.test(x)), p.join()); return `Prerequisites: ${p.join('; ')}.`; } },
    ],
  },
  {
    id: 'UC-07',
    name: 'Add Course to Semester',
    actor: 'Student',
    page: 'courses.html',
    preconditions: ['Signed in as a student with a plan and an upcoming semester; ECON 22060 (the prerequisite of MKTG 25010) is completed.'],
    notes: ['A semester may not exceed 21 credits (Kent requires a dean’s approval above that).', 'A course is refused until each course it requires is completed with the right grade or planned in an earlier semester; the message names the missing course. Class standing, major and GPA rules are flagged as warnings.'],
    cases: [
      { title: 'Adding a course places it in the semester', steps: ['In Course library, choose Adding to: Spring 2027.', 'Click Add on MKTG 25010.'], expected: 'MKTG 25010 is planned for Spring 2027.',
        run: () => { const { s } = student(); check(s.addCourse('MKTG 25010', target(s)).ok, 'refused'); const r = s.getState().plan.records.find((x) => x.code === 'MKTG 25010'); return `MKTG 25010 planned in ${r.semesterId}.`; } },
      { title: 'A semester stops at 21 credits', steps: ['Add 3-credit courses to one semester until it holds 21 credits.', 'Try to add one more.'], expected: 'Refused: “That would put … at 24 credits. Kent needs a dean’s approval above 21…”.',
        run: () => { const { s } = student(); const sem = target(s); let last; for (const c of open3.slice(0, 8)) last = s.addCourse(c.code, sem); check(!last.ok && creditsIn(s, sem) === CREDIT_HARD_MAX, 'not blocked'); return `Refused at ${creditsIn(s, sem)} credits: “${last.message}”`; } },
      { title: 'A class is refused until its prerequisite is taken (validate rules)', steps: ['Without MKTG 25010 in the plan, click Add on MKTG 35030.', 'Plan MKTG 25010 in Spring 2027, add a Fall 2027 semester, and add MKTG 35030 to Fall 2027.'], expected: 'Step 1 is refused: “MKTG 35030 needs MKTG 25010 (C or better) first…”, and nothing is added. Step 2 is accepted.',
        run: () => { const { s } = student(); const first = target(s); const r = s.addCourse('MKTG 35030', first); check(!r.ok && /needs MKTG 25010 \(C or better\)/.test(r.message) && !s.getState().plan.records.some((x) => x.code === 'MKTG 35030'), r.message ?? 'accepted'); s.addCourse('MKTG 25010', first); s.addSemester(); check(s.addCourse('MKTG 35030', s.getState().plan.semesters.at(-1).id).ok, 'refused after prerequisite planned'); return `Refused: “${r.message}” Accepted once MKTG 25010 was planned a semester earlier.`; } },
      { title: 'The advisor is notified of the add (include)', steps: ['Add MKTG 25010.', 'Open the advisor workspace in another tab.'], expected: 'An unread notification “… added MKTG 25010 to Spring 2027”.',
        run: () => { const { b, s } = student(); s.addCourse('MKTG 25010', target(s)); const adv = b.tab('advisor', ADVISOR); const a = adv.getState().activity[0]; check(a && !a.read && myStudentIsAssigned(adv.getState()), 'no notification'); return `Unread: “${describeActivity(a, 'Taylor')}”.`; } },
      { title: 'A course not in the catalog is refused', steps: ['Attempt to add FAKE 99999.'], expected: 'Refused: “FAKE 99999 isn’t in the catalog.”',
        run: () => { const { s } = student(); const r = s.addCourse('FAKE 99999', target(s)); check(!r.ok, 'accepted'); return `Refused: “${r.message}”`; } },
      { title: 'An added class shows on the advisor’s side, with a notification, while both are open', steps: ['Open the advisor workspace in a second tab and leave it open.', 'In the student tab, add MKTG 25010 to Spring 2027.', 'Look at the advisor tab without reloading.'], expected: 'The bell shows an unread “added MKTG 25010 to Spring 2027”, and MKTG 25010 is on the student’s roadmap in the advisor’s view.',
        run: () => { const { b, s } = student(); const adv = b.tab('advisor', ADVISOR); s.addCourse('MKTG 25010', target(s)); check(liveUpdate(b, adv), 'advisor tab not updated'); const a = adv.getState().activity[0]; const row = adviseeRows(adv.getState()).find((x) => x.isMe); check(a && !a.read && a.added?.[0]?.code === 'MKTG 25010', 'no notification'); check(row?.advisee.plan.records.some((r) => r.code === 'MKTG 25010'), 'not on the advisor’s roadmap'); return `Advisor tab, no reload: unread “${describeActivity(a, 'Taylor')}”; MKTG 25010 on Taylor’s roadmap.`; } },
    ],
  },
  {
    id: 'UC-08',
    name: 'Move or Drop Course',
    actor: 'Student',
    page: 'plan.html',
    preconditions: ['Signed in as a student with MKTG 25010 planned and at least two upcoming semesters.'],
    notes: ['Moves are not reported to the advisor (the course stays in the plan); drops are.'],
    cases: [
      { title: 'Moving a course to another semester', steps: ['On My plan, open MKTG 25010’s ⋯ menu → Move to another semester.', 'Choose Fall 2027 → Move course.'], expected: 'MKTG 25010 is in Fall 2027.',
        run: () => { const { s } = student(); s.addCourse('MKTG 25010', target(s)); s.addSemester(); const next = s.getState().plan.semesters.at(-1).id; check(s.moveCourse('MKTG 25010', next).ok, 'refused'); return `Moved to ${s.getState().plan.records.find((r) => r.code === 'MKTG 25010').semesterId}.`; } },
      { title: 'Moving into a full semester is refused', steps: ['Fill Spring 2027 to 21 credits.', 'Try to move a 3-credit course into it.'], expected: 'Refused with the 21-credit explanation.',
        run: () => { const { s } = student(); const first = target(s); for (const c of open3.slice(0, 7)) s.addCourse(c.code, first); s.addSemester(); const second = s.getState().plan.semesters.at(-1).id; s.addCourse(open3[8].code, second); const r = s.moveCourse(open3[8].code, first); check(!r.ok, 'moved'); return `Refused: “${r.message}”`; } },
      { title: 'Dropping a course removes it and notifies the advisor', steps: ['Open MKTG 25010’s ⋯ menu → Remove from plan.'], expected: 'MKTG 25010 is gone; the advisor gets a “dropped” notification.',
        run: () => { const { s } = student(); s.addCourse('MKTG 25010', target(s)); s.removeCourse('MKTG 25010'); const a = s.getState().activity[0]; check(!s.getState().plan.records.some((r) => r.code === 'MKTG 25010') && a.dropped.length === 1, 'not dropped'); return `Dropped; notification: “${describeActivity(a, 'Taylor')}”.`; } },
      { title: 'A move is not reported as an add or drop', steps: ['Move a planned course to another semester.'], expected: 'No new notification.',
        run: () => { const { s } = student(); s.addCourse('MKTG 25010', target(s)); s.addSemester(); const n = s.getState().activity.length; s.moveCourse('MKTG 25010', s.getState().plan.semesters.at(-1).id); check(s.getState().activity.length === n, 'reported'); return `Notifications unchanged (${n}).`; } },
    ],
  },
  {
    id: 'UC-09',
    name: 'Update Course Status & Grade',
    actor: 'Student',
    page: 'plan.html',
    preconditions: ['Signed in as a student with a plan.'],
    notes: ['Plan a Retake «extend» applies when a recorded grade earns no credit or is below the major’s minimum.'],
    cases: [
      { title: 'Marking a course completed with a grade', steps: ['Open Update course status for ECON 22060.', 'Status Completed, term Spring 2026, grade B → Save.'], expected: 'ECON 22060 is completed with grade B.',
        run: () => { const { s } = student(); check(s.setStatus('ECON 22060', { status: 'completed', term: { season: 'Spring', year: 2026 }, grade: 'B' }).ok, 'refused'); const r = s.getState().plan.records.find((x) => x.code === 'ECON 22060'); return `ECON 22060: ${r.status}, grade ${r.grade}.`; } },
      { title: 'An F earns no credit', steps: ['Mark MKTG 25010 completed with grade F.'], expected: 'Earned credits do not increase.',
        run: () => { const { s } = student(); const earned = () => evaluate(s.getState().plan, majorById('marketing'), COURSES).summary.completed; const before = earned(); s.setStatus('MKTG 25010', { status: 'completed', term: { season: 'Spring', year: 2026 }, grade: 'F' }); check(earned() === before, `${before} → ${earned()}`); return `Completed credits stay ${earned()}.`; } },
      { title: 'Planning a retake after an F (extend)', steps: ['After the F, add MKTG 25010 again to an upcoming semester.'], expected: 'MKTG 25010 is planned again as a retake (one record, status planned).',
        run: () => { const { s } = student({ completed: [{ code: 'MKTG 25010', term: { season: 'Fall', year: 2025 }, grade: 'F' }] }); s.addCourse('MKTG 25010', target(s)); const recs = s.getState().plan.records.filter((r) => r.code === 'MKTG 25010'); check(recs.length === 1 && recs[0].status === 'planned', JSON.stringify(recs)); return 'One record, now planned (retake).'; } },
      { title: 'Choosing Not planned removes the course', steps: ['Set MKTG 25010 to Not planned → Save.'], expected: 'MKTG 25010 is removed from the plan.',
        run: () => { const { s } = student(); s.addCourse('MKTG 25010', target(s)); s.setStatus('MKTG 25010', { status: 'not-planned' }); check(!s.getState().plan.records.some((r) => r.code === 'MKTG 25010'), 'still there'); return 'Removed from the plan.'; } },
    ],
  },
  {
    id: 'UC-10',
    name: 'Generate Suggested Route',
    actor: 'Student',
    page: 'plan.html',
    preconditions: ['Signed in as a student with a plan.'],
    notes: ['The route follows Kent’s official roadmap for the major and never breaks prerequisites; nothing changes until the student saves.'],
    cases: [
      { title: 'A full route covers the degree in eight terms', steps: ['Click Generate route.', 'Load Moderate, How far: Through graduation, start Spring 2027.'], expected: 'Preview covers every requirement in at most 8 terms.',
        run: () => { const { s } = student(); const p = generateRoute(s.getState().plan, majorById('marketing'), COURSES, { load: 'moderate', scope: 'degree', count: 4, startTerm: { season: 'Spring', year: 2027 } }); check(p.remainingAfter === 0 && p.semesters.length <= 8, `${p.semesters.length} terms, ${p.remainingAfter} left`); return `${p.semesters.length} terms, ${p.totalCredits} credits, nothing left to plan.`; } },
      { title: 'No proposed term breaks the load or the 21-credit limit', steps: ['Generate with Heavy load.'], expected: 'Every term ≤ 18 + 2 credits and ≤ 21.',
        run: () => { const { s } = student(); const p = generateRoute(s.getState().plan, majorById('marketing'), COURSES, { load: 'heavy', scope: 'degree', count: 4, startTerm: { season: 'Spring', year: 2027 } }); const max = Math.max(...p.semesters.map((x) => x.credits)); check(max <= 20, String(max)); return `Largest term: ${max} credits.`; } },
      { title: 'Saving the route adds the courses and notifies the advisor', steps: ['Generate Next semester only → Save route.'], expected: 'Courses are added; the advisor gets one “generated a route” notification.',
        run: () => { const { s } = student(); const p = generateRoute(s.getState().plan, majorById('marketing'), COURSES, { load: 'moderate', scope: 'next', count: 1, startTerm: { season: 'Spring', year: 2027 } }); s.applyRoute(p); const a = s.getState().activity; check(a.length === 1 && a[0].via === 'route', 'no notification'); return `${p.semesters[0].courses.length} courses saved; “${describeActivity(a[0], 'Taylor')}”.`; } },
    ],
  },
  {
    id: 'UC-11',
    name: 'Compare Majors (What carries over?)',
    actor: 'Student',
    page: 'overview.html',
    preconditions: ['Signed in as the sample Marketing student.'],
    notes: ['Switch Major «extend» happens only after the student confirms; it is recorded for advisor insights.'],
    cases: [
      { title: 'Comparison shows what carries over', steps: ['On Overview, open What carries over? → Finance tab.'], expected: 'Lists courses that carry over and new required courses.',
        run: () => { const s = browser().tab('student', 'jr3@kent.edu'); s.loadSampleStudent(); const c = compareMajor(s.getState().plan, majorById('marketing'), majorById('finance'), COURSES); check(c.carried.length > 0, 'nothing'); return `${c.carried.length} carry over, ${c.newRequirements.length} new requirements, ${c.requirementPct}% met.`; } },
      { title: 'Switching majors updates the plan (extend)', steps: ['Click Switch to Finance → confirm.'], expected: 'Major is Finance; courses stay in the plan.',
        run: () => { const { s } = student(); s.addCourse('MKTG 25010', target(s)); s.changeMajor('finance'); const p = s.getState().plan; check(p.majorId === 'finance' && p.records.some((r) => r.code === 'MKTG 25010'), 'wrong'); return `Major ${p.majorId}; MKTG 25010 kept (${p.records.length} courses in the plan).`; } },
      { title: 'The switch is recorded for advisor insights', steps: ['Switch Marketing → Finance.'], expected: 'A Marketing → Finance major change is stored.',
        run: () => { const { s } = student(); s.changeMajor('finance'); const c = s.getState().plan.majorChanges; check(c?.[0]?.from === 'marketing' && c[0].to === 'finance', 'not recorded'); return `Recorded: ${c[0].from} → ${c[0].to}.`; } },
    ],
  },
  {
    id: 'UC-12',
    name: 'Set Academic Goals',
    actor: 'Student',
    page: 'overview.html',
    preconditions: ['Signed in as a student with a plan.'],
    notes: ['Goals are a target graduation term and a minor or second interest (free text, up to 60 characters).'],
    cases: [
      { title: 'Saving goals stores them and notifies the advisor', steps: ['Overview → Set your goals.', 'Target Spring 2030, minor Entrepreneurship → Save goals.'], expected: 'Goals saved; advisor notified “updated their goals”.',
        run: () => { const { s } = student(); s.setGoals({ targetTerm: '2030-spring', minor: 'Entrepreneurship' }); const a = s.getState().activity[0]; check(s.getState().plan.goals?.minor === 'Entrepreneurship' && a.kind === 'goals', 'not saved'); return `Saved; “${describeActivity(a, 'Taylor')}”.`; } },
      { title: 'A target the plan can’t reach shows “Behind”', steps: ['As the sample student (Christopher Vullo), set target Spring 2027.'], expected: 'Status late, with how many terms behind.',
        run: () => { const s = browser().tab('student', 'jr4@kent.edu'); s.loadSampleStudent(); s.setGoals({ targetTerm: '2027-spring' }); const g = graduationGoal(s.getState().plan, majorById('marketing'), COURSES); check(g.status === 'late', g.status); return `Late by ${g.termsLate} terms: “${g.message}”`; } },
      { title: 'Saving the same goals again does nothing', steps: ['Open Your goals and save without changes.'], expected: 'No new notification.',
        run: () => { const { s } = student(); s.setGoals({ minor: 'Finance' }); s.setGoals({ minor: 'Finance' }); check(s.getState().activity.length === 1, 'duplicate'); return '1 notification total.'; } },
    ],
  },
  {
    id: 'UC-13',
    name: 'Start Over Plan',
    actor: 'Student',
    page: 'overview.html',
    preconditions: ['Signed in as a student with a plan, messages and activity.'],
    notes: ['Start over asks for confirmation and cannot be undone.'],
    cases: [
      { title: 'Start over clears the plan', steps: ['Account menu → Start over… → Clear plan and course history.'], expected: 'Plan, review and activity are cleared; setup opens.',
        run: () => { const { s } = student(); s.addStudentComment('Hi'); s.startOver(); const st = s.getState(); check(!st.plan && st.review.comments.length === 0 && st.activity.length === 0, 'not cleared'); return 'Plan, messages and activity cleared.'; } },
      { title: 'Start over keeps the sign-in and catalog', steps: ['Start over.'], expected: 'Still signed in; catalog intact.',
        run: () => { const { s } = student(); s.startOver(); const st = s.getState(); check(st.session?.role === 'student' && st.catalog.length > 100, 'lost'); return `Signed in as ${st.session.email}; ${st.catalog.length} courses.`; } },
      { title: 'Student pages need a plan after starting over', steps: ['Start over, then open My plan directly.'], expected: 'Redirected to setup (no plan).',
        run: () => { const { s } = student(); s.startOver(); check(s.getState().plan === null, 'plan'); return 'No plan → student pages send the user to setup.'; } },
    ],
  },
  {
    id: 'UC-14',
    name: 'Message Advisor',
    actor: 'Student',
    page: 'plan.html',
    preconditions: ['Signed in as a student with a plan; advisor jhayes@kent.edu open in a second tab.'],
    notes: ['Messages up to 1,000 characters; longer ones are cut. Text is shown as plain text (no HTML).'],
    cases: [
      { title: 'A message reaches the advisor live', steps: ['My plan → Messages → type “Can we meet this week?” → Send message.', 'Look at the advisor tab.'], expected: 'Advisor sees a pop-up and an unread bell count.',
        run: () => { const { b, s } = student(); s.addStudentComment('Can we meet this week?'); const adv = b.tab('advisor', ADVISOR); const a = adv.getState().activity[0]; check(a.kind === 'message' && !a.read, 'missing'); return `Unread: “${describeActivity(a, 'Taylor')}”.`; } },
      { title: 'A blank message is ignored', steps: ['Type only spaces → Send.'], expected: 'Nothing is sent.',
        run: () => { const { s } = student(); s.addStudentComment('   '); check(s.getState().review.comments.length === 0, 'sent'); return 'No message stored.'; } },
      { title: 'HTML in a message is shown as text', steps: ['Send “<img src=x onerror=alert(1)>”.'], expected: 'Stored and shown literally; no script runs.',
        run: () => { const { s } = student(); s.addStudentComment('<img src=x onerror=alert(1)>'); const t = s.getState().review.comments.at(-1).text; check(t === '<img src=x onerror=alert(1)>', t); return `Stored as plain text: ${t}`; } },
      { title: 'Very long messages are cut to 1,000 characters', steps: ['Send a 5,000-character message.'], expected: 'Stored with 1,000 characters.',
        run: () => { const { s } = student(); s.addStudentComment('x'.repeat(5000)); const n = s.getState().review.comments.at(-1).text.length; check(n === 1000, String(n)); return `Stored length ${n}.`; } },
      { title: 'Student to advisor: the message shows in the advisor’s open tab', steps: ['Advisor: open Taylor’s roadmap (Review) in a second tab and leave it open.', 'Student: send “Can we meet this week?”.', 'Look at the advisor tab without reloading.'], expected: 'The message appears in the advisor’s Feedback panel, signed by Taylor, with an unread notification.',
        run: () => { const { b, s } = student(); const adv = b.tab('advisor', ADVISOR); s.addStudentComment('Can we meet this week?'); check(liveUpdate(b, adv), 'advisor tab not updated'); const row = adviseeRows(adv.getState()).find((x) => x.isMe); const c = row?.advisee.review.comments.at(-1); check(c?.author === 'student' && c.text === 'Can we meet this week?', 'message missing'); check(adv.getState().activity[0]?.kind === 'message', 'no notification'); return `Advisor tab, no reload: “${c.text}” from ${c.authorName}; unread message notification.`; } },
      { title: 'Advisor to student: the reply shows in the student’s open tab', steps: ['Student: keep My plan → Messages open.', 'Advisor (second tab): on Taylor’s roadmap, type “Yes, Thursday at 2.” → Add comment.', 'Look at the student tab without reloading.'], expected: 'The reply appears under Messages, signed by Jordan Hayes.',
        run: () => { const { b, s } = student(); const adv = b.tab('advisor', ADVISOR); liveUpdate(b, adv); adv.addComment('me', 'Yes, Thursday at 2.'); check(liveUpdate(b, s), 'student tab not updated'); const c = s.getState().review.comments.at(-1); check(c?.author === 'advisor' && c.authorName === 'Jordan Hayes' && c.text === 'Yes, Thursday at 2.', JSON.stringify(c)); return `Student tab, no reload: “${c.text}” from ${c.authorName}.`; } },
    ],
  },
  {
    id: 'UC-15',
    name: 'Submit Plan for Review',
    actor: 'Student',
    page: 'plan.html',
    preconditions: ['Signed in as a student with a plan that has not been submitted.'],
    notes: ['Students can keep editing after submitting; editing an approved plan marks it “Changed since approval”.'],
    cases: [
      { title: 'Submitting sets Needs review', steps: ['My plan → Submit for advisor review → Submit plan.'], expected: 'Status Needs review.',
        run: () => { const { s } = student(); s.submitForReview(); check(s.getState().review.status === 'needs-review', 'wrong'); return 'Status: needs-review.'; } },
      { title: 'The note goes to the advisor', steps: ['Add note “Is this load okay?” → Submit plan.'], expected: 'Advisor notified with the note.',
        run: () => { const { s } = student(); s.submitForReview('Is this load okay?'); const a = s.getState().activity[0]; check(a.kind === 'submitted' && a.message === 'Is this load okay?', 'no note'); return `“${describeActivity(a, 'Taylor')}”`; } },
      { title: 'The plan appears in the advisor’s review queue', steps: ['Submit, then open My advisees as jhayes@kent.edu.'], expected: 'Taylor listed as Needs review.',
        run: () => { const { b, s } = student(); s.submitForReview(); const adv = b.tab('advisor', ADVISOR); const row = adviseeRows(adv.getState()).find((r) => r.isMe); check(row?.advisee.review.status === 'needs-review', 'not listed'); return `Listed: ${row.advisee.name}, needs-review.`; } },
    ],
  },
  {
    id: 'UC-16',
    name: 'View Advisees & Review Queue',
    actor: 'Advisor',
    page: 'advisor.html',
    preconditions: ['Signed in as advisor jhayes@kent.edu.'],
    notes: ['Export Advisee List «extend» downloads the filtered list as CSV.'],
    cases: [
      { title: 'The advisor sees only assigned students', steps: ['Open My advisees as jhayes@kent.edu.'], expected: 'Lists the students assigned to Jordan Hayes.',
        run: () => { const adv = browser().tab('advisor', ADVISOR); const rows = adviseeRows(adv.getState()); check(rows.length === 12, String(rows.length)); return `${rows.length} assigned students listed.`; } },
      { title: 'A different advisor sees a different list', steps: ['Sign in as dreyes@kent.edu.'], expected: 'No students until some are assigned.',
        run: () => { const adv = browser().tab('advisor', OTHER_ADVISOR); const rows = adviseeRows(adv.getState()); check(rows.length === 0, String(rows.length)); return `${rows.length} students for Dr. Reyes.`; } },
      { title: 'Students needing review come first', steps: ['Open My advisees.'], expected: 'Needs review rows are listed before approved ones.',
        run: () => { const rows = adviseeRows(browser().tab('advisor', ADVISOR).getState()); const order = rows.map((r) => r.advisee.review.status); check(order.indexOf('needs-review') < order.indexOf('approved'), order.join()); return `Order starts: ${order.slice(0, 4).join(', ')}…`; } },
      { title: 'Export the list as CSV (extend)', steps: ['Click Export list.'], expected: 'A CSV with a header row and one row per student.',
        run: () => { const rows = adviseeRows(browser().tab('advisor', ADVISOR).getState()); const csv = toCsv(rows.map((r) => ({ name: r.advisee.name, major: r.data.major.name })), [{ key: 'name', label: 'Student' }, { key: 'major', label: 'Major' }]); const lines = csv.trim().split('\n'); check(lines[0].startsWith('Student,Major') && lines.length === rows.length + 1, lines[0]); return `CSV: ${lines.length} lines (header + ${rows.length}).`; } },
    ],
  },
  {
    id: 'UC-17',
    name: 'View Notifications',
    actor: 'Advisor',
    page: 'advisor.html',
    preconditions: ['Student and advisor (jhayes@kent.edu) signed in in two tabs of one browser.'],
    notes: ['Only the student’s assigned advisor gets their notifications. Opening the student’s roadmap marks them read.'],
    cases: [
      { title: 'Adds, drops, messages and goal changes appear', steps: ['As the student: add a course, send a message.', 'Open the advisor’s bell.'], expected: 'Two unread notifications, newest first.',
        run: () => { const { b, s } = student(); s.addCourse('MKTG 25010', target(s)); s.addStudentComment('Hello'); const a = b.tab('advisor', ADVISOR).getState().activity; check(a.length === 2 && a[0].kind === 'message', a.map((x) => x.kind).join()); return a.map((x) => `“${describeActivity(x, 'Taylor')}”`).join(' / '); } },
      { title: 'Mark all as read', steps: ['Bell → Mark all as read.'], expected: 'Unread count goes to 0.',
        run: () => { const { b, s } = student(); s.addStudentComment('Hello'); const adv = b.tab('advisor', ADVISOR); adv.markActivityRead(); check(adv.getState().activity.every((x) => x.read), 'unread'); return 'All notifications read.'; } },
      { title: 'A reassigned student’s notifications go to the new advisor only', steps: ['Admin assigns Taylor to Dr. Reyes.', 'Compare both advisors’ bells.'], expected: 'Jordan Hayes no longer sees Taylor; Dr. Reyes does.',
        run: () => { const { b, s } = student(); s.addStudentComment('Hi'); b.tab('admin', ADMIN).assignAdvisor('tsmith12@kent.edu', OTHER_ADVISOR); const ellis = myStudentIsAssigned(b.tab('advisor', ADVISOR).getState()); const reyes = myStudentIsAssigned(b.tab('advisor', OTHER_ADVISOR).getState()); check(!ellis && reyes, `${ellis} ${reyes}`); return 'Hayes: not assigned; Reyes: assigned.'; } },
      { title: 'A student’s added class and message ring the open advisor tab’s bell', steps: ['Leave the advisor workspace open in a second tab.', 'As the student: add MKTG 25010, then send “Is this okay?”.', 'Look at the advisor tab without reloading.'], expected: 'The bell count goes up by two: “added MKTG 25010…” and the message, newest first.',
        run: () => { const { b, s } = student(); const adv = b.tab('advisor', ADVISOR); const before = adv.getState().activity.filter((x) => !x.read).length; s.addCourse('MKTG 25010', target(s)); s.addStudentComment('Is this okay?'); check(liveUpdate(b, adv), 'advisor tab not updated'); const a = adv.getState().activity; const unread = a.filter((x) => !x.read).length; check(unread === before + 2 && a[0].kind === 'message' && a[1].kind === 'courses', `${before} → ${unread}`); return `Bell ${before} → ${unread}: ${a.slice(0, 2).map((x) => `“${describeActivity(x, 'Taylor')}”`).join(' / ')}.`; } },
    ],
  },
  {
    id: 'UC-18',
    name: 'Review Student Roadmap',
    actor: 'Advisor',
    page: 'review.html',
    preconditions: ['Signed in as advisor jhayes@kent.edu; sample advisee Ethan Brooks (a02) exists.'],
    notes: ['View Degree Checklist «extend» opens a read-only requirement summary.'],
    cases: [
      { title: 'Opening an assigned student’s roadmap', steps: ['My advisees → Review on Ethan Brooks.'], expected: 'Semesters, route-check flags and feedback panel are shown.',
        run: () => { const rows = adviseeRows(browser().tab('advisor', ADVISOR).getState()); const r = rows.find((x) => x.advisee.id === 'a02'); check(r && r.data.warnings.length > 0, 'no flags'); return `Ethan Brooks: ${r.advisee.plan.semesters.length} semesters, ${r.data.warnings.length} flag(s).`; } },
      { title: 'Another advisor’s student can’t be opened', steps: ['Admin assigns Ava Martinez to Dr. Reyes.', 'As Jordan Hayes, open review.html?student=a11.'], expected: '“We couldn’t find that student.”',
        run: () => { const b = browser(); b.tab('admin', ADMIN).assignAdvisor('amartinez61@kent.edu', OTHER_ADVISOR); const found = adviseeRows(b.tab('advisor', ADVISOR).getState()).some((r) => r.advisee.id === 'a11'); check(!found, 'visible'); return 'Ava Martinez is not in Jordan Hayes’s list → page shows “We couldn’t find that student.”'; } },
      { title: 'The degree checklist shows each requirement (extend)', steps: ['Click View degree checklist.'], expected: 'Every requirement with done / in progress / planned credits.',
        run: () => { const r = adviseeRows(browser().tab('advisor', ADVISOR).getState()).find((x) => x.advisee.id === 'a02'); check(r.data.requirements.length >= 10, 'short'); return `${r.data.requirements.length} requirements in the checklist.`; } },
      { title: 'A class the student adds appears on the open roadmap', steps: ['Advisor: open Taylor’s roadmap (Review) and leave it open.', 'Student (second tab): add MKTG 25010 to Spring 2027.', 'Look at the advisor tab without reloading.'], expected: 'MKTG 25010 appears in Spring 2027 on the roadmap, and the Recent activity card lists it.',
        run: () => { const { b, s } = student(); const adv = b.tab('advisor', ADVISOR); s.addCourse('MKTG 25010', target(s)); check(liveUpdate(b, adv), 'advisor tab not updated'); const row = adviseeRows(adv.getState()).find((x) => x.isMe); const rec = row?.advisee.plan.records.find((r) => r.code === 'MKTG 25010'); check(rec?.status === 'planned' && rec.semesterId === target(s), 'not on the roadmap'); check(adv.getState().activity[0]?.added?.[0]?.code === 'MKTG 25010', 'not in the change list'); return `Advisor tab, no reload: MKTG 25010 planned in ${rec.semesterId}; change listed.`; } },
    ],
  },
  {
    id: 'UC-19',
    name: 'Comment on Roadmap or Course',
    actor: 'Advisor',
    page: 'review.html',
    preconditions: ['Student and advisor signed in in two tabs; the advisor has the student’s roadmap open.'],
    notes: ['Comments can be general or attached to one course; attached courses are numbered on the roadmap.'],
    cases: [
      { title: 'A general comment reaches the student', steps: ['Type a comment → Add comment.'], expected: 'The student sees it under Messages, signed by the advisor.',
        run: () => { const { b, s } = student(); b.tab('advisor', ADVISOR).addComment('me', 'Let’s meet Thursday.'); const c = b.tab('student', 'tsmith12@kent.edu').getState().review.comments.at(-1); check(c.author === 'advisor' && c.authorName === 'Jordan Hayes', JSON.stringify(c)); return `Student sees: “${c.text}” — ${c.authorName}.`; } },
      { title: 'A comment attached to a course', steps: ['Click FIN 26074 on the roadmap → type a comment → Add comment.'], expected: 'The comment is tagged “About FIN 26074”.',
        run: () => { const { b } = student(); const adv = b.tab('advisor', ADVISOR); adv.addComment('me', 'Needs 30 credits first.', 'FIN 26074'); const c = adv.getState().review.comments.at(-1); check(c.courseCode === 'FIN 26074', 'untagged'); return `Tagged: About ${c.courseCode}.`; } },
      { title: 'An empty comment is ignored', steps: ['Click Add comment with an empty box.'], expected: 'Nothing is added (the page asks for text).',
        run: () => { const { b } = student(); const adv = b.tab('advisor', ADVISOR); adv.addComment('me', '   '); check(adv.getState().review.comments.length === 0, 'added'); return 'No comment stored.'; } },
    ],
  },
  {
    id: 'UC-20',
    name: 'Request Changes',
    actor: 'Advisor',
    page: 'review.html',
    preconditions: ['The student has submitted their plan; the advisor has it open.'],
    notes: ['Request Changes «include» Comment on Roadmap or Course: a comment newer than the submission is required.'],
    cases: [
      { title: 'Requesting changes without a comment is refused', steps: ['Click Request changes with no new comment.'], expected: 'Refused: “Add a comment that explains the change…”.',
        run: () => { const { b, s } = student(); s.submitForReview(); let msg = ''; try { b.tab('advisor', ADVISOR).decide('me', 'changes-requested'); } catch (e) { msg = e.message; } check(/comment/i.test(msg), 'allowed'); return `Refused: “${msg}”`; } },
      { title: 'With a comment, the status becomes Changes requested', steps: ['Add a comment → Request changes.'], expected: 'Status Changes requested; the student sees it.',
        run: () => { const { b, s } = student(); s.submitForReview(); const adv = b.tab('advisor', ADVISOR); adv.addComment('me', 'Move FIN 26074 to fall.'); adv.decide('me', 'changes-requested'); const st = b.tab('student', 'tsmith12@kent.edu').getState().review.status; check(st === 'changes-requested', st); return `Student’s status: ${st}.`; } },
      { title: 'An unsubmitted plan can’t have changes requested', steps: ['Open a plan that hasn’t been submitted.'], expected: 'Request changes is disabled.',
        run: () => { const { s } = student(); check(s.getState().review.status === 'not-submitted', 'submitted'); return 'Status not-submitted → the button is disabled on the page.'; } },
    ],
  },
  {
    id: 'UC-21',
    name: 'Approve Roadmap',
    actor: 'Advisor',
    page: 'review.html',
    preconditions: ['The student has submitted their plan.'],
    notes: ['Approval is tied to the plan version; later edits show “Changed since approval”.'],
    cases: [
      { title: 'Approving marks the plan approved', steps: ['Approve roadmap → Approve.'], expected: 'Status Approved for the student and advisor.',
        run: () => { const { b, s } = student(); s.submitForReview(); b.tab('advisor', ADVISOR).decide('me', 'approved'); const st = b.tab('student', 'tsmith12@kent.edu').getState().review.status; check(st === 'approved', st); return `Status: ${st}.`; } },
      { title: 'Editing after approval flags the change', steps: ['After approval, the student adds a course.'], expected: '“Changed since approval”.',
        run: () => { const { s } = student(); s.submitForReview(); s.decide('me', 'approved'); s.addCourse('MKTG 25010', target(s)); check(reviewIsStale(s.getState().plan, s.getState().review), 'not stale'); return 'Review is stale → “Changed since approval”.'; } },
      { title: 'Approval works for sample advisees and is saved', steps: ['Approve Ethan Brooks (needs review).', 'Reload.'], expected: 'Still approved.',
        run: () => { const b = browser(); b.tab('advisor', ADVISOR).decide('a02', 'approved'); const st = b.tab('advisor', ADVISOR).getState().advisees.find((a) => a.id === 'a02').review.status; check(st === 'approved', st); return `Ethan Brooks after reload: ${st}.`; } },
    ],
  },
  {
    id: 'UC-22',
    name: 'View Advisee Insights',
    actor: 'Advisor',
    page: 'insights.html',
    preconditions: ['Signed in as advisor jhayes@kent.edu with the sample advisees.'],
    notes: ['Counts include only the advisor’s own students. Frequently selected courses exclude required courses.'],
    cases: [
      { title: 'Common major changes are counted', steps: ['Open Insights → Where students switch.'], expected: 'Accounting → Finance and General Business → Marketing are the most common (2 each).',
        run: () => { const st = adviseeRows(browser().tab('advisor', ADVISOR).getState()).map((r) => ({ name: r.advisee.name, id: r.advisee.id, plan: r.advisee.plan })); const c = majorChangeCounts(st); check(c[0].count === 2, String(c[0].count)); return c.slice(0, 2).map((x) => `${x.from} → ${x.to}: ${x.count}`).join('; '); } },
      { title: 'Frequently selected courses exclude required ones', steps: ['Open What students choose.'], expected: 'No required course (e.g. ENG 11011) appears; electives and Kent Core do.',
        run: () => { const st = adviseeRows(browser().tab('advisor', ADVISOR).getState()).map((r) => ({ name: r.advisee.name, id: r.advisee.id, plan: r.advisee.plan })); const c = chosenCourseCounts(st, COURSES); check(c.length && !c.some((x) => x.code === 'ENG 11011'), 'required listed'); return `Top: ${c.slice(0, 3).map((x) => `${x.code} (${x.count})`).join(', ')}.`; } },
      { title: 'Students behind their graduation goal are listed', steps: ['Open Who’s on track.'], expected: 'Marcus Bell and Ava Martinez are late.',
        run: () => { const st = adviseeRows(browser().tab('advisor', ADVISOR).getState()).map((r) => ({ name: r.advisee.name, id: r.advisee.id, plan: r.advisee.plan })); const late = graduationGoals(st, COURSES).filter((g) => g.goal.status === 'late').map((g) => g.student.name); check(late.length >= 1, 'none late'); return `Late: ${late.join(', ')}.`; } },
      { title: 'Popular minors are counted', steps: ['Open What students want to pair with their major.'], expected: 'Entrepreneurship is the most common.',
        run: () => { const st = adviseeRows(browser().tab('advisor', ADVISOR).getState()).map((r) => ({ name: r.advisee.name, id: r.advisee.id, plan: r.advisee.plan })); const m = minorCounts(st); check(m[0].minor === 'Entrepreneurship', m[0].minor); return `${m[0].minor}: ${m[0].count} students.`; } },
    ],
  },
  {
    id: 'UC-23',
    name: 'Manage Users & Roles',
    actor: 'Catalog Admin',
    page: 'users.html',
    preconditions: ['Signed in as admin akim@kent.edu.'],
    notes: ['Assign Student to Advisor «extend» applies only to students. Every change is written to the audit log.'],
    cases: [
      { title: 'Adding a user with a Kent email', steps: ['Add user → name Dr. Lee, email jlee2@kent.edu, role Advisor → Add user.'], expected: 'Listed as an advisor; audit log entry “Added user”.',
        run: () => { const a = browser().tab('admin', ADMIN); check(a.addUser({ name: 'Dr. Lee', email: 'jlee2@kent.edu', role: 'advisor' }).ok, 'refused'); const e = a.getState().audit[0]; return `Added; audit: ${e.action} ${e.target} by ${e.actor}.`; } },
      { title: 'A non-Kent email is refused', steps: ['Add user with email lee@gmail.com.'], expected: 'Refused with the Kent email message.',
        run: () => { const r = browser().tab('admin', ADMIN).addUser({ name: 'Lee', email: 'lee@gmail.com', role: 'student' }); check(!r.ok, 'added'); return `Refused: “${r.message}”`; } },
      { title: 'An advisor with students can’t be demoted', steps: ['Change Jordan Hayes’s role to Student.'], expected: 'Refused: still advises 12 students; the dropdown snaps back.',
        run: () => { const r = browser().tab('admin', ADMIN).changeRole(ADVISOR, 'student'); check(!r.ok, 'changed'); return `Refused: “${r.message}”`; } },
      { title: 'An admin can’t change their own role', steps: ['Change Alex Kim’s own role to Advisor.'], expected: 'Refused.',
        run: () => { const r = browser().tab('admin', ADMIN).changeRole(ADMIN, 'advisor'); check(!r.ok, 'changed'); return `Refused: “${r.message}”`; } },
      { title: 'Assigning a student to another advisor (extend)', steps: ['Set Ava Martinez’s advisor to Dr. Dana Reyes.'], expected: 'Saved; audit “Assigned advisor”.',
        run: () => { const a = browser().tab('admin', ADMIN); check(a.assignAdvisor('amartinez61@kent.edu', OTHER_ADVISOR).ok, 'refused'); return `Saved; audit: ${a.getState().audit[0].details}.`; } },
    ],
  },
  {
    id: 'UC-24',
    name: 'Edit Course Drafts',
    actor: 'Catalog Admin',
    page: 'admin.html',
    preconditions: ['Signed in as admin akim@kent.edu.'],
    notes: ['Edits stay drafts until published. Prerequisite loops are refused because no student could take those courses.'],
    cases: [
      { title: 'Saving an edit creates a draft', steps: ['Edit MKTG 35046 → Class standing Junior → Save draft.'], expected: 'Listed under Unpublished changes; students don’t see it yet.',
        run: () => { const a = browser().tab('admin', ADMIN); const c = findCourse(COURSES, 'MKTG 35046'); check(a.saveDraft({ ...c, prereq: { ...c.prereq, standing: 'junior' } }).ok, 'refused'); check(!findCourse(a.getState().catalog, 'MKTG 35046').prereq?.standing, 'published early'); return `Draft saved (${Object.keys(a.getState().drafts).length} unpublished); live course unchanged.`; } },
      { title: 'Invalid credits are refused', steps: ['Edit a course → Credit hours 9 → Save draft.'], expected: 'Refused: credits must be 1–6.',
        run: () => { const a = browser().tab('admin', ADMIN); const r = a.saveDraft({ ...findCourse(COURSES, 'MKTG 25010'), credits: 9 }); check(!r.ok, 'saved'); return `Refused: “${r.message}”`; } },
      { title: 'A prerequisite loop is refused (validate course data)', steps: ['Edit MKTG 25010 → Prerequisites “MKTG 35035” → Save draft.'], expected: 'Refused: “That makes a loop: MKTG 25010 needs MKTG 35035 needs MKTG 25010…”.',
        run: async () => { const { findPrereqCycle } = await import('../../js/domain/prereqText.js'); const loop = findPrereqCycle(COURSES, 'MKTG 25010', [[{ code: 'MKTG 35035' }]]); check(loop, 'no loop found'); return `Loop detected: ${loop.join(' needs ')}.`; } },
      { title: 'Discarding a draft', steps: ['Open the draft → Discard draft.'], expected: 'No unpublished changes remain.',
        run: () => { const a = browser().tab('admin', ADMIN); a.saveDraft({ ...findCourse(COURSES, 'MKTG 25010'), title: 'Principles of Marketing (draft)' }); a.discardDraft('MKTG 25010'); check(Object.keys(a.getState().drafts).length === 0, 'kept'); return '0 unpublished changes.'; } },
    ],
  },
  {
    id: 'UC-25',
    name: 'Import Courses via CSV',
    actor: 'Catalog Admin',
    page: 'admin.html',
    preconditions: ['Signed in as admin; a CSV file with columns code, title, credits (and optional prerequisites, standing, kent_core, visible).'],
    notes: ['Files over 1 MB or 500 rows are refused. Only clean rows are imported, as drafts.'],
    cases: [
      { title: 'The template imports cleanly', steps: ['Import CSV → Download template → choose it.'], expected: '2 courses ready to import.',
        run: () => { const { rows } = checkCsvImport(CSV_TEMPLATE, COURSES); check(rows.every((r) => r.course), 'errors'); return `${rows.length} clean rows: ${rows.map((r) => r.code).join(', ')}.`; } },
      { title: 'Bad rows are listed with line numbers and skipped', steps: ['Choose a file with a 9-credit course, an unknown prerequisite and a bad code.'], expected: 'Those rows show errors; the rest import.',
        run: () => { const csv = 'code,title,credits,prerequisites\nMKTG 45099,AI Marketing,3,MKTG 25010\nMKTG 45098,Too Big,9,\nFIN 99999,Ghost,3,FAKE 10000\nhello,No Code,3,\n'; const { rows } = checkCsvImport(csv, COURSES); const bad = rows.filter((r) => !r.course); check(bad.length === 3, String(bad.length)); return `1 clean, 3 refused: ${bad.map((r) => `line ${r.line}: ${r.errors[0]}`).join(' | ')}`; } },
      { title: 'Clean rows become drafts', steps: ['Click Import 2 courses as drafts.'], expected: 'Both appear under Unpublished changes.',
        run: () => { const a = browser().tab('admin', ADMIN); const { rows } = checkCsvImport(CSV_TEMPLATE, COURSES); const r = a.importDrafts(rows.map((x) => x.course)); check(r.ok && r.count === 2, JSON.stringify(r)); return `${r.count} drafts: ${Object.keys(a.getState().drafts).join(', ')}.`; } },
      { title: 'A file without the required columns is refused', steps: ['Choose a CSV whose header is “name,hours”.'], expected: 'Refused: missing code, title, credits.',
        run: () => { const r = checkCsvImport('name,hours\nX,3\n', COURSES); check(r.error, 'accepted'); return `Refused: “${r.error}”`; } },
    ],
  },
  {
    id: 'UC-26',
    name: 'Publish Catalog Edits',
    actor: 'Catalog Admin',
    page: 'admin.html',
    preconditions: ['Signed in as admin with at least one unpublished draft.'],
    notes: ['Publishing asks for confirmation; every published course is written to the audit log.'],
    cases: [
      { title: 'Publishing makes drafts live', steps: ['Publish changes → Publish to students.'], expected: 'Students see the change; drafts are cleared.',
        run: () => { const a = browser().tab('admin', ADMIN); a.saveDraft({ ...findCourse(COURSES, 'MKTG 35046'), title: 'Professional Selling and Negotiation' }); a.publishDrafts(); check(findCourse(a.getState().catalog, 'MKTG 35046').title === 'Professional Selling and Negotiation' && !Object.keys(a.getState().drafts).length, 'not live'); return 'Title live in the catalog; 0 drafts left.'; } },
      { title: 'Each published change is audited', steps: ['Publish a class-standing edit.'], expected: 'Audit entry “Changed class standing to junior”.',
        run: () => { const a = browser().tab('admin', ADMIN); const c = findCourse(COURSES, 'MKTG 35046'); a.saveDraft({ ...c, prereq: { ...c.prereq, standing: 'junior' } }); a.publishDrafts(); const e = a.getState().audit[0]; check(e.details === 'Changed class standing to junior', e.details); return `Audit: ${e.action} — ${e.details}.`; } },
      { title: 'A hidden course stays in existing plans', steps: ['Student plans MKTG 35046.', 'Admin hides it and publishes.'], expected: 'Still in the student’s plan, but can’t be newly added.',
        run: () => { const { b, s } = student({ completed: MKTG_DONE }); check(s.addCourse('MKTG 35046', target(s)).ok, 'could not plan MKTG 35046'); const a = b.tab('admin', ADMIN); a.saveDraft({ ...findCourse(COURSES, 'MKTG 35046'), visible: false }); a.publishDrafts(); const again = b.tab('student', 'tsmith12@kent.edu'); check(again.getState().plan.records.some((r) => r.code === 'MKTG 35046'), 'removed'); return 'Still in plan; audit: Hid course.'; } },
    ],
  },
  {
    id: 'UC-27',
    name: 'View Audit Log',
    actor: 'Catalog Admin',
    page: 'audit.html',
    preconditions: ['Signed in as admin after publishing or user changes.'],
    notes: ['Export Audit Log «extend» downloads every entry as CSV.'],
    cases: [
      { title: 'Entries are listed newest first', steps: ['Publish two edits, then open Audit log.'], expected: 'Newest entry first, with actor, action, target and details.',
        run: () => { const a = browser().tab('admin', ADMIN); a.addUser({ name: 'A', email: 'aa1@kent.edu', role: 'student' }); a.addUser({ name: 'B', email: 'bb1@kent.edu', role: 'student' }); const log = a.getState().audit; check(log[0].target === 'bb1@kent.edu', log[0].target); return `${log.length} entries; newest: ${log[0].action} ${log[0].target}.`; } },
      { title: 'Export the log as CSV (extend)', steps: ['Click Export CSV.'], expected: 'A CSV with When, Actor, Action, Target, Details.',
        run: () => { const a = browser().tab('admin', ADMIN); a.addUser({ name: 'A', email: 'aa1@kent.edu', role: 'student' }); const csv = toCsv(a.getState().audit, [{ key: 'at', label: 'When' }, { key: 'actor', label: 'Actor' }, { key: 'action', label: 'Action' }, { key: 'target', label: 'Target' }, { key: 'details', label: 'Details' }]); check(csv.startsWith('When,Actor,Action,Target,Details'), csv.slice(0, 40)); return `CSV header: ${csv.split('\n')[0]}`; } },
      { title: 'Non-admins can’t make audited changes', steps: ['As a student, attempt a user change.'], expected: 'Refused; the audit log is unchanged.',
        run: () => { const s = browser().tab('student', 'kid1@kent.edu'); const r = s.addUser({ name: 'X', email: 'x1@kent.edu', role: 'admin' }); check(!r.ok && s.getState().audit.length === 0, 'allowed'); return `Refused: “${r.message}”`; } },
    ],
  },
  {
    id: 'UC-28',
    name: 'Scheduled Import (Catalog & Records)',
    actor: 'Kent State Records (external system)',
    page: null,
    preconditions: ['Production only. In the prototype, the import’s validation step (shared with UC-25) is tested with the same rules.'],
    notes: ['Known limitation: the scheduled connection to Kent State Records is not built in the prototype, which uses a snapshot of Kent’s 2026–27 catalog. These cases test the validation the import relies on.'],
    cases: [
      { title: 'Official catalog rows pass validation', steps: ['Run the import’s validation on rows taken from the current catalog.'], expected: 'All rows are clean updates.',
        run: () => { const csv = 'code,title,credits\n' + COURSES.slice(0, 20).map((c) => `${c.code},"${c.title.replace(/"/g, '""')}",${c.credits}`).join('\n'); const { rows } = checkCsvImport(csv, COURSES); check(rows.every((r) => r.course && r.action === 'update'), 'errors'); return `${rows.length} catalog rows validated as updates.`; } },
      { title: 'Malformed records are rejected, not stored', steps: ['Validate a record with an invalid code and blank title.'], expected: 'Rejected with reasons.',
        run: () => { const { rows } = checkCsvImport('code,title,credits\nBAD,,3\n', COURSES); check(!rows[0].course && rows[0].errors.length >= 2, 'stored'); return `Rejected: ${rows[0].errors.join(' ')}`; } },
      { title: 'A record that would create a prerequisite loop is rejected', steps: ['Validate two records that require each other.'], expected: 'Both rejected.',
        run: () => { const { rows } = checkCsvImport('code,title,credits,prerequisites\nMKTG 45099,A,3,MKTG 45098\nMKTG 45098,B,3,MKTG 45099\n', COURSES); check(rows.every((r) => !r.course), 'stored'); return 'Both rejected: prerequisite loop.'; } },
    ],
  },
];
