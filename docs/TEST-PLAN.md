# PATHWAY test plan

104 test cases covering the 28 use cases on PATHWAY's use case diagram. In the last saved run (2026-12-23), 104 passed and 0 failed.

The steps are written the way a person would do them on the site. The script performs them by calling PATHWAY's own code, not by clicking in a browser. The [browser tests](../e2e/tests) click through the main flows in a real browser.

To run every case again, use `node tools/testplan/run.mjs`. This page is generated from [`tools/testplan/cases.mjs`](../tools/testplan/cases.mjs), so change the cases there.

## UC-01: Sign In with Kent Email

**Who:** All users (Student, Advisor, Catalog Admin)

**Before you start:**

- PATHWAY is running (npm start) and opened at http://localhost:8000/sign-in.html.
- Registered demo accounts exist: advisor jhayes@kent.edu, admin akim@kent.edu.
- No one is signed in in this browser tab.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC01-001 | A valid Kent email signs a new student in | 1. Enter Taylor.Smith@Kent.edu in Kent State email.<br>2. Click Start a new plan. | Signed in as a student with the email saved as taylor.smith@kent.edu; setup opens. | Signed in; session email taylor.smith@kent.edu. | Pass |
| TC-UC01-002 | A non-Kent email is refused | 1. Enter taylor@gmail.com.<br>2. Click Start a new plan. | Refused with “Use your Kent State email, ending in @kent.edu.”; not signed in. | Refused: “Use your Kent State email, ending in @kent.edu.” | Pass |
| TC-UC01-003 | Look-alike and malformed addresses are refused | 1. Try jdoe@kent.edu.co, jdoe@mail.kent.edu, “j doe@kent.edu” and jdoe@@kent.edu in turn. | Each is refused with a specific reason. | All 4 refused (e.g. “An email address can’t contain spaces.”). | Pass |
| TC-UC01-004 | A student email cannot open the admin workspace | 1. Sign in once as a student with taylor.smith@kent.edu.<br>2. Return to sign-in, enter the same email and click Open admin workspace. | Refused: the email is registered as a student. | Refused: “taylor.smith@kent.edu is registered as a student. Open the student workspace, or ask a catalog admin to change your role.” | Pass |
| TC-UC01-005 | An unregistered email cannot open the advisor workspace | 1. Enter newperson1@kent.edu.<br>2. Click Open advisor workspace. | Refused with a pointer to the demo advisor account. | Refused: “newperson1@kent.edu isn’t registered as an advisor. A catalog admin has to add you first. For the demo, use jhayes@kent.edu.” | Pass |

**Notes:**

- Edge cases: uppercase and surrounding spaces are accepted and stored in lowercase; look-alike domains (kent.edu.co, mail.kent.edu, kent.com) are refused.
- Known limitation: the prototype has no password; production uses Kent State FlashLine SSO for authentication.

## UC-02: Sign Out / Switch Workspace

**Who:** All users

**Before you start:**

- Signed in as a student with a plan.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC02-001 | Signing out ends the session | 1. Open the account menu (top right).<br>2. Choose Sign out. | The tab is signed out and returns to the landing page. | Session cleared (signed out). | Pass |
| TC-UC02-002 | Signing out keeps the saved plan | 1. Sign out.<br>2. Sign back in with the same email. | The plan is still there. | Plan for Taylor still present after signing back in. | Pass |
| TC-UC02-003 | Signing out in one tab leaves another tab signed in | 1. Open PATHWAY in two tabs, both signed in.<br>2. Sign out in the first tab.<br>3. Reload the second tab. | The second tab is still signed in. | Tab 2 still signed in as student. | Pass |

**Notes:**

- Each browser tab keeps its own sign-in, so signing out in one tab does not sign out another.

## UC-03: Set Up Plan

**Who:** Student

**Before you start:**

- Signed in as a student who has no plan yet.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC03-001 | A new student sets up a plan | 1. Choose Kent State University → Continue.<br>2. Enter first name Taylor, choose Just starting out → Next.<br>3. Choose Marketing B.B.A. → Finish setup. | A Marketing plan for Taylor exists with an upcoming semester. | Plan created: Taylor, Marketing, 2 semester(s). | Pass |
| TC-UC03-002 | A returning student records completed courses (extend) | 1. Choose I’ve already completed semesters.<br>2. Pick ECON 22060, term Spring 2026, grade B.<br>3. Finish setup. | ECON 22060 appears as completed with grade B. | ECON 22060 completed, grade B. | Pass |
| TC-UC03-003 | A blank name is refused | 1. Leave First name empty (or spaces only).<br>2. Click Next. | Error “Enter your first name.”; no plan is created. | Refused: “Enter your first name.” | Pass |
| TC-UC03-004 | An unknown major is refused | 1. Submit setup with a major that is not one of the six. | Refused; no plan is created. | Refused: “Choose one of the six majors.” | Pass |

**Notes:**

- Record Completed Courses & Grades «extend» runs only for returning or transfer students.
- Names over 40 characters are refused.

## UC-04: View Degree Progress (Earned vs. Mapped)

**Who:** Student

**Before you start:**

- Signed in as the sample student (Christopher Vullo, Marketing) with completed, in-progress and planned courses.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC04-001 | Earned progress counts completed credits only | 1. Open Overview.<br>2. Read Earned degree progress. | Earned % equals completed credits ÷ 120. | 16 of 120 credits completed → 13%. | Pass |
| TC-UC04-002 | Mapped progress includes in-progress and planned courses | 1. Add MKTG 25010 to the next semester.<br>2. Compare Earned and Mapped. | Mapped % rises, Earned % does not. | Mapped 23% → 26%; earned stays 13%. | Pass |
| TC-UC04-003 | Upper-division credits are tracked toward 39 | 1. Open Overview → Upper-division tile. | Shows completed upper-division credits out of 39. | Upper-division 0 / 39. | Pass |

**Notes:**

- Earned progress counts completed courses only; mapped progress also counts in-progress and planned courses.

## UC-05: View Degree Requirements

**Who:** Student

**Before you start:**

- Signed in as a student with a plan.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC05-001 | Every requirement of the major is listed | 1. Open Degree requirements. | Cards for university, Kent Core, business foundation, major and general requirements. | 12 requirements listed (University requirements, Kent Core Composition, Kent Core Mathematics and Critical Reasoning, …). | Pass |
| TC-UC05-002 | A completed course ticks two requirements | 1. Complete ECON 22060.<br>2. Open Degree requirements. | ECON 22060 shows as completed under both Business foundation and Kent Core Social Sciences. | Counted under: Kent Core Social Sciences; Kent Core total; Business foundation. | Pass |
| TC-UC05-003 | A grade below the minimum is marked as a retake | 1. Record ACCT 23020 with a C- (Accounting needs B-).<br>2. Open Degree requirements as an Accounting student. | ACCT 23020 shows “retake”. | ACCT 23020 status: retake. | Pass |

**Notes:**

- A course counts once toward 120 credits but can satisfy more than one requirement (for example ECON 22060 counts for the business foundation and Kent Core Social Sciences).

## UC-06: Browse & Search Course Library

**Who:** Student

**Before you start:**

- Signed in as a student with a plan.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC06-001 | Search by code with or without the space | 1. Type “acct23020” in the search box. | ACCT 23020 is listed. | Found: ACCT 23020. | Pass |
| TC-UC06-002 | Search by part of a title | 1. Type “marketing”. | Every course with “marketing” in its title is listed. | 11 courses matched. | Pass |
| TC-UC06-003 | A search with no matches shows none | 1. Type “zzzz”. | No courses; “No courses match” message. | 0 courses matched. | Pass |
| TC-UC06-004 | Course details show Kent prerequisites (extend) | 1. Open MKTG 35030 from the library. | Prerequisites list MKTG 25010 (C or better), Marketing majors only, and a 2.000 GPA. | Prerequisites: MKTG 25010 (C or better); Marketing majors only; A 2.000 overall GPA. | Pass |

**Notes:**

- View Course Details «extend» opens course.html?code=… for one course.

## UC-07: Add Course to Semester

**Who:** Student

**Before you start:**

- Signed in as a student with a plan and an upcoming semester; ECON 22060 (the prerequisite of MKTG 25010) is completed.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC07-001 | Adding a course places it in the semester | 1. In Course library, choose Adding to: Spring 2027.<br>2. Click Add on MKTG 25010. | MKTG 25010 is planned for Spring 2027. | MKTG 25010 planned in 2027-spring. | Pass |
| TC-UC07-002 | A semester stops at 21 credits | 1. Add 3-credit courses to one semester until it holds 21 credits.<br>2. Try to add one more. | Refused: “That would put … at 24 credits. Kent needs a dean’s approval above 21…”. | Refused at 21 credits: “That would put Spring 2027 at 24 credits. Kent needs a dean’s approval above 21, so PATHWAY stops there. Move a course to another semester first.” | Pass |
| TC-UC07-003 | A class is refused until its prerequisite is taken (validate rules) | 1. Without MKTG 25010 in the plan, click Add on MKTG 35030.<br>2. Plan MKTG 25010 in Spring 2027, add a Fall 2027 semester, and add MKTG 35030 to Fall 2027. | Step 1 is refused: “MKTG 35030 needs MKTG 25010 (C or better) first…”, and nothing is added. Step 2 is accepted. | Refused: “MKTG 35030 needs MKTG 25010 (C or better) first. Plan it in a semester before Spring 2027, or record it as completed, then add MKTG 35030.” Accepted once MKTG 25010 was planned a semester earlier. | Pass |
| TC-UC07-004 | The advisor is notified of the add (include) | 1. Add MKTG 25010.<br>2. Open the advisor workspace in another tab. | An unread notification “… added MKTG 25010 to Spring 2027”. | Unread: “Taylor added MKTG 25010 to Spring 2027”. | Pass |
| TC-UC07-005 | A course not in the catalog is refused | 1. Attempt to add FAKE 99999. | Refused: “FAKE 99999 isn’t in the catalog.” | Refused: “FAKE 99999 isn’t in the catalog.” | Pass |
| TC-UC07-006 | An added class shows on the advisor’s side, with a notification, while both are open | 1. Open the advisor workspace in a second tab and leave it open.<br>2. In the student tab, add MKTG 25010 to Spring 2027.<br>3. Look at the advisor tab without reloading. | The bell shows an unread “added MKTG 25010 to Spring 2027”, and MKTG 25010 is on the student’s roadmap in the advisor’s view. | Advisor tab, no reload: unread “Taylor added MKTG 25010 to Spring 2027”; MKTG 25010 on Taylor’s roadmap. | Pass |

**Notes:**

- A semester may not exceed 21 credits (Kent requires a dean’s approval above that).
- A course is refused until each course it requires is completed with the right grade or planned in an earlier semester; the message names the missing course. Class standing, major and GPA rules are flagged as warnings.

## UC-08: Move or Drop Course

**Who:** Student

**Before you start:**

- Signed in as a student with MKTG 25010 planned and at least two upcoming semesters.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC08-001 | Moving a course to another semester | 1. On My plan, open MKTG 25010’s ⋯ menu → Move to another semester.<br>2. Choose Fall 2027 → Move course. | MKTG 25010 is in Fall 2027. | Moved to 2027-fall. | Pass |
| TC-UC08-002 | Moving into a full semester is refused | 1. Fill Spring 2027 to 21 credits.<br>2. Try to move a 3-credit course into it. | Refused with the 21-credit explanation. | Refused: “That would put Spring 2027 at 24 credits. Kent needs a dean’s approval above 21, so PATHWAY stops there. Move a course to another semester first.” | Pass |
| TC-UC08-003 | Dropping a course removes it and notifies the advisor | 1. Open MKTG 25010’s ⋯ menu → Remove from plan. | MKTG 25010 is gone; the advisor gets a “dropped” notification. | Dropped; notification: “Taylor dropped MKTG 25010 from Spring 2027”. | Pass |
| TC-UC08-004 | A move is not reported as an add or drop | 1. Move a planned course to another semester. | No new notification. | Notifications unchanged (1). | Pass |

**Notes:**

- Moves are not reported to the advisor (the course stays in the plan); drops are.

## UC-09: Update Course Status & Grade

**Who:** Student

**Before you start:**

- Signed in as a student with a plan.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC09-001 | Marking a course completed with a grade | 1. Open Update course status for ECON 22060.<br>2. Status Completed, term Spring 2026, grade B → Save. | ECON 22060 is completed with grade B. | ECON 22060: completed, grade B. | Pass |
| TC-UC09-002 | An F earns no credit | 1. Mark MKTG 25010 completed with grade F. | Earned credits do not increase. | Completed credits stay 3. | Pass |
| TC-UC09-003 | Planning a retake after an F (extend) | 1. After the F, add MKTG 25010 again to an upcoming semester. | MKTG 25010 is planned again as a retake (one record, status planned). | One record, now planned (retake). | Pass |
| TC-UC09-004 | Choosing Not planned removes the course | 1. Set MKTG 25010 to Not planned → Save. | MKTG 25010 is removed from the plan. | Removed from the plan. | Pass |

**Notes:**

- Plan a Retake «extend» applies when a recorded grade earns no credit or is below the major’s minimum.

## UC-10: Generate Suggested Route

**Who:** Student

**Before you start:**

- Signed in as a student with a plan.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC10-001 | A full route covers the degree in eight terms | 1. Click Generate route.<br>2. Load Moderate, How far: Through graduation, start Spring 2027. | Preview covers every requirement in at most 8 terms. | 8 terms, 117 credits, nothing left to plan. | Pass |
| TC-UC10-002 | No proposed term breaks the load or the 21-credit limit | 1. Generate with Heavy load. | Every term ≤ 18 + 2 credits and ≤ 21. | Largest term: 18 credits. | Pass |
| TC-UC10-003 | Saving the route adds the courses and notifies the advisor | 1. Generate Next semester only → Save route. | Courses are added; the advisor gets one “generated a route” notification. | 6 courses saved; “Taylor generated a route: added 6 courses”. | Pass |

**Notes:**

- The route follows Kent’s official roadmap for the major and never breaks prerequisites; nothing changes until the student saves.

## UC-11: Compare Majors (What carries over?)

**Who:** Student

**Before you start:**

- Signed in as the sample Marketing student.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC11-001 | Comparison shows what carries over | 1. On Overview, open What carries over? → Finance tab. | Lists courses that carry over and new required courses. | 10 carry over, 7 new requirements, 19% met. | Pass |
| TC-UC11-002 | Switching majors updates the plan (extend) | 1. Click Switch to Finance → confirm. | Major is Finance; courses stay in the plan. | Major finance; MKTG 25010 kept (2 courses in the plan). | Pass |
| TC-UC11-003 | The switch is recorded for advisor insights | 1. Switch Marketing → Finance. | A Marketing → Finance major change is stored. | Recorded: marketing → finance. | Pass |

**Notes:**

- Switch Major «extend» happens only after the student confirms; it is recorded for advisor insights.

## UC-12: Set Academic Goals

**Who:** Student

**Before you start:**

- Signed in as a student with a plan.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC12-001 | Saving goals stores them and notifies the advisor | 1. Overview → Set your goals.<br>2. Target Spring 2030, minor Entrepreneurship → Save goals. | Goals saved; advisor notified “updated their goals”. | Saved; “Taylor updated their goals: graduate in Spring 2030; minor or second interest: Entrepreneurship”. | Pass |
| TC-UC12-002 | A target the plan can’t reach shows “Behind” | 1. As the sample student (Christopher Vullo), set target Spring 2027. | Status late, with how many terms behind. | Late by 6 terms: “The plan reaches graduation in Spring 2030, 6 terms after the Spring 2027 goal.” | Pass |
| TC-UC12-003 | Saving the same goals again does nothing | 1. Open Your goals and save without changes. | No new notification. | 1 notification total. | Pass |

**Notes:**

- Goals are a target graduation term and a minor or second interest (free text, up to 60 characters).

## UC-13: Start Over Plan

**Who:** Student

**Before you start:**

- Signed in as a student with a plan, messages and activity.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC13-001 | Start over clears the plan | 1. Account menu → Start over… → Clear plan and course history. | Plan, review and activity are cleared; setup opens. | Plan, messages and activity cleared. | Pass |
| TC-UC13-002 | Start over keeps the sign-in and catalog | 1. Start over. | Still signed in; catalog intact. | Signed in as tsmith12@kent.edu; 148 courses. | Pass |
| TC-UC13-003 | Student pages need a plan after starting over | 1. Start over, then open My plan directly. | Redirected to setup (no plan). | No plan → student pages send the user to setup. | Pass |

**Notes:**

- Start over asks for confirmation and cannot be undone.

## UC-14: Message Advisor

**Who:** Student

**Before you start:**

- Signed in as a student with a plan; advisor jhayes@kent.edu open in a second tab.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC14-001 | A message reaches the advisor live | 1. My plan → Messages → type “Can we meet this week?” → Send message.<br>2. Look at the advisor tab. | Advisor sees a pop-up and an unread bell count. | Unread: “Taylor sent you a message: “Can we meet this week?””. | Pass |
| TC-UC14-002 | A blank message is ignored | 1. Type only spaces → Send. | Nothing is sent. | No message stored. | Pass |
| TC-UC14-003 | HTML in a message is shown as text | 1. Send “&lt;img src=x onerror=alert(1)>”. | Stored and shown literally; no script runs. | Stored as plain text: &lt;img src=x onerror=alert(1)> | Pass |
| TC-UC14-004 | Very long messages are cut to 1,000 characters | 1. Send a 5,000-character message. | Stored with 1,000 characters. | Stored length 1000. | Pass |
| TC-UC14-005 | Student to advisor: the message shows in the advisor’s open tab | 1. Advisor: open Taylor’s roadmap (Review) in a second tab and leave it open.<br>2. Student: send “Can we meet this week?”.<br>3. Look at the advisor tab without reloading. | The message appears in the advisor’s Feedback panel, signed by Taylor, with an unread notification. | Advisor tab, no reload: “Can we meet this week?” from Taylor; unread message notification. | Pass |
| TC-UC14-006 | Advisor to student: the reply shows in the student’s open tab | 1. Student: keep My plan → Messages open.<br>2. Advisor (second tab): on Taylor’s roadmap, type “Yes, Thursday at 2.” → Add comment.<br>3. Look at the student tab without reloading. | The reply appears under Messages, signed by Jordan Hayes. | Student tab, no reload: “Yes, Thursday at 2.” from Jordan Hayes. | Pass |

**Notes:**

- Messages up to 1,000 characters; longer ones are cut. Text is shown as plain text (no HTML).

## UC-15: Submit Plan for Review

**Who:** Student

**Before you start:**

- Signed in as a student with a plan that has not been submitted.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC15-001 | Submitting sets Needs review | 1. My plan → Submit for advisor review → Submit plan. | Status Needs review. | Status: needs-review. | Pass |
| TC-UC15-002 | The note goes to the advisor | 1. Add note “Is this load okay?” → Submit plan. | Advisor notified with the note. | “Taylor submitted their plan for review with a note: “Is this load okay?”” | Pass |
| TC-UC15-003 | The plan appears in the advisor’s review queue | 1. Submit, then open My advisees as jhayes@kent.edu. | Taylor listed as Needs review. | Listed: Taylor, needs-review. | Pass |

**Notes:**

- Students can keep editing after submitting; editing an approved plan marks it “Changed since approval”.

## UC-16: View Advisees & Review Queue

**Who:** Advisor

**Before you start:**

- Signed in as advisor jhayes@kent.edu.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC16-001 | The advisor sees only assigned students | 1. Open My advisees as jhayes@kent.edu. | Lists the students assigned to Jordan Hayes. | 12 assigned students listed. | Pass |
| TC-UC16-002 | A different advisor sees a different list | 1. Sign in as dreyes@kent.edu. | No students until some are assigned. | 0 students for Dr. Reyes. | Pass |
| TC-UC16-003 | Students needing review come first | 1. Open My advisees. | Needs review rows are listed before approved ones. | Order starts: needs-review, needs-review, needs-review, needs-review… | Pass |
| TC-UC16-004 | Export the list as CSV (extend) | 1. Click Export list. | A CSV with a header row and one row per student. | CSV: 13 lines (header + 12). | Pass |

**Notes:**

- Export Advisee List «extend» downloads the filtered list as CSV.

## UC-17: View Notifications

**Who:** Advisor

**Before you start:**

- Student and advisor (jhayes@kent.edu) signed in in two tabs of one browser.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC17-001 | Adds, drops, messages and goal changes appear | 1. As the student: add a course, send a message.<br>2. Open the advisor’s bell. | Two unread notifications, newest first. | “Taylor sent you a message: “Hello”” / “Taylor added MKTG 25010 to Spring 2027” | Pass |
| TC-UC17-002 | Mark all as read | 1. Bell → Mark all as read. | Unread count goes to 0. | All notifications read. | Pass |
| TC-UC17-003 | A reassigned student’s notifications go to the new advisor only | 1. Admin assigns Taylor to Dr. Reyes.<br>2. Compare both advisors’ bells. | Jordan Hayes no longer sees Taylor; Dr. Reyes does. | Hayes: not assigned; Reyes: assigned. | Pass |
| TC-UC17-004 | A student’s added class and message ring the open advisor tab’s bell | 1. Leave the advisor workspace open in a second tab.<br>2. As the student: add MKTG 25010, then send “Is this okay?”.<br>3. Look at the advisor tab without reloading. | The bell count goes up by two: “added MKTG 25010…” and the message, newest first. | Bell 0 → 2: “Taylor sent you a message: “Is this okay?”” / “Taylor added MKTG 25010 to Spring 2027”. | Pass |

**Notes:**

- Only the student’s assigned advisor gets their notifications. Opening the student’s roadmap marks them read.

## UC-18: Review Student Roadmap

**Who:** Advisor

**Before you start:**

- Signed in as advisor jhayes@kent.edu; sample advisee Ethan Brooks (a02) exists.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC18-001 | Opening an assigned student’s roadmap | 1. My advisees → Review on Ethan Brooks. | Semesters, route-check flags and feedback panel are shown. | Ethan Brooks: 8 semesters, 1 flag(s). | Pass |
| TC-UC18-002 | Another advisor’s student can’t be opened | 1. Admin assigns Ava Martinez to Dr. Reyes.<br>2. As Jordan Hayes, open review.html?student=a11. | “We couldn’t find that student.” | Ava Martinez is not in Jordan Hayes’s list → page shows “We couldn’t find that student.” | Pass |
| TC-UC18-003 | The degree checklist shows each requirement (extend) | 1. Click View degree checklist. | Every requirement with done / in progress / planned credits. | 12 requirements in the checklist. | Pass |
| TC-UC18-004 | A class the student adds appears on the open roadmap | 1. Advisor: open Taylor’s roadmap (Review) and leave it open.<br>2. Student (second tab): add MKTG 25010 to Spring 2027.<br>3. Look at the advisor tab without reloading. | MKTG 25010 appears in Spring 2027 on the roadmap, and the Recent activity card lists it. | Advisor tab, no reload: MKTG 25010 planned in 2027-spring; change listed. | Pass |

**Notes:**

- View Degree Checklist «extend» opens a read-only requirement summary.

## UC-19: Comment on Roadmap or Course

**Who:** Advisor

**Before you start:**

- Student and advisor signed in in two tabs; the advisor has the student’s roadmap open.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC19-001 | A general comment reaches the student | 1. Type a comment → Add comment. | The student sees it under Messages, signed by the advisor. | Student sees: “Let’s meet Thursday.” — Jordan Hayes. | Pass |
| TC-UC19-002 | A comment attached to a course | 1. Click FIN 26074 on the roadmap → type a comment → Add comment. | The comment is tagged “About FIN 26074”. | Tagged: About FIN 26074. | Pass |
| TC-UC19-003 | An empty comment is ignored | 1. Click Add comment with an empty box. | Nothing is added (the page asks for text). | No comment stored. | Pass |

**Notes:**

- Comments can be general or attached to one course; attached courses are numbered on the roadmap.

## UC-20: Request Changes

**Who:** Advisor

**Before you start:**

- The student has submitted their plan; the advisor has it open.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC20-001 | Requesting changes without a comment is refused | 1. Click Request changes with no new comment. | Refused: “Add a comment that explains the change…”. | Refused: “Add a comment that explains the change before requesting changes.” | Pass |
| TC-UC20-002 | With a comment, the status becomes Changes requested | 1. Add a comment → Request changes. | Status Changes requested; the student sees it. | Student’s status: changes-requested. | Pass |
| TC-UC20-003 | An unsubmitted plan can’t have changes requested | 1. Open a plan that hasn’t been submitted. | Request changes is disabled. | Status not-submitted → the button is disabled on the page. | Pass |

**Notes:**

- Request Changes «include» Comment on Roadmap or Course: a comment newer than the submission is required.

## UC-21: Approve Roadmap

**Who:** Advisor

**Before you start:**

- The student has submitted their plan.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC21-001 | Approving marks the plan approved | 1. Approve roadmap → Approve. | Status Approved for the student and advisor. | Status: approved. | Pass |
| TC-UC21-002 | Editing after approval flags the change | 1. After approval, the student adds a course. | “Changed since approval”. | Review is stale → “Changed since approval”. | Pass |
| TC-UC21-003 | Approval works for sample advisees and is saved | 1. Approve Ethan Brooks (needs review).<br>2. Reload. | Still approved. | Ethan Brooks after reload: approved. | Pass |

**Notes:**

- Approval is tied to the plan version; later edits show “Changed since approval”.

## UC-22: View Advisee Insights

**Who:** Advisor

**Before you start:**

- Signed in as advisor jhayes@kent.edu with the sample advisees.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC22-001 | Common major changes are counted | 1. Open Insights → Where students switch. | Accounting → Finance and General Business → Marketing are the most common (2 each). | accounting → finance: 2; general-business → marketing: 2 | Pass |
| TC-UC22-002 | Frequently selected courses exclude required ones | 1. Open What students choose. | No required course (e.g. ENG 11011) appears; electives and Kent Core do. | Top: ESCI 11040 (12), MGMT 34165 (10), MGMT 34185 (10). | Pass |
| TC-UC22-003 | Students behind their graduation goal are listed | 1. Open Who’s on track. | Marcus Bell and Ava Martinez are late. | Late: Marcus Bell, Ava Martinez. | Pass |
| TC-UC22-004 | Popular minors are counted | 1. Open What students want to pair with their major. | Entrepreneurship is the most common. | Entrepreneurship: 3 students. | Pass |

**Notes:**

- Counts include only the advisor’s own students. Frequently selected courses exclude required courses.

## UC-23: Manage Users & Roles

**Who:** Catalog Admin

**Before you start:**

- Signed in as admin akim@kent.edu.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC23-001 | Adding a user with a Kent email | 1. Add user → name Dr. Lee, email jlee2@kent.edu, role Advisor → Add user. | Listed as an advisor; audit log entry “Added user”. | Added; audit: Added user jlee2@kent.edu by Alex Kim. | Pass |
| TC-UC23-002 | A non-Kent email is refused | 1. Add user with email lee@gmail.com. | Refused with the Kent email message. | Refused: “Use your Kent State email, ending in @kent.edu.” | Pass |
| TC-UC23-003 | An advisor with students can’t be demoted | 1. Change Jordan Hayes’s role to Student. | Refused: still advises 12 students; the dropdown snaps back. | Refused: “Jordan Hayes still advises 12 students. Assign them to another advisor first.” | Pass |
| TC-UC23-004 | An admin can’t change their own role | 1. Change Alex Kim’s own role to Advisor. | Refused. | Refused: “You can’t change your own role. Ask another catalog admin.” | Pass |
| TC-UC23-005 | Assigning a student to another advisor (extend) | 1. Set Ava Martinez’s advisor to Dr. Dana Reyes. | Saved; audit “Assigned advisor”. | Saved; audit: Ava Martinez → Dr. Dana Reyes. | Pass |

**Notes:**

- Assign Student to Advisor «extend» applies only to students. Every change is written to the audit log.

## UC-24: Edit Course Drafts

**Who:** Catalog Admin

**Before you start:**

- Signed in as admin akim@kent.edu.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC24-001 | Saving an edit creates a draft | 1. Edit MKTG 35046 → Class standing Junior → Save draft. | Listed under Unpublished changes; students don’t see it yet. | Draft saved (1 unpublished); live course unchanged. | Pass |
| TC-UC24-002 | Invalid credits are refused | 1. Edit a course → Credit hours 9 → Save draft. | Refused: credits must be 1–6. | Refused: “That course has missing or invalid details.” | Pass |
| TC-UC24-003 | A prerequisite loop is refused (validate course data) | 1. Edit MKTG 25010 → Prerequisites “MKTG 35035” → Save draft. | Refused: “That makes a loop: MKTG 25010 needs MKTG 35035 needs MKTG 25010…”. | Loop detected: MKTG 25010 needs MKTG 35035 needs MKTG 25010. | Pass |
| TC-UC24-004 | Discarding a draft | 1. Open the draft → Discard draft. | No unpublished changes remain. | 0 unpublished changes. | Pass |

**Notes:**

- Edits stay drafts until published. Prerequisite loops are refused because no student could take those courses.

## UC-25: Import Courses via CSV

**Who:** Catalog Admin

**Before you start:**

- Signed in as admin; a CSV file with columns code, title, credits (and optional prerequisites, standing, kent_core, visible).

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC25-001 | The template imports cleanly | 1. Import CSV → Download template → choose it. | 2 courses ready to import. | 2 clean rows: MKTG 45099, BUS 20001. | Pass |
| TC-UC25-002 | Bad rows are listed with line numbers and skipped | 1. Choose a file with a 9-credit course, an unknown prerequisite and a bad code. | Those rows show errors; the rest import. | 1 clean, 3 refused: line 3: Credits must be a whole number from 1 to 6 (got “9”). \| line 4: FAKE 10000 isn’t in the catalog. \| line 5: “hello” isn’t a course code like MKTG 45099. | Pass |
| TC-UC25-003 | Clean rows become drafts | 1. Click Import 2 courses as drafts. | Both appear under Unpublished changes. | 2 drafts: MKTG 45099, BUS 20001. | Pass |
| TC-UC25-004 | A file without the required columns is refused | 1. Choose a CSV whose header is “name,hours”. | Refused: missing code, title, credits. | Refused: “The header row is missing code, title, credits. Download the template to see the expected columns.” | Pass |

**Notes:**

- Files over 1 MB or 500 rows are refused. Only clean rows are imported, as drafts.

## UC-26: Publish Catalog Edits

**Who:** Catalog Admin

**Before you start:**

- Signed in as admin with at least one unpublished draft.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC26-001 | Publishing makes drafts live | 1. Publish changes → Publish to students. | Students see the change; drafts are cleared. | Title live in the catalog; 0 drafts left. | Pass |
| TC-UC26-002 | Each published change is audited | 1. Publish a class-standing edit. | Audit entry “Changed class standing to junior”. | Audit: Updated course — Changed class standing to junior. | Pass |
| TC-UC26-003 | A hidden course stays in existing plans | 1. Student plans MKTG 35046.<br>2. Admin hides it and publishes. | Still in the student’s plan, but can’t be newly added. | Still in plan; audit: Hid course. | Pass |

**Notes:**

- Publishing asks for confirmation; every published course is written to the audit log.

## UC-27: View Audit Log

**Who:** Catalog Admin

**Before you start:**

- Signed in as admin after publishing or user changes.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC27-001 | Entries are listed newest first | 1. Publish two edits, then open Audit log. | Newest entry first, with actor, action, target and details. | 2 entries; newest: Added user bb1@kent.edu. | Pass |
| TC-UC27-002 | Export the log as CSV (extend) | 1. Click Export CSV. | A CSV with When, Actor, Action, Target, Details. | CSV header: When,Actor,Action,Target,Details | Pass |
| TC-UC27-003 | Non-admins can’t make audited changes | 1. As a student, attempt a user change. | Refused; the audit log is unchanged. | Refused: “Only catalog admins can manage users.” | Pass |

**Notes:**

- Export Audit Log «extend» downloads every entry as CSV.

## UC-28: Scheduled Import (Catalog & Records)

**Who:** Kent State Records (external system)

**Before you start:**

- Production only. In the prototype, the import’s validation step (shared with UC-25) is tested with the same rules.

| ID | What is tested | Steps | Expected result | Actual result | Result |
|---|---|---|---|---|---|
| TC-UC28-001 | Official catalog rows pass validation | 1. Run the import’s validation on rows taken from the current catalog. | All rows are clean updates. | 20 catalog rows validated as updates. | Pass |
| TC-UC28-002 | Malformed records are rejected, not stored | 1. Validate a record with an invalid code and blank title. | Rejected with reasons. | Rejected: “BAD” isn’t a course code like MKTG 45099. The title is blank. | Pass |
| TC-UC28-003 | A record that would create a prerequisite loop is rejected | 1. Validate two records that require each other. | Both rejected. | Both rejected: prerequisite loop. | Pass |

**Notes:**

- Known limitation: the scheduled connection to Kent State Records is not built in the prototype, which uses a snapshot of Kent’s 2026–27 catalog. These cases test the validation the import relies on.
