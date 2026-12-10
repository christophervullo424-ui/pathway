# How PATHWAY works

A guide for the group: what the site does, how to try every part of it, and where each piece lives in the code.

**Try it live:** https://pathway-l1el.netlify.app
**Run it on your own computer:** see [Run it on your computer](#run-it-on-your-computer) below.

---

## What PATHWAY is

PATHWAY is a degree planner for Kent State business students. A student picks one of six B.B.A. majors (General Business, Marketing, Accounting, Finance, Business Management, Economics), records what they've already taken, and lays out every semester until graduation. An advisor can then review the plan, comment, request changes and approve it. A catalog admin keeps the course list up to date.

Courses, requirements, prerequisites and roadmaps follow **Kent State's 2026–27 catalog**.

Three things to know before you start:

1. **It's plain HTML, CSS and JavaScript.** No React, no framework, no build step, no packages. The browser loads the files exactly as they are in the repo.
2. **There's no server or database.** Everything you do is saved in *your own browser* (localStorage). Nothing is sent anywhere.
3. **That means everyone's data is separate.** If you make a plan on your laptop, a groupmate on their laptop won't see it, even on the live link. The advisor view only shows your own plan plus the 12 built-in fictional students. To see the "live" student-to-advisor features, open two tabs in the *same* browser.

---

## Try it in 5 minutes

Every sign-in uses a Kent State email (anything ending in `@kent.edu`). There are no passwords.

| Role | What to type at sign-in | What you get |
|---|---|---|
| **Student** | `cvullo@kent.edu` (Christopher Vullo; any other `@kent.edu` email works too) | Your own plan, or a filled-in sample plan |
| **Advisor** | `jhayes@kent.edu` (Jordan Hayes), or the second advisor `dreyes@kent.edu` (Dr. Dana Reyes) | The advisor workspace |
| **Catalog admin** | `akim@kent.edu` (Alex Kim) | The admin workspace |

On the sign-in page, the **Demo student**, **Demo advisor** and **Demo admin** buttons fill these emails in for you.

**A walkthrough that touches everything:**

1. **Landing page**: click **Explore a sample plan** to jump into a filled-in student, or **Start your PATHWAY** to set up your own.
2. **Setup** (new students only): choose your major and, if you're not a freshman, tick the courses you've finished.
3. **Overview**: your progress toward 120 credits and 39 upper-division credits, GPA, requirements at a glance, and **goals** (target graduation term and a minor). Try comparing majors here.
4. **My plan**: each semester is a card. Add, move and drop courses. Click **Generate route** to have PATHWAY draft the rest of your degree from Kent's official roadmap.
5. **Courses** and **Course detail**: search the catalog (`ACCT23020` or `accounting` both work) and see prerequisites.
6. **Degree requirements**: every requirement for your major and what's filling it.
7. Open a **second tab**, sign in as `jhayes@kent.edu`, and choose **Open advisor workspace**. Your plan appears in the list. Open it, leave a comment or request a change, and watch it show up in the student tab. Changes you make as the student appear for the advisor the same way.
8. In the advisor workspace, open **Insights**: common major changes, most-chosen courses, popular minors, and who's behind their graduation goal.
9. Sign in as `akim@kent.edu` → **Open admin workspace**. Edit a course (it becomes a draft), then **Publish**. Students see the change right away and it's written to the **Audit log**. You can also import courses from a CSV file.
10. **Users & roles** (admin): add people, change roles, and assign students to advisors. Advisors only see the students assigned to them.

---

## The rules PATHWAY enforces

These come from Kent's catalog and live in `js/domain/`:

- **120 credits to graduate, 39 of them upper-division** (courses numbered 30000–49999).
- **Double counting:** one course can tick off more than one requirement (COMM 15000 is both a business requirement and Kent Core Additional), but its credits count only once toward the 120.
- **Prerequisites** can be earlier courses, "one of" groups, minimum grades (C, C-, B-), class standing, a declared major, or a 2.000 GPA.
- **Class standing:** sophomore at 30 earned credits, junior at 60, senior at 90.
- **Credit load:** PATHWAY warns above 18 credits in a semester (Kent's limit without an overload), and a semester can't go past **21 credits**, since Kent needs a dean's approval above that.
- **Plans reach at most eight years ahead.**
- **Grades:** A through F with plus/minus, plus "Unknown". Up to 3 attempts at a course; the highest grade counts.
- **Term offerings:** Kent doesn't publish which semesters a course runs, so PATHWAY says "Check Kent's schedule of classes" instead of guessing.
- **Sign-in** only accepts real `@kent.edu` addresses (no other domains or look-alikes).

---

## How the code is organized

```
*.html          one page per screen (index, sign-in, setup, overview, plan, courses,
                course, requirements, advisor, review, insights, admin, users, audit, 404)
css/styles.css  all styling; colors, fonts and sizes are CSS variables at the top
js/pages/       one script per page, which fills in that page's HTML
js/ui/          shared interface pieces: the sidebar and top bar (shell.js), dialogs,
                menus, toasts, icons, the logo
js/domain/      the planner rules (no page code in here; this is what the tests cover)
js/data/        Kent's catalog, the six majors and their roadmaps, sample students
js/store.js     everything PATHWAY saves, and syncing between open tabs
tests/          automated tests for the rules
tools/          the local server, the catalog builder and the test-plan runner
docs/           research on Kent's policies, the design, and the diagrams
```

### How a page works, start to finish

1. You open e.g. `plan.html`. The HTML holds the fixed structure: headings, sections, empty containers.
2. At the bottom it loads `js/pages/plan.js` as a JavaScript module.
3. That script calls `startPage()` from `js/ui/shell.js`, which checks you're allowed on the page (otherwise it sends you to sign-in or setup) and draws the sidebar and top bar around it.
4. The page reads the saved data from `js/store.js`, asks `js/domain/` for answers (progress, prerequisite problems, route warnings), and builds the dynamic parts (semester cards, lists).
5. When you change something, the page calls a store action. The store saves it to localStorage and tells every page, **and every other open tab**, to redraw. That's how the advisor tab updates live.

### The most important files

| File | What it does |
|---|---|
| `js/store.js` | All saved data under one localStorage key (`pathway:v2`), the actions that change it, notifications, and tab-to-tab sync through the browser's `storage` event |
| `js/ui/shell.js` | The frame around every signed-in page, plus the access checks |
| `js/domain/progress.js` | How a student's courses meet their major's requirements, with double counting |
| `js/domain/prereqs.js` | Prerequisite checks: courses, grades, standing, major, GPA |
| `js/domain/generateRoute.js` | **Generate route**: drafts a semester-by-semester plan from Kent's roadmap, respecting prerequisites and the chosen load |
| `js/domain/routeCheck.js` | The warnings shown on upcoming semesters |
| `js/domain/users.js` | Users, roles and advisor assignments |
| `js/domain/insights.js` | The numbers on the advisor's Insights page |
| `js/domain/csvImport.js` | Checking and importing a CSV of courses |
| `js/data/catalog.js` | Kent's courses (generated by `tools/build_catalog.py`, so don't edit by hand) |
| `js/data/majors.js` | The six majors, their requirements and official roadmaps |

### Diagrams

- `docs/diagrams/PATHWAY_Architecture.png`: how the pieces fit together
- `docs/diagrams/PATHWAY_Use_Cases.png`: what each role can do

---

## Run it on your computer

You need [Git](https://git-scm.com/) and [Node.js](https://nodejs.org/) 20 or newer.

```bash
git clone https://github.com/christophervullo424-ui/pathway.git
cd pathway
npm start
```

Then open http://localhost:8000. (Opening `index.html` by double-clicking won't work: browsers block JavaScript modules opened straight from a folder.)

To run the tests:

```bash
npm test
```

GitHub also runs the tests on every push (the **Actions** tab).

## Making changes as a group

1. `git pull` before you start, so you have everyone's latest work.
2. Make your change and check it at http://localhost:8000.
3. Run `npm test`.
4. `git add`, `git commit -m "what you changed"`, then `git push`.
5. The live Netlify site updates by itself a minute or two after each push to `main`.

If two people edit the same file at once, Git will ask whoever pushes second to `git pull` and merge first. Tell each other which pages you're working on to avoid that.

## Resetting your data

Everything lives in your browser, so to start over, use **Start over** in the student's account menu (it clears the plan, review, messages and notifications), or clear the site's data in your browser settings to also reset catalog edits, the audit log and users.
