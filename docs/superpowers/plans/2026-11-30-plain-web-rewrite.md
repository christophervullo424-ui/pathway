# PATHWAY Plain-Web Rewrite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rewrite PATHWAY as separate HTML pages with one CSS file and plain JavaScript modules, on Kent State's 2026–27 catalog for six B.B.A. majors.

**Architecture:** Pure planner rules in `js/domain/` (no DOM), Kent data in `js/data/`, one saved-data store in `js/store.js`, shared UI helpers in `js/ui/`, and one script per page in `js/pages/`. Each HTML page holds its fixed structure; its script fills in the dynamic parts with DOM APIs.

**Tech Stack:** HTML, CSS (custom properties), JavaScript modules, native `<dialog>`, `localStorage`; tests with `node --test`. No packages, no build.

**Spec:** `docs/superpowers/specs/2026-11-30-plain-web-rewrite-design.md` (research: `docs/research/kent-catalog-findings.md`, data: `docs/research/kent-2026-27-courses.json`)

## Global Constraints

- No build step and no packages used by the site; `package.json` has no dependencies, only scripts.
- Every page shows: "PATHWAY is a student project. It is not affiliated with or endorsed by Kent State University."
- Colors, fonts and look match the React version (`react-version` tag).
- Dynamic text is set with `textContent`/`createElement`, never `innerHTML` with data.
- Storage key `pathway:v2`; the old `pathway:v1` is ignored.
- Degree: 120 credits, 39 upper-division (30000–49999). Kent Core: KCMP 6, KMCR 3, KHUM ≥3 + KFA ≥3 with KHUM+KFA ≥ 9, KSS 6 from two subjects, KBS ≥6 including one KLAB course, Kent Core total ≥ 36.
- Credit limit 18 (fall/spring), full-time 12. Grades A–F with ± and "Unknown"; no "P". Up to 3 attempts.
- Term offerings are not published: courses say "Check Kent's schedule of classes".
- Repository stays private; nothing is published.

## Review Focus

1. A course that satisfies two requirements (COMM 15000, ECON 22060) → counts once toward 120 but ticks both. (Task 2 test)
2. Standing prerequisites use credits earned **before** the term, counting planned earlier terms → no false "needs junior standing". (Task 2 test)
3. Major-restricted courses (MKTG 35030) planned by a non-marketing student → warning, not a crash. (Task 2 test)
4. Generate route for a brand-new student reaches 120 credits and 39 upper-division within 8–9 terms at moderate load. (Task 3 test)
5. Corrupt or old saved data → the site opens fresh. (Task 4 test)

---

### Task 1: Kent data

**Files:** Create `js/data/catalog.js`, `js/data/majors.js`, `js/data/kentcore.js`; test `tests/data.test.js`.

**Produces:**
- `COURSES`: `{ code, title, credits, prereq: { courses: [[{ code, minGrade? }]], standing?: 'sophomore'|'junior'|'senior', majors?: string[], minGpa?: number }, minGrade?, kcore?: 'KCMP'|'KMCR'|'KHUM'|'KFA'|'KSS'|'KBS', lab?, wic?, elr?, civic?, visible: true }[]`
- `MAJORS`: `{ id, name, degree: 'B.B.A.', tagline, requirements: Requirement[], roadmap: string[][] }[]`, ids `general-business, marketing, accounting, finance, management, economics`.
- `Requirement`: `{ id, name, note?, kind, type: 'slots', slots: { options: string[], minGrade? }[] }` | `{ ..., type: 'choose', credits, from?: string[], pattern?: { prefixes: string[], minNumber: 30000 }, minGrade? }` | `{ ..., type: 'kentcore' }` | `{ ..., type: 'general' }`. `kind` ∈ `university, kent-core, business, major, major-elective, general-elective`.
- Roadmap items: a course code, or a placeholder `KCORE | CIVIC | MATH | MAJOR_ELECTIVE | ECON_ELECTIVE | ALLIED_ELECTIVE | GEN_ELECTIVE`; a leading `!` marks a critical course.

- [ ] Tests: unique codes; every prerequisite code exists; no prerequisite cycles; every requirement/roadmap code exists; each major's roadmap is 8 terms; Kent Core has ≥2 courses per category and ≥3 lab courses.
- [ ] Write the data from the research (real codes, titles, credits, prerequisites, minimum grades, attributes).
- [ ] `node --test tests/` passes; commit.

### Task 2: Planner rules

**Files:** Create `js/domain/{terms,grades,planOps,prereqs,progress,routeCheck,carryOver,activity,csv,prereqText}.js`; tests in `tests/`.

**Produces:** (ports keep the React version's names unless noted)
- `checkPrereqs(course, plan, semesterId, catalog) → { ok, missing: string[], pending: string[] }` — `missing` are readable sentences ("needs ACCT 23020 (C or better)", "needs junior standing (60 credits) by then", "is for Marketing majors").
- `creditsBefore(plan, semesterId, catalog) → number` (completed with credit + in-progress + planned in earlier terms).
- `evaluate(plan, major, catalog) → { requirements: ReqProgress[], summary }` where `ReqProgress = { req, status: 'met'|'in-progress'|'planned'|'open', done, needed, items: { label, code?, status, grade? }[] }` and `summary = { completed, inProgress, planned, remaining, earnedPct, mappedPct, upper: { completed, mapped, needed: 39 }, gpa, coursesRemaining }`.
- `checkPlan(plan, catalog) → { kind: 'prerequisite'|'standing'|'major'|'hidden'|'underload'|'overload'|'grade-pending', semesterId, courseCode?, message }[]`.
- `compareMajor(plan, current, other, catalog) → { major, earnedPct, earnedPctNow, remaining, remainingNow, carried, reclassified, lost, newRequirements }`.

- [ ] Port terms, grades (drop P), planOps, activity, csv, prereqText from `react-version` (strip types); port their tests.
- [ ] Tests for Review Focus 1–3, Kent Core category rules, upper-division count, GPA.
- [ ] Implement; `node --test tests/` passes; commit.

### Task 3: Routes

**Files:** Create `js/domain/generateRoute.js`; test `tests/generateRoute.test.js`.

**Produces:** `generateRoute(plan, major, catalog, settings) → RouteProposal` and `applyRoute(plan, proposal)`, same shapes as the React version plus `criticalLate: string[]`.

Algorithm: needed items = unmet requirement slots and choose-credits, ordered by the major's roadmap position; Kent Core deficits filled from `kentcore.js` representatives; electives from the requirement lists; general electives until 120 credits and 39 upper-division. Place term by term up to the load, honouring course, grade, standing (projected credits) and major prerequisites.

- [ ] Tests: load cap; prerequisites respected; Review Focus 4 for all six majors; F/below-minimum retake; finished degree returns a reason.
- [ ] Implement; tests pass; commit.

### Task 4: Store

**Files:** Create `js/store.js`; test `tests/store.test.js`.

**Produces:** `createStore(storage) → { getState(), subscribe(fn) → unsubscribe, ...actions }` with the React version's actions; `store` (shared instance on `localStorage`, syncing across tabs via the `storage` event); `syncFromStorage(store, raw)`.

- [ ] Port the React store tests (activity, messaging, review, admin drafts, tab sync) plus Review Focus 5.
- [ ] Implement; tests pass; commit.

### Task 5: Look and shared UI

**Files:** Create `css/styles.css`, `fonts/*`, `js/ui/{dom,icons,shell,dialog,toast,menu,format}.js`, `index.html` (landing), `sign-in.html`, `404.html`.

- [ ] Hand-written CSS with the design tokens; shell (sidebar, top bar, drawer, notification bell, account menu); native-`<dialog>` modals; toasts.
- [ ] Landing and sign-in pages match the React version; check in browser at 1440 and 390; commit.

### Task 6: Student pages

**Files:** `setup.html`, `overview.html`, `plan.html`, `courses.html`, `course.html`, `requirements.html` and their `js/pages/*.js`.

- [ ] Rebuild each page with today's features on the new rules (requirements checklist by category, 39 upper-division, Kent Core categories, standing warnings, "check schedule" note, messages).
- [ ] Browser walkthrough of every page at desktop and phone width; commit.

### Task 7: Advisor and admin pages

**Files:** `advisor.html`, `review.html`, `admin.html`, `audit.html` and their scripts.

- [ ] Port advisor list, roadmap review, notifications, Recent activity, admin editor (standing field, no offerings) and audit log.
- [ ] Two-tab walkthrough (student adds/drops/messages → advisor sees it); commit.

### Task 8: Clean-up and quality pass

- [ ] Remove the React source, Vite, TypeScript, Tailwind and node_modules; `package.json` keeps only `test` and `start` scripts; update README and `.github/workflows` (tests only, no publishing).
- [ ] Quality pass: spelling/grammar, headings, contrast, keyboard, 360px, console; final review; commit.
