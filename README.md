# PATHWAY

A degree planner for Kent State business students: choose a major, record your history, map every semester to graduation, and get your plan reviewed by an advisor.

**New to the project? Start with [How PATHWAY works](HOW-IT-WORKS.md). Try it live at https://pathway-l1el.netlify.app**

PATHWAY is written in **plain HTML, CSS and JavaScript**. There is no framework, no build step and no packages: the browser loads the files as they are. Courses, requirements, prerequisites and roadmaps follow **Kent State's 2026–27 catalog** for six B.B.A. majors (General Business, Marketing, Accounting, Finance, Business Management and Economics). Everything is saved in your browser; there are no accounts or passwords.

> PATHWAY is built for Kent State's College of Business, starting with its six B.B.A. majors.

## Testing

PATHWAY was a five-person team project. I was the site developer and did the testing, with AI assistance from Claude Code.

I tested sign-in, the planner's credit and prerequisite rules, saved plans, advisor reviews, and admin publishing.

| Tests | How many | How to run them |
|---|---|---|
| Rule tests: the planner's logic, in code | 217 | `npm test` |
| Browser tests: the site in a real browser, with Playwright | 27 | [Setup and commands](#browser-tests) |
| Test plan: cases for all 28 use cases, run by a script | 104 | `node tools/testplan/run.mjs` |

GitHub runs the rule tests and the browser tests on every pull request and every push to `main`.

**Read more:** [Test plan](docs/TEST-PLAN.md) · [Bug reports](e2e/bug-reports)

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

## Browser tests

The tests above check the planner's rules in code. The tests in [`e2e/`](e2e) open PATHWAY in a real browser and use it the way a student, advisor or admin would. They're written with [Playwright](https://playwright.dev): 27 checks in 8 files.

| Test | Side | What it covers |
|---|---|---|
| [1. Sign-in](e2e/tests/01-sign-in.spec.js) | All | The right emails get in, the wrong ones are refused, and the admin page is closed to students |
| [2. Setup](e2e/tests/02-setup.spec.js) | Student | A new plan and a completed course are still there after a refresh |
| [3. Planner rules](e2e/tests/03-planner-rules.spec.js) | Student | Missing prerequisites are refused, and a semester can reach 21 credits but not 22 |
| [4. Generate route](e2e/tests/04-generate-route.spec.js) | Student | The saved route matches its preview and covers all 120 credits |
| [5. Saved plan](e2e/tests/05-saved-plan.spec.js) | Student | A refused sign-in never deletes a saved plan |
| [6. Submit for review](e2e/tests/06-submit-for-review.spec.js) | Student and advisor | The advisor's open tab updates by itself, and other advisors can't see the plan |
| [7. Advisor review](e2e/tests/07-advisor-review.spec.js) | Advisor | Requesting changes needs a comment, and changes made after approval are flagged |
| [8. Publishing](e2e/tests/08-admin-publish.spec.js) | Admin | Course edits stay drafts until published, then reach students and the audit log |

### Run them

```bash
cd e2e
npm install
npx playwright install chromium
npm test
```

The tests start their own copy of PATHWAY on your computer, so they never touch the live site. Playwright is only needed for these tests, not to run PATHWAY.

### A bug they caught

Choosing **Start a new plan** with an advisor's email was refused, but the student's saved plan was deleted anyway. The page cleared the old plan before it checked the email. Test 5 failed until the order was fixed, and passes now. See the [bug report](e2e/bug-reports/BUG-01-refused-sign-in-deletes-plan.md).

### How the tests were checked

A test that can't fail isn't worth much. PATHWAY's code was broken on purpose in throwaway copies, for example by raising the credit limit to 22 or letting students see drafts, to confirm the tests noticed.

### Limits

- They run in Chromium only, not Firefox, Safari or phones.
- The two-tab tests share one browser, because PATHWAY saves everything there and has no server.

### AI assistance

These tests, the bug report and the fix were written with help from Claude Code, an AI coding assistant.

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

