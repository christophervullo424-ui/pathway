# PATHWAY rewrite: plain HTML, CSS and JavaScript, on Kent's 2026–27 catalog

Date: 2026-11-30 · Owner: Christopher Vullo · Status: waiting for approval

## What and why

Christopher wants PATHWAY written in **only HTML, CSS and JavaScript**: no React, TypeScript, Tailwind or build step, so the code itself is plain web code. At the same time, PATHWAY's made-up sample catalog is replaced with **Kent State's real 2026–27 requirements** for its six B.B.A. majors (research: `docs/research/kent-catalog-findings.md`).

Both happen in one rebuild, so the catalog isn't rebuilt twice. Christopher chose **separate HTML pages** (one file per screen) over a single JavaScript-drawn page, because the page structure stays in readable HTML.

## Goals

1. **Same site, plainer code.** Every current feature works the same: landing, demo sign-in, setup, Overview, My plan, Generate route, course library, course detail, degree requirements, start over, advisor list and roadmap review, notifications and messaging, admin catalog editor and audit log, phone layout, accessibility.
2. **Same look.** PATHWAY's colors, fonts, cards and layout, including all the polish and fixes so far.
3. **Kent's real catalog** for General Business, Marketing, Accounting, Finance, Business Management and Economics: real course codes, titles, credits and prerequisites.
4. **Kent's real rules** where they affect planning (below).
5. **Kent's official roadmaps** drive "Generate route".

## Not in this version

- Real accounts, a server, real email. Messages stay in the site; everything is saved in the browser.
- Kent's logo, colors or official branding. The "student project, not affiliated" notice stays on every page.
- Every approved Kent Core course. Each category gets a representative set of real approved courses (about 6–12 each), labeled as a selection.
- Concentration requirements as separate tracks. The Marketing concentrations are shown as suggested elective sets; their courses are in the elective list. *(my call)*
- Kent's other grading options (satisfactory/unsatisfactory, credit/no credit). Planning uses letter grades.
- Publishing anywhere. The GitHub repository stays private.

## What would make this a failure

- Anything that worked before stops working, or looks worse.
- A course, requirement or rule that contradicts Kent's 2026–27 catalog without being labeled.
- Code that still needs a build tool or package to run in the browser.

## Constraints

- **No build step and no packages in the site.** The browser loads the HTML, CSS and JavaScript files as they are, using JavaScript modules.
- **Needs a local web server to open** (browsers block JavaScript modules opened straight from a folder): `npx serve`, `python3 -m http.server`, or VS Code's Live Server. The README explains this.
- **Fonts and icons are local files:** Space Grotesk and DM Sans font files, and icons as inline SVG, so the site works offline.
- **Saved data starts fresh.** Course codes change, so old saved plans can't be carried over. A new storage key is used; the old one is ignored.
- **The current React version is preserved** in git history and tagged `react-version`.

## Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| Separate HTML pages + shared CSS + JavaScript modules | Readable HTML for every screen; each click loads a page | **Chosen by Christopher** |
| One HTML page drawn by JavaScript | Feels instant like today, but layout lives in JavaScript | Not chosen |
| Keep React/TypeScript, only change how code is shown | Least work, but isn't plain HTML/CSS/JS | Ruled out by Christopher's request |

## How it's organized

```
index.html, sign-in.html, setup.html, overview.html, plan.html, courses.html,
course.html (?code=MKTG-35030), requirements.html, advisor.html,
review.html (?student=me), admin.html, audit.html, 404.html
css/styles.css           all styling (design tokens as CSS variables)
js/domain/*.js           planner rules (ported from today's TypeScript, plain JS)
js/data/*.js             Kent catalog, majors, roadmaps, sample student, advisees
js/store.js              saved data, notifications, tab sync
js/ui/*.js               shared pieces: dialog, toast, menu, sidebar/top bar
js/pages/*.js            one file per page, filling in its HTML
fonts/, icons/
tests/*.test.js          planner-rule tests, run with Node's built-in test runner
```

- **Each page's HTML holds its fixed structure** (headings, sections, buttons, empty containers). JavaScript fills in the dynamic parts (semesters, progress, lists) by building elements, never by inserting untrusted text as HTML.
- **The sidebar and top bar** are written once in JavaScript and added to every signed-in page, so they can't drift apart.
- **Page access works like today:** student pages need a student session and a plan, advisor pages the advisor role, admin pages the admin role. Otherwise you're sent to sign-in or setup.

## Catalog and rules (from Kent's 2026–27 catalog)

**Courses:** the real codes, titles and credits for everything the six majors use, including 1-credit courses (UC 10001, UC 10162, lab sections) and 4–5 credit courses. Prerequisites come from Kent's course listings and can include:
- other courses, "one of" groups, minimum grades (C, C-, B-);
- class standing (sophomore 30+, junior 60+, senior 90+ earned credits);
- a declared major (e.g. MKTG 35030 is marketing-majors-only);
- minimum 2.000 GPA.

**Requirements per major:** university requirements (Flashes 101, American Civic Literacy), Kent Core by category, business foundation, major requirements, major electives, general electives, and Writing-Intensive and Experiential Learning courses with a C minimum where Kent requires it.

**Double counting:** Kent lets one course satisfy two requirements (COMM 15000 is both a business requirement and Kent Core Additional; ECON 22060/22061 count toward Kent Core Social Sciences). The new progress rules count each course's credits **once toward the 120**, but let it tick off every requirement it satisfies. This replaces today's "first group wins" rule.

**Degree checks:**
- 120 total credits and **39 upper-division credits** (courses numbered 30000–49999), both shown on Overview and Degree requirements.
- Kent Core categories with their minimums: Composition 6, Math & Critical Reasoning 3, Humanities & Fine Arts 9 with one of each, Social Sciences 6 from two subjects, Basic Sciences 6–7 with a lab, Additional 6.
- Overall GPA from recorded grades, with the 2.000 minimum.

**Planning rules:**
- Credit limit: up to 18 credits in fall and spring. Above that, the warning explains Kent's overload rule (19–21 credits automatic with a 2.5+ GPA and 12 Kent credits; more needs advisor approval).
- Full-time is 12+ credits.
- Grades: A through F with plus/minus, plus "Unknown". No "P".
- Repeats: up to 3 attempts; the highest grade counts.

**Term offerings:** Kent's catalog doesn't publish which semesters courses run. Every course says "Check Kent's schedule of classes" instead of inventing seasons, and routes don't rely on seasons.

**Generate route:** starts from the major's official roadmap order, fills each term up to the chosen load, respects prerequisites and standing, and warns when a critical (!) roadmap course falls later than Kent recommends.

**Sample data:** the sample student and 12 fictional advisees are regenerated with real courses. Advisees remain clearly fictional.

## Testing

- **Planner rules** (progress, double counting, prerequisites with standing and grades, route generation, carry-over, notifications) keep automated tests, rewritten in plain JavaScript and run with `node --test`. No packages needed.
- **Screens** are checked by a full walkthrough in the browser at desktop and phone sizes. The old automated screen tests used React-specific tools and won't carry over; this is the main trade-off of going plain. *(my call)*
- **Quality pass** before handing over: spelling and grammar, heading order, contrast, keyboard use, no sideways scrolling at 360px, no console errors.

## Left to the builder

- Exact representative Kent Core courses per category (real, approved ones).
- How the major-elective lists are trimmed if a list is very long (keep real courses only).
- Page-by-page HTML structure, within today's design.
- Microcopy, in PATHWAY's current voice.
