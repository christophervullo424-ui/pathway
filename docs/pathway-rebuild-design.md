# PATHWAY rebuild: design

Date: 2026-11-16 · Status: waiting for approval

## What this is and why

PATHWAY is a degree planner for Kent State business students. This project is a standalone rebuild of it: same look, same screens, with the design problems fixed. The goal Christopher gave is "the best site possible."

It runs entirely in the browser with sample data. There are no real accounts, passwords or database.

*My assumption (not stated by Christopher):* the site will be shown to other people, such as a class or a portfolio reviewer, so it must be clickable from the first page to the last with nothing to set up.

## Goals

1. **Recognizably PATHWAY.** Same colors, fonts, indigo sidebar, rounded white cards, and the same friendly voice ("Where you're going").
2. **Every screen works.** All screens in the wireframes doc are built and connected (list below). No dead buttons or placeholder pages.
3. **The design issues are fixed** (list below).
4. **Works on phone, tablet and desktop.** The original is desktop only.
5. **Accessible.** Readable contrast (WCAG AA), full keyboard use, visible focus, and reduced motion respected.
6. **The plan is remembered.** A student's plan is saved in their browser and is there on the next visit.

## Not in this version

- Real sign-in, passwords, a server or a database.
- An accurate official catalog. Courses are sample data, labeled as such.
- Dark mode.
- Schools other than Kent State.
- Advisor "Insights" and "Messages" pages, and admin CSV import. They appear in the wireframes' sidebars but were never designed in detail.

## What would make this a failure

- **It looks like an official Kent State site.** Every page footer and the sign-in page say it is a student project, not affiliated with or endorsed by Kent State University.
- **It has a fake password form.** Sign-in must not ask for an email and password it does not use.
- **It loses PATHWAY's character** and looks like a generic template.
- **It has dead ends**: a button that does nothing, or a link to an empty page.

## Constraints

- The original source code is on Replit and not on this machine. The rebuild is based on the live landing page and the wireframes doc.
- Node.js is not installed on this Mac. Building with React needs it. **Installing it (`brew install node`) needs Christopher's OK.**
- The finished site must build to plain static files that can be hosted anywhere.

## Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| Standalone rebuild in React and TypeScript | Not connected to real accounts; needs Node installed | **Chosen by Christopher** |
| Redesign the real Replit app in place | Keeps real sign-in and data, but needs the source here and limits the redesign | Not chosen |
| Single-page mockup | Quick, but too many screens and interactions to do well | Dropped |

React was chosen because the original front end uses it, so screens can be moved into the Replit project later.

## The look

Values taken from the live site's own styles.

| Token | Value | Use |
|---|---|---|
| Cream | `#FBF7EE` | Page background |
| Ink | `#15122B` | Main text |
| Muted ink | `#625D83` | Secondary text |
| Indigo | `#200DAF` | Sidebar, primary buttons, links |
| Yellow | `#F6B741` | Active sidebar item, key action buttons, in-progress |
| Blue | `#176EC4` | Eyebrow labels, highlights, planned |
| Coral | `#F9564F` | Problems only: roadblocks, errors, destructive actions |
| Lavender | `#EAE8F1` | Stat tiles, quiet panels |
| Border | `#D7D6E6` | Card and field borders |

- **Fonts:** Space Grotesk for headings, DM Sans for everything else.
- **Cards:** white, 16px corners, 1px border, soft indigo shadow (`0 12px 32px rgba(31,15,143,.08)`).
- **Buttons:** 10px corners, bold labels. Indigo filled is primary, indigo outline is secondary, yellow is for the key planning action on a page.
- **A new green** is added for "completed" and "approved", which the wireframes call for but the palette lacks.

## Design fixes

| # | Problem in the original | Fix |
|---|---|---|
| 1 | Yellow logo on cream is hard to read; tagline is illegible | Redraw the wordmark: indigo on light backgrounds, yellow on indigo. Drop the tiny tagline. |
| 2 | Landing page: empty right half, three competing sign-in buttons, no footer | Add a live preview of a plan beside the headline, cut to two clear actions, add how-it-works steps and a footer. |
| 3 | Course library: red cards on an indigo panel read as errors; carousels hide 85 courses | A searchable, filterable grid of white cards. Category shown as a labeled chip. Red is reserved for problems. |
| 4 | Yellow text on white (the "10%") is low contrast | Yellow is only ever a fill with dark text on it. |
| 5 | Every completed course repeats a long all-caps requirement note | Short category chips ("Kent Core", "Business Core"). |
| 6 | Requirement groups are titled with internal notes | Short names, with the note as a secondary line. One unit (credits) across all groups. |
| 7 | My plan: third card is "Semester 01" with badge "03"; term name shown twice | Semesters are numbered in order and named by term once ("3 · Spring 2027"). |
| 8 | Generate route: overlapping settings, internal IDs in warnings ("official-mktg-25010"), walls of text | Three plain settings, warnings grouped per semester and written with course codes. |
| 9 | "What carries over?" shows the same 10% for every major | Show what changes: credits that carry over, courses that stop counting, and new requirements added. |
| 10 | "Start over" (destructive) sits in the always-visible top bar | Moved into the user menu, still behind a confirmation. |
| 11 | Breadcrumb reads "pathway / pathway"; sidebar note says "Kent GPS" | Real page names; one product name. |
| 12 | Lots of 11px text | 13px minimum for reading text; 12px only for uppercase labels. |
| 13 | Desktop only | Sidebar becomes a slide-out menu on small screens; grids collapse to one column. |

## Screens

### Public
- **Landing.** Logo, "Sign in", "Start your PATHWAY". Headline, short pitch, live plan preview, three how-it-works steps, supported majors, closing call to action, footer.
- **Sign in (demo).** No password. Three choices: continue as a student (resumes the saved plan, or loads a sample student with history), open the advisor workspace as a guest, open the admin workspace as a guest. A note says the plan is saved only in this browser.

### Student
- **Choose your school.** Kent State is the only option, as today.
- **Setup.** Step 1: first name and student type (just starting, or semesters already completed). Step 2: major, from six B.B.A. programs. Step 3 (returning students only): completed courses with term and grade, searchable checklist, "I'll add these later".
- **Overview.** Earned progress, stat tiles, in-progress courses, completed courses, "Where you're going" banner, "What carries over?" major comparison with a confirmed major switch.
- **My plan.** Semester cards in order, course tiles, empty "Add course" slots, move or remove a course, add a semester, route-check warnings, plan completion, "Generate route", "Submit for advisor review", and any advisor feedback.
- **Generate route (pop-up).** Settings, preview, warnings, confirm. Replaces only planned courses in the previewed semesters.
- **Course library.** Search, category filters, grid of course cards, add to the chosen semester, record progress.
- **Course detail.** Description, prerequisites, facts, roadblock warning, add to a semester.
- **Degree requirements.** Progress strip, summary cards per group, full checklist per group.
- **Pop-ups.** Update course status; Start over confirmation.

### Advisor (guest)
- **My advisees.** Stat tiles, search, major and status filters, table of about a dozen fictional students, CSV export. If the student in this browser submitted a plan, it appears here.
- **Roadmap review.** The student's plan read-only beside a feedback thread. Comments can be attached to a course. "Request changes" needs a comment; "Approve roadmap" asks for confirmation. Feedback shows up on the student's My plan.

### Admin (guest)
- **Curriculum catalog.** Course table with search and category filter, slide-in edit panel with validation, edits saved as drafts, "Publish" behind a confirmation. Published changes reach the student screens.
- **Audit log.** List of published changes with CSV export.

Depth goes in this order: student screens first, then advisor, then admin.

## How the planner behaves

- **Earned progress** counts completed credits that apply to the degree, out of 120. An F earns 0 credits.
- **Plan completion** counts completed, in-progress and planned credits that apply.
- **Route check** flags a semester when a prerequisite is not completed or planned earlier, when a course is not offered that term, or when the load is under 12 or over 18 credits.
- **Generate route** takes a course load (part-time 3–11, moderate 12–15, heavy 16–18 credits), how far to plan (next semester, a chosen number, or through graduation) and a starting semester. It fills each semester with eligible required courses without exceeding the load, preferring courses that unlock others. It never touches completed or in-progress courses.
- **Estimated graduation** is the last planned term once the plan covers 120 credits. Before that it is a labeled projection.
- **What carries over** recomputes progress against another major's requirements.
- **Switching major** keeps every course in the plan. Planned courses that no longer count are flagged, not removed. *(my call)*
- **Advisor review** has four states: Not submitted, Needs review, Changes requested, Approved. Editing a plan after approval marks it "changed since approval", so an old approval never covers a new plan. *(my call, following the original's revision check)*
- **New plans start** at the next upcoming term (Spring 2027 as of today). Completed semesters for returning students are placed before it. *(my call)*
- **Admins hide courses rather than delete them**, so a published change can never break a student's saved plan. *(my call)*

## Sample data

- About 85 courses across Kent Core, Business Core, six majors and electives, using Kent State-style course codes, with prerequisites, minimum grades and terms offered.
- Six majors: General Business, Marketing, Accounting, Finance, Business Management, Economics.
- About a dozen clearly fictional advisees.
- If Christopher supplies `expanded-business-catalog.json` from Replit, it replaces the sample catalog.

## How it gets built (my calls)

- **Vite, React and TypeScript**, matching the original front end.
- **Tailwind CSS**, with the color tokens named as in the original so components can be moved back.
- **Hash-based page links**, so the built site works on any static host with no server setup.
- **Browser local storage** for the plan, the advisor review and catalog drafts.
- **Self-hosted fonts and Lucide icons**, so it works offline.
- **Automated tests** for the planner rules above.

## Left to the builder

- Exact layout and spacing of each screen, within the look above.
- Category chip colors, as long as red is not used for a category.
- Whether summer terms can be added.
- Wording of microcopy, in PATHWAY's existing voice.

## How we'll know it works

- Planner tests pass and the site builds with no errors.
- A full walk-through in the browser at phone and desktop widths: new student setup, building a plan by hand, generating a route, switching major, submitting for review, advisor feedback, admin edit and publish.
- No console errors.
