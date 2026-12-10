# PATHWAY Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A standalone, browser-only rebuild of the PATHWAY degree planner that keeps its look, fixes its design problems, and works end to end with sample data.

**Architecture:** A single-page React app. All planner rules live in pure TypeScript functions under `src/domain/` with no React in them. One persisted store holds the student's plan, the advisor review and the admin catalog. Pages read through the store and call domain functions.

**Tech Stack:** Vite, React, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), React Router (`HashRouter`), Zustand (`persist`), `lucide-react`, `@fontsource-variable/space-grotesk`, `@fontsource-variable/dm-sans`, Vitest, Testing Library, jsdom.

**Spec:** `docs/pathway-rebuild-design.md`

## Global Constraints

- No server, no real accounts, no password fields anywhere.
- Every page footer and the sign-in page state: "PATHWAY is a student project. It is not affiliated with or endorsed by Kent State University."
- Sample catalog is labeled "Sample catalog" wherever catalog data is introduced.
- Colors: cream `#FBF7EE`, ink `#15122B`, muted ink `#625D83`, indigo `#200DAF`, yellow `#F6B741`, blue `#176EC4`, coral `#F9564F`, lavender `#EAE8F1`, border `#D7D6E6`. Coral is for problems only. Yellow is never text on a light background.
- Fonts: Space Grotesk (headings), DM Sans (everything else). Reading text 13px minimum; 12px only for uppercase labels.
- Cards: white, 16px radius, 1px border, shadow `0 12px 32px rgba(31,15,143,.08)`. Buttons: 10px radius.
- Degree total is 120 credits. Loads: part-time 3–11, moderate 12–15, heavy 16–18. Route check flags under 12 and over 18.
- WCAG AA contrast, visible focus, full keyboard use, `prefers-reduced-motion` respected.
- No horizontal page scroll from 360px wide upward.
- No dead ends: every visible control does something.
- This folder is not a git repository. Skip commit steps unless Christopher asks for git.

## Review Focus

1. **Saved data is corrupt or from an older version** → the app opens with a fresh state, never a blank page. (Task 5)
2. **Browser storage is unavailable** (private window) → the app works for the session, with no crash. (Task 5)
3. **A saved plan names a course the admin has since hidden or changed** → the course still shows in the plan, using its last known details. (Tasks 3, 5)
4. **Generate route when nothing is left or everything is blocked** → an empty proposal with a reason, and the function always returns. (Task 4)
5. **A link to an unknown course or advisee** → a "not found" message with a way back. (Tasks 11, 13)

---

## File Structure

```
index.html
vite.config.ts            Vite + Tailwind + Vitest config
.claude/launch.json       dev server entry for previewing
src/
  main.tsx                mounts <App/>, imports fonts and styles
  App.tsx                 routes and route guards
  styles/index.css        Tailwind import, @theme tokens, base styles
  domain/                 pure rules, no React
    types.ts  terms.ts  grades.ts  planOps.ts  progress.ts
    prerequisites.ts  routeCheck.ts  generateRoute.ts  carryOver.ts  csv.ts
  data/
    courses.ts  majors.ts  advisees.ts  sampleStudent.ts
  state/store.ts          persisted Zustand store and actions
  ui/                     Logo, Button, Card, Chip, ProgressBar, ProgressRing,
                          StatTile, Modal, Field, Toast, Collapsible, PageHeader
  layout/AppShell.tsx     sidebar, top bar, mobile drawer, footer note
  pages/public/           Landing.tsx  SignIn.tsx
  pages/student/          ChooseSchool.tsx  Setup.tsx  Overview.tsx  MyPlan.tsx
                          CourseLibrary.tsx  CourseDetail.tsx  Requirements.tsx
                          dialogs/UpdateStatusDialog.tsx  GenerateRouteDialog.tsx  StartOverDialog.tsx
  pages/advisor/          Advisees.tsx  RoadmapReview.tsx
  pages/admin/            Catalog.tsx  AuditLog.tsx
```

Tests sit beside the file they cover as `*.test.ts(x)`.

Routes: `/`, `/sign-in`, `/start/school`, `/start/setup`, `/app`, `/app/plan`, `/app/courses`, `/app/courses/:code`, `/app/requirements`, `/advisor`, `/advisor/review/:id`, `/admin`, `/admin/audit`.

---

### Task 1: Project, look and shared UI

**Files:** Create `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.claude/launch.json`, `src/main.tsx`, `src/App.tsx`, `src/styles/index.css`, `src/ui/*`, `src/ui/ui.test.tsx`.

**Produces:**
- Tailwind color utilities named `cream`, `ink`, `muted`, `indigo`, `indigo-soft`, `yellow`, `blue`, `coral`, `green`, `lavender`, `line` (e.g. `bg-indigo`, `text-muted`, `border-line`), and `font-display`.
- `Logo({ tone: 'indigo' | 'yellow', size?: number })`: the PATHWAY wordmark as inline SVG, the "A" drawn as a road.
- `Button({ variant: 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger', size?: 'sm' | 'md', as?: 'button' | 'link', to? })`.
- `Card`, `Eyebrow`, `PageHeader({ eyebrow, title, dot?: 'yellow' | 'blue' | 'coral', children })`.
- `StatusPill({ status: CourseStatus | 'not-planned' | ReviewStatus | 'edited' | 'published' })`, `CategoryChip({ kind: CategoryKind })`.
- `ProgressBar({ segments: { value: number; tone: 'indigo' | 'yellow' | 'blue' | 'green' }[]; max: number; label: string })`, `ProgressRing({ value: number; label: string; size?: number })`.
- `StatTile({ label, value, tone })`, `Collapsible({ title, eyebrow, defaultOpen, children })`.
- `Modal({ open, onClose, title, children, footer, size? })`: focus trap, Esc closes, returns focus.
- `Field`, `Input`, `Select` with label above and red error text below.
- `ToastProvider`, `useToast(): (message: string, tone?: 'neutral' | 'warn') => void`.

- [ ] **Step 1:** Scaffold with `npm create vite@latest . -- --template react-ts`, then install the stack listed above.
- [ ] **Step 2:** Write `src/styles/index.css` with `@import "tailwindcss"`, an `@theme` block holding the Global Constraints colors, fonts and radius, a base focus ring, and a reduced-motion rule.
- [ ] **Step 3:** Write the failing tests in `src/ui/ui.test.tsx`:

```tsx
test('Modal closes on Escape and returns focus', async () => { /* open from a button, press Escape, expect onClose called and the button focused */ });
test('ProgressBar exposes its label and value', () => { /* role="progressbar", aria-valuenow, aria-label */ });
test('StatusPill shows text, not color alone', () => { expect(screen.getByText('Completed')).toBeInTheDocument(); });
```

- [ ] **Step 4:** Run `npx vitest run src/ui` and see them fail.
- [ ] **Step 5:** Build the components until the tests pass.
- [ ] **Step 6:** Run `npm run build`. Expected: no errors.

### Task 2: Types, terms, grades and sample data

**Files:** Create `src/domain/types.ts`, `terms.ts`, `grades.ts`, `src/data/courses.ts`, `majors.ts`, plus `terms.test.ts`, `grades.test.ts`, `src/data/data.test.ts`.

**Produces (`types.ts`):**

```ts
export type Season = 'Spring' | 'Summer' | 'Fall';
export interface Term { season: Season; year: number }
export type Grade = 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+' | 'C' | 'C-' | 'D+' | 'D' | 'F' | 'P' | 'Unknown';
export type CourseStatus = 'completed' | 'in-progress' | 'planned';
export type CategoryKind = 'kent-core' | 'business-core' | 'major' | 'major-elective' | 'general-elective';
export interface PrereqItem { code: string; minGrade?: Grade }
export interface Course {
  code: string; title: string; credits: number; description: string; department: string;
  prerequisites: PrereqItem[][];   // every inner list needs one item satisfied
  minGrade?: Grade; offered: Season[]; visible: boolean;
}
export interface RequirementGroup {
  id: string; name: string; note?: string; kind: CategoryKind;
  credits: number; courses: string[]; openElective?: boolean;
}
export interface Major { id: string; name: string; degree: 'B.B.A.'; groups: RequirementGroup[] }
export interface Semester { id: string; term: Term }
export interface CourseRecord { code: string; status: CourseStatus; semesterId: string; grade?: Grade }
export interface StudentPlan {
  name: string; school: 'kent-state'; majorId: string;
  semesters: Semester[]; records: CourseRecord[]; revision: number;
}
export type ReviewStatus = 'not-submitted' | 'needs-review' | 'changes-requested' | 'approved';
export interface ReviewComment { id: string; author: 'student' | 'advisor'; authorName: string; text: string; courseCode?: string; at: string }
export interface Review { status: ReviewStatus; submittedAt?: string; reviewedRevision?: number; comments: ReviewComment[] }
export interface Advisee { id: string; name: string; studentId: string; catalogYear: string; plan: StudentPlan; review: Review }
export interface AuditEntry { id: string; at: string; actor: string; action: string; target: string; details: string }
```

- `terms.ts`: `termLabel(t)`, `termId(t)` (`"2027-spring"`), `compareTerms(a, b)`, `nextTerm(t, includeSummer = false)`, `currentTerm(today)`, `upcomingTerm(today)`.
- `grades.ts`: `GRADES`, `earnsCredit(grade?)`, `meetsMinimum(grade, min)`.
- `data/courses.ts`: `COURSES: Course[]` (about 85). `data/majors.ts`: `MAJORS: Major[]` (six), each with five groups in this order and size: Kent Core 36, Business Core 45, major requirements 18, major electives 9, general electives 12 (`openElective: true`).

- [ ] **Step 1:** Write the failing tests:

```ts
// terms.test.ts
expect(termLabel({ season: 'Spring', year: 2027 })).toBe('Spring 2027');
expect(nextTerm({ season: 'Fall', year: 2026 })).toEqual({ season: 'Spring', year: 2027 });
expect(nextTerm({ season: 'Spring', year: 2027 })).toEqual({ season: 'Fall', year: 2027 });
expect(nextTerm({ season: 'Spring', year: 2027 }, true)).toEqual({ season: 'Summer', year: 2027 });
expect(currentTerm(new Date('2026-11-16'))).toEqual({ season: 'Fall', year: 2026 });
expect(upcomingTerm(new Date('2026-11-16'))).toEqual({ season: 'Spring', year: 2027 });
// grades.test.ts
expect(earnsCredit('F')).toBe(false);
expect(earnsCredit('D')).toBe(true);
expect(earnsCredit(undefined)).toBe(true);
expect(meetsMinimum('C', 'C')).toBe(true);
expect(meetsMinimum('C-', 'C')).toBe(false);
expect(meetsMinimum('Unknown', 'C')).toBe(false);
expect(meetsMinimum('P', 'C')).toBe(true);
// data.test.ts
test('course codes are unique');
test('every prerequisite code exists in the catalog');
test('prerequisites contain no cycles');
test('there are six majors and each totals 120 credits');
test('within a major, no course is listed in two groups');
test('every group lists enough credits to be satisfiable');
test('every listed course code exists in the catalog');
```

- [ ] **Step 2:** Run `npx vitest run src/domain src/data` and see them fail.
- [ ] **Step 3:** Implement the functions and write the data until they pass.

### Task 3: Plan operations, progress, prerequisites, route check

**Files:** Create `src/domain/planOps.ts`, `progress.ts`, `prerequisites.ts`, `routeCheck.ts` and a test file for each.

**Consumes:** Task 2 types, `COURSES`, `MAJORS`.

**Produces:**

```ts
// planOps.ts — every function returns a new plan with revision + 1
export interface SetupInput { name: string; majorId: string; completed: { code: string; term: Term; grade: Grade }[] }
export function buildInitialPlan(input: SetupInput, today: Date): StudentPlan;
export function semesterFor(plan: StudentPlan, term: Term): { plan: StudentPlan; semesterId: string }; // finds or creates, keeps order
export function addCourse(plan: StudentPlan, code: string, semesterId: string): StudentPlan;       // status 'planned'; no-op if already recorded
export function moveCourse(plan: StudentPlan, code: string, semesterId: string): StudentPlan;
export function removeCourse(plan: StudentPlan, code: string): StudentPlan;
export type StatusUpdate =
  | { status: 'completed'; term: Term; grade: Grade }
  | { status: 'in-progress' }
  | { status: 'planned'; semesterId: string }
  | { status: 'not-planned' };
export function setStatus(plan: StudentPlan, code: string, update: StatusUpdate, today: Date): StudentPlan;
export function addSemester(plan: StudentPlan, includeSummer?: boolean): StudentPlan;
export function removeSemester(plan: StudentPlan, semesterId: string): StudentPlan;            // only when empty
export function changeMajor(plan: StudentPlan, majorId: string): StudentPlan;                  // keeps all records
export function semesterState(plan: StudentPlan, semesterId: string): 'completed' | 'in-progress' | 'planned' | 'empty';

// progress.ts
export interface CourseLine { course: Course; status: CourseStatus | 'not-planned'; grade?: Grade; counted: number }
export interface GroupProgress { group: RequirementGroup; completed: number; inProgress: number; planned: number; lines: CourseLine[] }
export function findCourse(catalog: Course[], code: string): Course;   // returns a placeholder course when missing, never throws
export function evaluate(plan: StudentPlan, major: Major, catalog: Course[]): GroupProgress[];
export interface Summary {
  total: 120; completed: number; inProgress: number; planned: number; remaining: number;
  earnedPct: number; mappedPct: number; coursesCompleted: number; coursesRemaining: number;
}
export function summarize(plan: StudentPlan, major: Major, catalog: Course[]): Summary;
export function estimateGraduation(plan: StudentPlan, major: Major, catalog: Course[]): { term: Term | null; projected: boolean };
export function categoryOf(code: string, major: Major): CategoryKind;  // 'general-elective' when unlisted

// prerequisites.ts
export interface PrereqResult { ok: boolean; missing: PrereqItem[][]; pending: PrereqItem[] }
export function checkPrereqs(course: Course, plan: StudentPlan, semesterId: string): PrereqResult;

// routeCheck.ts
export type WarningKind = 'prerequisite' | 'offering' | 'underload' | 'overload' | 'grade-pending';
export interface RouteWarning { kind: WarningKind; semesterId: string; courseCode?: string; message: string }
export function checkPlan(plan: StudentPlan, catalog: Course[]): RouteWarning[];
```

Rules the tests pin:
- Credits in a group count up to `group.credits`; a completed F counts 0.
- A course counts in the first group that lists it. A course listed nowhere counts in the open elective group until that group is full.
- A prerequisite is satisfied when completed with the minimum grade, and `pending` when in progress or planned in an earlier semester. Same semester does not satisfy.
- `checkPlan` skips completed semesters. Messages use course codes, never internal IDs.
- `estimateGraduation`: last planned term when `mappedPct` is 100; otherwise a projection at 15 credits per term, `projected: true`; `null` when nothing is recorded.

- [ ] **Step 1:** Write failing tests covering each rule above, plus:

```ts
test('buildInitialPlan places completed courses in their own terms, before the upcoming term', () => {
  const plan = buildInitialPlan({ name: 'Sam', majorId: 'marketing', completed: [
    { code: 'ENG 11011', term: { season: 'Fall', year: 2025 }, grade: 'A' },
    { code: 'ACCT 23020', term: { season: 'Spring', year: 2026 }, grade: 'C' }] }, new Date('2026-11-16'));
  expect(plan.semesters.map(s => termLabel(s.term))).toEqual(['Fall 2025', 'Spring 2026', 'Spring 2027']);
});
test('summarize: 12 completed credits of 120 is 10% earned', …);
test('addCourse twice does not duplicate the record', …);
test('changeMajor keeps every record', …);
test('evaluate still lists a course that is missing from the catalog', …);   // Review Focus 3
test('checkPlan flags a planned course whose prerequisite is in the same semester', …);
test('checkPlan flags a 9-credit planned semester as underload and a 19-credit one as overload', …);
```

- [ ] **Step 2:** Run `npx vitest run src/domain` and see them fail.
- [ ] **Step 3:** Implement until they pass.

### Task 4: Generate route, carry-over, CSV

**Files:** Create `src/domain/generateRoute.ts`, `carryOver.ts`, `csv.ts` and tests.

**Consumes:** Task 3 functions.

**Produces:**

```ts
export type Load = 'part-time' | 'moderate' | 'heavy';
export const LOADS: Record<Load, { min: number; max: number; label: string }>;
export interface RouteSettings { load: Load; scope: 'next' | 'count' | 'degree'; count: number; startTerm: Term }
export interface ProposedSemester { term: Term; courses: string[]; credits: number }
export interface RouteProposal { semesters: ProposedSemester[]; totalCredits: number; remainingAfter: number; warnings: RouteWarning[]; reason?: string }
export function generateRoute(plan: StudentPlan, major: Major, catalog: Course[], settings: RouteSettings): RouteProposal;
export function applyRoute(plan: StudentPlan, proposal: RouteProposal): StudentPlan;

export interface MajorComparison {
  major: Major; earnedPct: number; earnedPctNow: number; remaining: number; remainingNow: number;
  carried: Course[]; reclassified: Course[]; lost: Course[];
}
export function compareMajor(plan: StudentPlan, current: Major, other: Major, catalog: Course[]): MajorComparison;

export function toCsv(rows: Record<string, string | number>[], columns: { key: string; label: string }[]): string;
```

Algorithm for `generateRoute`:
1. Needed courses: for each group in order, take listed courses in order until the group's remaining credits are covered. Skip courses recorded as completed or in progress, and courses planned outside the proposed terms. Skip hidden courses.
2. Walk terms from `startTerm` (Fall and Spring only). Stop after 1 term (`next`), `count` terms, or when nothing is needed (`degree`), with a hard cap of 18 terms.
3. In each term, a course is eligible when its prerequisites are met by completed or in-progress courses or by earlier proposed terms. A course with no published offering is still eligible and gets an `offering` warning; a course offered in other seasons only is not eligible that term.
4. Order eligible courses by how many needed courses depend on them (most first), then course number, then group order. Add while the total stays at or under the load's `max`.
5. A term that ends under the load's `min` gets an `underload` warning. If no term receives a course, `reason` explains why.

`applyRoute` removes planned records in the proposed terms, then adds the proposed courses. It never changes completed or in-progress records.

- [ ] **Step 1:** Write the failing tests:

```ts
test('no term exceeds the load maximum', …);                       // every load
test('a course never lands before its prerequisite', …);
test('scope "next" proposes exactly one term; "count" 3 proposes at most three', …);
test('scope "degree" for a new student maps all 120 credits', …);
test('completed and in-progress records are unchanged by applyRoute', …);
test('applyRoute replaces planned courses only in the proposed terms', …);
test('a finished degree returns no semesters and a reason', …);    // Review Focus 4
test('a catalog with a prerequisite cycle still returns', …);       // Review Focus 4
test('compareMajor: marketing to accounting carries Kent Core and Business Core credits', …);
test('compareMajor: a marketing requirement is reclassified as a general elective under accounting', …);
test('toCsv quotes commas, quotes and new lines', () => {
  expect(toCsv([{ a: 'x, "y"' }], [{ key: 'a', label: 'A' }])).toBe('A\n"x, ""y"""');
});
```

- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement until they pass.

### Task 5: Store and persistence

**Files:** Create `src/state/store.ts`, `store.test.ts`, `src/data/advisees.ts`, `src/data/sampleStudent.ts`.

**Produces:** `useStore` (Zustand, `persist`, key `pathway:v1`, `version: 1`) with:

```ts
session: { role: 'student' | 'advisor' | 'admin' } | null
plan: StudentPlan | null
review: Review
targetSemesterId: string | null
catalog: Course[]; drafts: Record<string, Course>; audit: AuditEntry[]
advisees: Advisee[]
signIn(role), signOut()
completeSetup(input: SetupInput), loadSampleStudent(), startOver()
addCourse(code, semesterId), moveCourse(code, semesterId), removeCourse(code)
setStatus(code, update: StatusUpdate), addSemester(includeSummer?), removeSemester(id)
changeMajor(majorId), applyRoute(proposal), setTargetSemester(id)
submitForReview(note?: string)
addComment(adviseeId: string, text: string, courseCode?: string)      // adviseeId 'me' is this browser's student
decide(adviseeId: string, decision: 'approved' | 'changes-requested')
saveDraft(course: Course), discardDraft(code: string), publishDrafts()
```

Also `useMajor()`, `useVisibleCatalog()` and `reviewIsStale(plan, review)` (approved, and `reviewedRevision !== plan.revision`).

- `SAMPLE_STUDENT`: a Marketing student with four completed courses (ENG 11011 A, MATH 11010 B, ACCT 23020 C, ECON 22060 B+) across Fall 2025 and Spring 2026.
- `ADVISEES`: about twelve fictional students across the six majors and all four review states.

- [ ] **Step 1:** Write the failing tests:

```ts
test('completeSetup creates a plan and startOver clears plan and review but keeps the catalog', …);
test('publishDrafts applies drafts, empties drafts and writes one audit entry per course', …);
test('decide("me", "approved") records the plan revision; a later edit makes reviewIsStale true', …);
test('decide("changes-requested") without a prior advisor comment throws', …);
test('unreadable saved data falls back to a fresh state', …);        // Review Focus 1
test('the store works when localStorage throws', …);                  // Review Focus 2
test('a plan keeps a course the admin later hides', …);               // Review Focus 3
```

- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement until they pass.

### Task 6: Shell, routing and public pages

**Files:** Create `src/layout/AppShell.tsx`, `src/pages/public/Landing.tsx`, `SignIn.tsx`; modify `src/App.tsx`; create `src/App.test.tsx`.

- `AppShell({ role })`: indigo sidebar (240px from 1024px wide; a slide-out drawer below), yellow active item, top bar with breadcrumb, "Saved in this browser", and a user menu (Switch workspace, Start over for students, Sign out). Student nav: Overview, My plan, Course library, Degree requirements. Advisor nav: My advisees. Admin nav: Curriculum catalog, Audit log. A role badge for advisor and admin. The disclaimer card sits at the bottom of the sidebar.
- Guards: `/app/*` needs a student session and a plan, otherwise go to `/sign-in`. `/advisor/*` and `/admin/*` need that role.
- `Landing`: header (logo, "Sign in", "Start your PATHWAY"), hero with headline "Your next semester, mapped with purpose." and a plan preview built from real components and `SAMPLE_STUDENT`, three steps (Choose your destination, Build from zero, Reroute as you go), the six majors, closing call to action, footer with the disclaimer.
- `SignIn`: three cards. "Continue as a student" resumes the saved plan or loads `SAMPLE_STUDENT`; "Advisor workspace (guest)"; "Admin workspace (guest)". Note: "No password needed. Your plan is saved only in this browser."

- [ ] **Step 1:** Write failing tests: landing shows the headline and both actions; `/app` without a session redirects to sign-in; choosing "Advisor workspace" lands on My advisees; the disclaimer text is present on landing and sign-in.
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement until they pass.
- [ ] **Step 4:** Start the dev server and check the landing page at 1440px and 390px wide.

### Task 7: School choice and setup

**Files:** Create `src/pages/student/ChooseSchool.tsx`, `Setup.tsx`, `Setup.test.tsx`.

- Step 1: first name (required) and student type as two radio cards. "Already completed semesters" reveals nothing extra; it only adds step 3.
- Step 2: major as six radio cards.
- Step 3: search box, catalog checklist, selected rows with term and grade selects, the F and Unknown note, and "I'll add completed courses later".
- Step label reads "Step n of 2" or "Step n of 3". Back keeps answers. "Finish setup" calls `completeSetup` and goes to `/app`.

- [ ] **Step 1:** Write failing tests: a new student finishes in two steps and lands on Overview with 0% earned; a returning student who adds ENG 11011 (Fall 2025, A) lands on Overview showing 3 credits completed; Next without a name shows an inline error.
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement until they pass.

### Task 8: Overview

**Files:** Create `src/pages/student/Overview.tsx`, `Overview.test.tsx`, `dialogs/UpdateStatusDialog.tsx`.

- Welcome header, earned progress card (percent, bar with completed and in-progress segments, legend, six stat tiles), in-progress panel, completed panel (code, title, credits, term, grade, category chip, Edit), "Where you're going" banner with plan completion ring and "Open my plan", and "What carries over?".
- "What carries over?": a tab per other major. Shows credits that carry, courses reclassified as electives, courses that stop counting, and remaining credits now versus after. "Change major to …" confirms, calls `changeMajor`, and shows a toast.
- `UpdateStatusDialog({ code, open, onClose })`: status select; term and grade only for Completed; semester select only for Planned.

- [ ] **Step 1:** Write failing tests: the sample student shows "10%" and 12 credits completed; changing a course to Completed with grade F leaves credits completed unchanged; confirming a major change updates the banner title.
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement until they pass.

### Task 9: My plan

**Files:** Create `src/pages/student/MyPlan.tsx`, `MyPlan.test.tsx`, `dialogs/StartOverDialog.tsx`.

- Header with "Generate route" (accent) and "Add a course manually". Summary chips. Plan completion card.
- Semester cards titled "n · Term Year" with a state pill and credit total. Course tiles show category, code, title, status and a menu: Edit status, Move to…, Remove. Planned semesters show "Add course" slots that set `targetSemesterId` and open the course library. Route-check warnings appear on the card they belong to.
- "Add new semester" and, for an empty last semester, "Remove semester".
- Review strip: status, "Submit for advisor review" (optional note), advisor feedback thread, and "changed since approval" when stale.
- `StartOverDialog`: lists what is removed and what is kept; "Keep my plan" first, then "Clear plan and course history" (danger).

- [ ] **Step 1:** Write failing tests: semesters are numbered 1, 2, 3 in order with each term shown once; moving a course updates both semesters' credit totals; a prerequisite planned in the same semester shows a warning on that card; start over returns to setup.
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement until they pass.

### Task 10: Generate route pop-up

**Files:** Create `src/pages/student/dialogs/GenerateRouteDialog.tsx` and its test.

- Three settings: course load, how far (next semester, a number of semesters with a 1–18 stepper, through graduation), start semester. The preview recomputes on every change.
- Preview: total proposed credits, credits left after, one row per semester with course codes and titles. Warnings grouped under the semester they concern. A planning-guidance note.
- "Generate route and save" calls `applyRoute`, closes, and shows a "Route saved" toast.

- [ ] **Step 1:** Write failing tests: changing the load changes the preview; saving adds the previewed courses to My plan; Cancel changes nothing; a finished degree shows the reason and disables save.
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement until they pass.

### Task 11: Course library and course detail

**Files:** Create `src/pages/student/CourseLibrary.tsx`, `CourseDetail.tsx` and tests.

- Library: search by code or title, filter chips (All, Kent Core, Business Core, Major requirements, Major electives, General electives) with counts, a "Sample catalog" note, an "Adding to …" bar with a semester picker, and a grid of white course cards (code, credits, title, two-line description, category chip, status pill, Details, Record progress, Add). Add is replaced by "In your plan" once recorded. An empty search shows a clear-search action.
- Detail: back link, header band in the category's color (never coral), description, prerequisites written as sentences with each one's status for this student, roadblock warning when not offered, facts panel (credits, usually offered, minimum grade, your status), Record progress, add-to-semester select and button, View my plan.
- An unknown code shows "We couldn't find that course" with a link back. (Review Focus 5)

- [ ] **Step 1:** Write failing tests: typing "mktg" narrows the grid to marketing courses; Add puts the course in the target semester and the card then reads "In your plan"; `/app/courses/NOPE 00000` shows the not-found message.
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement until they pass.

### Task 12: Degree requirements

**Files:** Create `src/pages/student/Requirements.tsx` and its test.

- Progress strip, one summary card per group (name, note, "x of y credits", bar), then a checklist per group with rows (status dot, code, title, credits, status pill) linking to course detail.

- [ ] **Step 1:** Write failing tests: the sample student's Kent Core card reads "6 of 36 credits"; a completed row links to its course page.
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement until they pass.

### Task 13: Advisor screens

**Files:** Create `src/pages/advisor/Advisees.tsx`, `RoadmapReview.tsx` and tests.

- Advisees: four stat tiles, search by name or ID, major and status filters with counts, table (name and ID, major, credits, plan completion bar, status pill, submitted date, Review), "Export list" CSV. This browser's student appears once a plan exists. Table becomes stacked cards under 768px.
- Roadmap review: back link, student chips, plan completion, read-only semester cards, feedback thread, comment box with "Attach to course", "Request changes" (needs an advisor comment) and "Approve roadmap" (confirmation). An unknown id shows not found. (Review Focus 5)

- [ ] **Step 1:** Write failing tests: filtering by "Needs review" shows only those rows; "Request changes" is blocked with an inline message until a comment exists; approving sets the pill to Approved; the student's My plan then shows the advisor's comment.
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement until they pass.

### Task 14: Admin screens

**Files:** Create `src/pages/admin/Catalog.tsx`, `AuditLog.tsx` and tests.

- Catalog: publish bar with the unpublished count and "Publish changes" (confirmation), search, category filter, "Add course", table (code, title, credits, terms offered, status pill Published or Edited), slide-in edit panel (title, credits 1–6, minimum grade, prerequisites as course codes that must exist, terms offered, visible to students), Cancel, Save draft, Discard draft.
- Audit log: When, Actor, Action, Target, Details; "Export" CSV.

- [ ] **Step 1:** Write failing tests: credits of 9 shows an inline error and does not save; saving a draft raises the unpublished count; publishing changes the title a student sees in the course library and adds an audit row.
- [ ] **Step 2:** Run and see them fail. **Step 3:** Implement until they pass.

### Task 15: Responsive, accessibility and full walk-through

- [ ] **Step 1:** Run `npx vitest run` and `npm run build`. Expected: all pass, no errors.
- [ ] **Step 2:** In the browser at 1440px and 390px, walk through: new student setup, add courses by hand, generate a route, switch major, submit for review, advisor comment and approval, admin edit and publish. Fix what breaks.
- [ ] **Step 3:** Keyboard-only pass on landing, My plan and both pop-ups. Check there is no horizontal scroll at 360px on every page.
- [ ] **Step 4:** Confirm the browser console is clean.
