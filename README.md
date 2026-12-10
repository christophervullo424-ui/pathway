# PATHWAY

A degree planner for Kent State business students: choose a major, record your history, map every semester to graduation, and get your plan reviewed by an advisor.

**New to the project? Start with [How PATHWAY works](HOW-IT-WORKS.md). Try it live at https://pathway-l1el.netlify.app**

PATHWAY is written in **plain HTML, CSS and JavaScript**. There is no framework, no build step and no packages: the browser loads the files as they are. Courses, requirements, prerequisites and roadmaps follow **Kent State's 2026–27 catalog** for six B.B.A. majors (General Business, Marketing, Accounting, Finance, Business Management and Economics). Everything is saved in your browser; there are no accounts or passwords.

> PATHWAY is built for Kent State's College of Business, starting with its six B.B.A. majors.

## Run it

Browsers block JavaScript modules opened straight from a folder, so serve the folder with any local web server. Pick one:

```bash
npm start
```

```bash
python3 -m http.server 8000
```

Or use VS Code's **Live Server** extension. Then open http://localhost:8000.

`npm start` needs Node.js 20 or newer and uses only Node's built-in modules (nothing to install).

## Run the tests

```bash
npm test
```

The tests cover the planner rules: progress and double counting, prerequisites with class standing and grade minimums, route generation, switching majors, notifications and the saved data. They use Node's built-in test runner.

## Try it

Everyone signs in with a Kent State email (anything ending in `@kent.edu`). Any Kent email can start a student plan. Advisors and admins have to be registered on the **Users & roles** page; for the demo use:

| Role | Email |
|---|---|
| Student | `cvullo@kent.edu` (Christopher Vullo; any Kent email also works) |
| Advisor | `jhayes@kent.edu` (Jordan Hayes) or `dreyes@kent.edu` (Dr. Dana Reyes) |
| Catalog admin | `akim@kent.edu` (Alex Kim) |

- **Student:** on the landing page choose **Explore a sample plan**, or **Start your PATHWAY** to set up your own.
- **Advisor (guest):** Sign in → **Open advisor workspace**. Your own plan always appears in the advisor's list. Open the student and advisor views in two tabs to see adds, drops, messages and goal changes arrive live. **Insights** shows common major changes, the courses students choose most, popular minors and who's behind their graduation goal.
- **Goals:** students set a target graduation term and a minor or second interest on Overview; PATHWAY warns when the plan runs past the target.
- **Admin:** Sign in → **Open admin workspace**. Edit a course or import a CSV of courses, then publish; students see the change right away and it's written to the audit log. **Users & roles** adds people, changes roles and assigns students to advisors; advisors only see their assigned students.
- **Limits:** a semester can't go past 21 credits (Kent needs a dean's approval above that), and plans reach at most eight years ahead.

## Where things live

| Path | Contents |
|---|---|
| `*.html` | One page per screen: `index`, `sign-in`, `setup`, `overview`, `plan`, `courses`, `course` (`?code=MKTG-35030`), `requirements`, `advisor`, `review` (`?student=me`), `insights`, `admin`, `users`, `audit`, `404` |
| `css/styles.css` | All styling. Colors, fonts and sizes are CSS variables at the top. |
| `js/pages/` | One script per page, plus shared student, advisor and semester-card pieces |
| `js/ui/` | Shared interface pieces: element builder, icons, logo, dialogs, menus, toasts, the signed-in frame |
| `js/domain/` | Planner rules: terms, grades, progress, prerequisites, route checks, route generation, major comparison, goals and advisor insights |
| `js/data/` | Kent's catalog (generated), the six majors with their roadmaps, Kent Core suggestions, sample students |
| `js/store.js` | Saved data, notifications and sync between open tabs |
| `fonts/` | DM Sans and Space Grotesk (SIL Open Font License) |
| `tools/` | `serve.mjs` (local server) and `build_catalog.py` (rebuilds `js/data/catalog.js` from Kent's catalog data) |
| `docs/` | Research on Kent's policies, the design and the build plan |

