/*
  Labeled interface screenshots for the Part 6 test plan, one per use case.
  setup: code run in the page (with `store` in scope) before the page opens.
  actions: clicks/typing done on the page before the screenshot.
  labels: [what to point at, caption]. A target is visible text, or { sel } for a CSS selector.
*/
const STUDENT = `store.signIn('student','cvullo@kent.edu'); store.loadSampleStudent();`;
const ACTIVE = `${STUDENT} store.addCourse('MKTG 25010', store.getState().targetSemesterId); store.addStudentComment('Can we meet this week to go over my spring schedule?'); store.submitForReview('Is this load okay?');`;
const ADVISOR = `${ACTIVE} store.signIn('advisor','jhayes@kent.edu');`;
const ADMIN = `store.signIn('admin','akim@kent.edu');`;
const FULL_TERM = `${STUDENT} const { COURSES } = await import('/js/data/catalog.js'); const t = store.getState().targetSemesterId; for (const c of COURSES.filter((c) => !c.prereq && c.visible && c.credits === 3)) { if (!store.addCourse(c.code, t).ok) break; }`;

export const SHOTS = {
  'UC-01': { url: 'sign-in.html', setup: '', actions: [{ type: ['input[type=email]', 'taylor@gmail.com'] }, { click: 'Start a new plan' }],
    labels: [[{ sel: 'input[type=email]' }, 'Kent State email field (every role signs in with a Kent email)'], ['ending in @kent.edu', 'Error shown for a non-Kent address'], ['Start a new plan', 'Student sign-up'], ['Demo advisor: jhayes@kent.edu', 'Fills in the registered demo advisor'], ['Open admin workspace', 'Admin sign-in (registered admins only)']] },
  'UC-02': { url: 'overview.html', setup: STUDENT, actions: [{ click: { sel: '[aria-label^="Account menu"]' } }],
    labels: [[{ sel: '[aria-label^="Account menu"]' }, 'Account menu (name and Kent email)'], ['Sign out', 'Sign out of this tab'], ['Switch', 'Switch to another workspace']] },
  'UC-03': { url: 'setup.html', setup: `store.signIn('student','tsmith12@kent.edu');`, actions: [{ click: 'Continue' }],
    labels: [['First name', 'First name (required, up to 40 characters)'], ['Just starting out', 'New student'], ['already completed', 'Returning student: record completed courses and grades (extend)'], ['Next', 'Next step: choose a major']] },
  'UC-04': { url: 'overview.html', setup: STUDENT, actions: [],
    labels: [['Earned degree progress', 'Earned progress: completed credits out of 120'], ['Mapped', 'Mapped progress: completed + in progress + planned'], ['Upper-division', 'Upper-division credits toward 39'], ['Your goals', 'Academic goals (UC-12)']] },
  'UC-05': { url: 'requirements.html', setup: STUDENT, actions: [],
    labels: [['Marketing B.B.A.', 'The student’s major'], ['Kent Core Social Sciences', 'Kent Core requirement card'], ['Business foundation', 'Business foundation card'], ['Marketing requirements', 'Major requirements (C or better)']] },
  'UC-06': { url: 'courses.html', setup: STUDENT, actions: [{ type: ['input[type=search]', 'mktg 35'] }],
    labels: [[{ sel: 'input[type=search]' }, 'Search by code (with or without the space) or title'], ['All courses', 'Filter by requirement group'], ['Hide courses already in my plan', 'Hide planned courses'], ['Marketing Applications', 'Course card; opens the course details (extend)']] },
  'UC-07': { url: 'courses.html', setup: FULL_TERM, actions: [{ click: 'Add' }, { wait: 300 }],
    labels: [['Adding to', 'Semester the course is added to'], ['dean', 'Refusal: the semester would go over 21 credits'], ['Add', 'Add to the selected semester']] },
  'UC-08': { url: 'plan.html', setup: ACTIVE, actions: [{ scroll: 'Semester 4' }, { click: { sel: '[aria-label="Actions for MKTG 25010"]' } }],
    labels: [[{ sel: '[aria-label="Actions for MKTG 25010"]' }, 'Course actions menu'], ['Move to another semester', 'Move the course'], ['Remove from plan', 'Drop the course (the advisor is notified)']] },
  'UC-09': { url: 'courses.html', setup: STUDENT, actions: [{ click: 'Record progress' }],
    labels: [['Status', 'Not planned, planned, in progress or completed'], ['Grade', 'Grade for a completed course (an F or a grade below the major’s minimum leads to a retake)'], ['Save', 'Save the status']] },
  'UC-10': { url: 'plan.html', setup: STUDENT, actions: [{ click: 'Generate route' }],
    labels: [['Load', 'Course load per semester'], ['How far', 'Next semester only, a number of terms, or through graduation'], ['Save route', 'Nothing changes until the route is saved']] },
  'UC-11': { url: 'overview.html', setup: STUDENT, actions: [{ click: { sel: '#tab-finance' } }, { scroll: 'Switch to Finance' }],
    labels: [[{ sel: '#tab-finance' }, 'Compare with another major (share of requirements already met)'], ['Carries over', 'Courses that carry over'], ['New required courses', 'Courses the new major would add'], ['Switch to Finance', 'Switch major (extend), after confirming']] },
  'UC-12': { url: 'overview.html', setup: STUDENT, actions: [{ click: 'Set your goals' }],
    labels: [['Target graduation', 'Target graduation term'], ['Minor', 'Minor or second interest'], ['Save goals', 'Save (the advisor is notified)']] },
  'UC-13': { url: 'overview.html', setup: STUDENT, actions: [{ click: { sel: '[aria-label^="Account menu"]' } }, { click: 'Start over' }],
    labels: [['Removed', 'What is cleared'], ['Kept', 'What is kept (catalog and sign-in)'], ['Keep my plan', 'Cancel'], ['Clear plan and course history', 'Confirm (cannot be undone)']] },
  'UC-14': { url: 'plan.html', setup: ACTIVE, actions: [{ scroll: 'Send message' }],
    labels: [['Can we meet', 'Messages with the advisor'], [{ sel: '#reply' }, 'Message box (up to 1,000 characters)'], ['Send message', 'Send; the advisor sees it live']] },
  'UC-15': { url: 'plan.html', setup: STUDENT, actions: [{ click: 'Submit for advisor review' }],
    labels: [[{ sel: 'dialog[open] textarea' }, 'Optional note to the advisor'], ['Submit plan', 'Submit; status becomes Needs review']] },
  'UC-16': { url: 'advisor.html', setup: ADVISOR, actions: [],
    labels: [['Needs review', 'Review queue filter'], [{ sel: 'select' }, 'Filter by major'], ['Review', 'Open a student’s roadmap'], ['Export list', 'Export the list as CSV (extend)']] },
  'UC-17': { url: 'advisor.html', setup: ADVISOR, actions: [{ click: { sel: '[aria-label*="otification"]' } }],
    labels: [[{ sel: '[aria-label*="otification"]' }, 'Bell with the unread count'], ['Is this load okay', 'Newest notification first'], ['Mark all as read', 'Mark all as read']] },
  'UC-18': { url: 'review.html?student=me', setup: ADVISOR, actions: [],
    labels: [['Christopher Vullo', 'Student being reviewed'], ['View degree checklist', 'Degree checklist (extend)'], ['Recent activity', 'What the student changed'], ['Semester 1', 'The student’s roadmap']] },
  'UC-19': { url: 'review.html?student=me', setup: ADVISOR, actions: [{ type: ['dialog textarea, #comment, textarea', 'Take MKTG 35030 next fall so it fits your schedule.'] }],
    labels: [['Feedback', 'Feedback panel'], [{ sel: 'textarea' }, 'Comment (general, or attached to a course by clicking it)'], ['Add comment', 'Post the comment; the student sees it']] },
  'UC-20': { url: 'review.html?student=me', setup: ADVISOR, actions: [],
    labels: [['Request changes', 'Needs a comment newer than the submission (include)'], ['Approve roadmap', 'Approve (UC-21)'], [{ sel: 'textarea' }, 'Comment that explains the change']] },
  'UC-21': { url: 'review.html?student=me', setup: ADVISOR, actions: [{ click: 'Approve roadmap' }],
    labels: [['Approve', 'Confirm the approval'], ['Cancel', 'Go back']] },
  'UC-22': { url: 'insights.html', setup: ADVISOR, actions: [],
    labels: [['Where students switch', 'Most common major changes'], ['Who’s on track', 'Students ahead of or behind their graduation goal'], [{ sel: 'select' }, 'Filter by major']] },
  'UC-23': { url: 'users.html', setup: ADMIN, actions: [],
    labels: [['Add user', 'Add a user with a Kent email'], [{ sel: 'td select' }, 'Change a role'], ['Remove', 'Remove a user (guarded)'], ['Jordan Hayes', 'Advisor with assigned students']] },
  'UC-24': { url: 'admin.html', setup: ADMIN, actions: [{ click: 'Edit' }],
    labels: [['Credit hours', 'Credits (1–6)'], ['Prerequisites', 'Prerequisites (loops are refused)'], ['Save draft', 'Saved as a draft until published']] },
  'UC-25': { url: 'admin.html', setup: ADMIN, actions: [{ click: 'Import CSV' }, { upload: ['dialog[open] input[type=file]', 'template.csv'] }, { wait: 400 }],
    labels: [['Download template', 'Template with the expected columns'], [{ sel: 'dialog[open] input[type=file]' }, 'Choose a CSV file (up to 1 MB, 500 rows)'], ['Import', 'Import clean rows as drafts']] },
  'UC-26': { url: 'admin.html', setup: `${ADMIN} const { COURSES } = await import('/js/data/catalog.js'); const c = COURSES.find((x) => x.code === 'MKTG 35046'); store.saveDraft({ ...c, prereq: { ...c.prereq, standing: 'junior' } });`, actions: [],
    labels: [['Unpublished changes', 'Drafts waiting to be published'], ['Publish changes', 'Publish to students (asks to confirm)'], ['MKTG 35046', 'The edited course']] },
  'UC-27': { url: 'audit.html', setup: `${ADMIN} const { COURSES } = await import('/js/data/catalog.js'); const c = COURSES.find((x) => x.code === 'MKTG 35046'); store.saveDraft({ ...c, prereq: { ...c.prereq, standing: 'junior' } }); store.publishDrafts(); store.addUser({ name: 'Dr. Lee', email: 'jlee2@kent.edu', role: 'advisor' }); store.assignAdvisor('amartinez61@kent.edu', 'dreyes@kent.edu');`, actions: [],
    labels: [['Export CSV', 'Export the audit log (extend)'], ['Actor', 'Who made the change'], ['Added user', 'What changed']] },
};
