/*
  Everything PATHWAY remembers, saved in this browser under one key.
  Each page creates nothing of its own: it reads `store.getState()`, calls an
  action, and re-renders when `store.subscribe` tells it something changed.
  Other open tabs pick up changes through the browser's storage event.
*/
import {
  addCourse,
  addSemester,
  buildInitialPlan,
  changeMajor,
  defaultTargetSemester,
  moveCourse,
  removeCourse,
  removeSemester,
  semesterFor,
  setStatus,
} from './domain/planOps.js';
import { applyRoute } from './domain/generateRoute.js';
import { diffCourses } from './domain/activity.js';
import { alreadyPlanned, applyProposal, isProposal, isSettled, placeCourse, previewPlan, suggestionsIn } from './domain/suggestions.js';
import { findCourse, minGradeFor, needsRetake } from './domain/progress.js';
import { checkPrereqs } from './domain/prereqs.js';
import { compareTerms, nextTerm, parseTermId, termLabel, upcomingTerm } from './domain/terms.js';
import { cleanGoals, describeGoalChange } from './domain/goals.js';
import { isKentEmail, kentEmailError, normalizeEmail } from './domain/email.js';
import * as people from './domain/users.js';
import { COURSES } from './data/catalog.js';
import { MAJORS, majorById } from './data/majors.js';
import { buildSampleStudent } from './data/sampleStudent.js';
import { ADVISOR_NAME, sampleAdvisees } from './data/advisees.js';

export const STORAGE_KEY = 'pathway:v2';
const VERSION = 4; // 3: demo emails changed; 4: demo names changed. Older saved data opens fresh.
export const ADMIN_NAME = 'Guest admin';
export const MY_ID = 'me';
export const MAX_ACTIVITY = 100;
/** Kent needs a dean's approval above 21 credits in a term, so PATHWAY stops there. */
export const CREDIT_HARD_MAX = 21;
/** How far ahead a plan can go: 16 fall and spring terms (eight years) after the upcoming one. */
export const MAX_FUTURE_TERMS = 16;
export const MESSAGE_MAX = 1000;
export const NOTE_MAX = 600;
export const NAME_MAX = 40;
export { ADVISOR_NAME };

const emptyReview = () => ({ status: 'not-submitted', comments: [] });

/** A review with these open suggestions and requests (none leaves the field out). */
function withProposals(review, proposals) {
  const out = { ...review, proposals };
  if (!proposals.length) delete out.proposals;
  return out;
}

function freshData() {
  return {
    session: null,
    plan: null,
    review: emptyReview(),
    targetSemesterId: null,
    published: {},
    drafts: {},
    audit: [],
    adviseeReviews: {},
    activity: [],
    users: null,
  };
}

/** The catalog with the admin's published changes applied. */
export function buildCatalog(published) {
  const base = COURSES.map((c) => published[c.code] ?? c);
  const added = Object.values(published).filter((c) => !COURSES.some((x) => x.code === c.code));
  return [...base, ...added];
}

function buildAdvisees(reviews) {
  return sampleAdvisees().map((a) => (reviews[a.id] ? { ...a, review: reviews[a.id] } : a));
}

export function reviewIsStale(plan, review) {
  return review.status === 'approved' && review.reviewedRevision !== plan.revision;
}

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const nowIso = () => new Date().toISOString();

// ---------- checking saved data ----------

const isObj = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);
const SEASONS = ['Spring', 'Summer', 'Fall'];
const STATUSES = ['completed', 'in-progress', 'planned'];
const REVIEW_STATUSES = ['not-submitted', 'needs-review', 'changes-requested', 'approved'];

function isPlan(x) {
  if (!isObj(x)) return false;
  if (typeof x.name !== 'string' || typeof x.majorId !== 'string' || typeof x.revision !== 'number') return false;
  if (!MAJORS.some((m) => m.id === x.majorId)) return false;
  if (!Array.isArray(x.semesters) || !Array.isArray(x.records)) return false;
  const semOk = x.semesters.every((s) => isObj(s) && typeof s.id === 'string' && isObj(s.term) && SEASONS.includes(s.term.season) && typeof s.term.year === 'number');
  const recOk = x.records.every((r) => isObj(r) && typeof r.code === 'string' && STATUSES.includes(r.status) && typeof r.semesterId === 'string');
  return semOk && recOk;
}

function isComment(x) {
  return (
    isObj(x) &&
    typeof x.id === 'string' &&
    (x.author === 'student' || x.author === 'advisor') &&
    typeof x.authorName === 'string' &&
    typeof x.text === 'string' &&
    typeof x.at === 'string' &&
    (x.courseCode === undefined || typeof x.courseCode === 'string') &&
    (x.by === undefined || typeof x.by === 'string')
  );
}

const isReview = (x) => isObj(x) && REVIEW_STATUSES.includes(x.status) && Array.isArray(x.comments);
function cleanReview(r) {
  return withProposals({ ...r, comments: r.comments.filter(isComment) }, Array.isArray(r.proposals) ? r.proposals.filter(isProposal) : []);
}

/** Gives every record a semester: recreates one from its id, or drops the record. */
function repairPlan(plan) {
  const semesters = [...plan.semesters];
  const records = plan.records.filter((r) => {
    if (semesters.some((s) => s.id === r.semesterId)) return true;
    const term = parseTermId(r.semesterId);
    if (!term) return false;
    semesters.push({ id: r.semesterId, term });
    return true;
  });
  semesters.sort((a, b) => compareTerms(a.term, b.term));
  const goals = cleanGoals(plan.goals);
  const majorChanges = Array.isArray(plan.majorChanges)
    ? plan.majorChanges.filter((c) => isObj(c) && MAJORS.some((m) => m.id === c.from) && MAJORS.some((m) => m.id === c.to) && typeof c.at === 'string')
    : [];
  const out = { ...plan, semesters, records };
  if (majorChanges.length) out.majorChanges = majorChanges;
  else delete out.majorChanges;
  if (Object.keys(goals).length) out.goals = goals;
  else delete out.goals;
  return out;
}

const isCourse = (x) => isObj(x) && typeof x.code === 'string' && typeof x.title === 'string' && typeof x.credits === 'number' && typeof x.visible === 'boolean';

function courseMap(x) {
  const out = {};
  if (isObj(x)) for (const [k, v] of Object.entries(x)) if (isCourse(v)) out[k] = v;
  return out;
}

function reviewMap(x) {
  const out = {};
  if (isObj(x)) for (const [k, v] of Object.entries(x)) if (isReview(v)) out[k] = cleanReview(v);
  return out;
}

const isChange = (x) => isObj(x) && typeof x.code === 'string' && typeof x.term === 'string';

function isActivity(x) {
  return (
    isObj(x) &&
    typeof x.id === 'string' &&
    typeof x.at === 'string' &&
    ['manual', 'route', 'suggestion', 'request'].includes(x.via) &&
    [undefined, 'courses', 'message', 'submitted', 'goals', 'request', 'declined'].includes(x.kind) &&
    (x.message === undefined || typeof x.message === 'string') &&
    typeof x.read === 'boolean' &&
    Array.isArray(x.added) &&
    Array.isArray(x.dropped) &&
    x.added.every(isChange) &&
    x.dropped.every(isChange)
  );
}

const isAudit = (a) => isObj(a) && ['id', 'at', 'actor', 'action', 'target', 'details'].every((k) => typeof a[k] === 'string') && !Number.isNaN(Date.parse(a.at));

const ROLES = ['student', 'advisor', 'admin'];

/** A sign-in is a role plus a Kent email. Anything else counts as signed out. */
function cleanSession(x) {
  if (!isObj(x) || !ROLES.includes(x.role) || !isKentEmail(x.email)) return null;
  return { role: x.role, email: normalizeEmail(x.email) };
}

/** Keeps only the parts of saved data that look right. Anything else starts fresh. */
function sanitize(raw) {
  const fresh = freshData();
  if (!isObj(raw)) return fresh;
  const plan = isPlan(raw.plan) ? repairPlan(raw.plan) : null;
  const target =
    plan && typeof raw.targetSemesterId === 'string' && plan.semesters.some((s) => s.id === raw.targetSemesterId)
      ? raw.targetSemesterId
      : plan
        ? defaultTargetSemester(plan, new Date())
        : null;
  return {
    session: cleanSession(raw.session),
    plan,
    review: plan && isReview(raw.review) ? cleanReview(raw.review) : emptyReview(),
    targetSemesterId: target,
    published: courseMap(raw.published),
    drafts: courseMap(raw.drafts),
    audit: Array.isArray(raw.audit) ? raw.audit.filter(isAudit) : [],
    adviseeReviews: reviewMap(raw.adviseeReviews),
    activity: plan && Array.isArray(raw.activity) ? raw.activity.filter(isActivity).slice(0, MAX_ACTIVITY) : [],
    users: people.cleanUsers(raw.users),
  };
}

/** Reads the saved state. Unreadable, older or missing data gives a fresh start. */
function readSaved(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!isObj(parsed) || parsed.version !== VERSION) return null;
    return sanitize(parsed.state);
  } catch {
    return null;
  }
}

/** localStorage, wrapped so a blocked or full storage never breaks the site. */
export function browserStorage() {
  return {
    getItem: (k) => {
      try {
        return window.localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    setItem: (k, v) => {
      try {
        window.localStorage.setItem(k, v);
      } catch {
        /* Storage full or blocked: keep working for this visit. */
      }
    },
  };
}

/** sessionStorage (one per browser tab), wrapped the same way. */
export function tabSessionStorage() {
  return {
    getItem: (k) => {
      try {
        return window.sessionStorage.getItem(k);
      } catch {
        return null;
      }
    },
    setItem: (k, v) => {
      try {
        window.sessionStorage.setItem(k, v);
      } catch {
        /* ignore */
      }
    },
  };
}

/** An in-memory stand-in for localStorage, for tests. */
export function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
  };
}

function logActivity(list, what, at) {
  const entry = { id: uid(), at, ...what, added: [], dropped: [], via: 'manual', read: false };
  return [entry, ...list].slice(0, MAX_ACTIVITY);
}

function describeChange(before, after) {
  if (!before) return { action: 'Added course', details: `${after.title}, ${after.credits} credits` };
  if (before.visible && !after.visible) return { action: 'Hid course', details: `${after.title} is hidden from students` };
  if (!before.visible && after.visible) return { action: 'Showed course', details: `${after.title} is visible to students again` };
  const changed = [];
  if (before.title !== after.title) changed.push(`title to “${after.title}”`);
  if (before.credits !== after.credits) changed.push(`credits from ${before.credits} to ${after.credits}`);
  const standingBefore = before.prereq?.standing ?? null;
  const standingAfter = after.prereq?.standing ?? null;
  if (standingBefore !== standingAfter) changed.push(`class standing to ${standingAfter ?? 'none'}`);
  const rest = (c) => JSON.stringify({ ...(c.prereq ?? {}), standing: undefined });
  if (rest(before) !== rest(after)) changed.push('prerequisites');
  if ((before.kcore ?? '') !== (after.kcore ?? '')) changed.push(`Kent Core category to ${after.kcore ?? 'none'}`);
  return { action: 'Updated course', details: changed.length ? `Changed ${changed.join(', ')}` : 'No visible changes' };
}

const PERSISTED = ['session', 'plan', 'review', 'targetSemesterId', 'published', 'drafts', 'audit', 'adviseeReviews', 'activity', 'users'];
/** Everything another tab may change. Sign-in and the add-to semester stay with each tab. */
const SHARED = ['plan', 'review', 'published', 'drafts', 'audit', 'adviseeReviews', 'activity', 'users'];
const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj[k]]));

const TAB_KEY = 'pathway:tab-session';

/**
 * storage keeps the shared data; tabStorage keeps who is signed in, per tab,
 * so a student tab and an advisor tab can stay open side by side. A new tab
 * starts with the role used most recently.
 */
export function createStore(storage = memoryStorage(), tabStorage = memoryStorage()) {
  let data = readSaved(storage.getItem(STORAGE_KEY)) ?? freshData();
  const tabRaw = tabStorage.getItem(TAB_KEY);
  if (tabRaw === 'none') data = { ...data, session: null };
  else if (tabRaw) {
    let tabSession = null;
    try {
      tabSession = cleanSession(JSON.parse(tabRaw));
    } catch {
      tabSession = null;
    }
    data = { ...data, session: tabSession };
  }
  let state = withDerived(data);
  const listeners = new Set();

  function withDerived(d, prev) {
    return {
      ...d,
      catalog: prev && prev.published === d.published ? prev.catalog : buildCatalog(d.published),
      advisees: prev && prev.adviseeReviews === d.adviseeReviews ? prev.advisees : buildAdvisees(d.adviseeReviews),
      users: d.users ?? (prev && !prev.usersSaved ? prev.users : people.seedUsers(sampleAdvisees())),
      usersSaved: Boolean(d.users),
    };
  }

  function save() {
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, state: pick(data, PERSISTED) }));
  }

  function set(patch, { persist = true } = {}) {
    const next = typeof patch === 'function' ? patch(state) : patch;
    if (!next || Object.keys(next).length === 0) return;
    if ('session' in next) tabStorage.setItem(TAB_KEY, next.session ? JSON.stringify(next.session) : 'none');
    data = { ...data, ...pick(next, Object.keys(next).filter((k) => PERSISTED.includes(k))) };
    state = withDerived(data, state);
    if (persist) save();
    for (const fn of [...listeners]) fn(state);
  }

  /** Drops suggestions and requests the plan has already caught up with. */
  const withoutSettled = (review, plan) => {
    const all = review.proposals ?? [];
    const open = all.filter((p) => !isSettled(p, plan, majorById(plan.majorId), state.catalog));
    return open.length === all.length ? review : withProposals(review, open);
  };

  const updatePlan = (fn, via = 'manual') =>
    set((s) => {
      if (!s.plan) return null;
      const plan = fn(s.plan);
      if (plan === s.plan) return null;
      const target = s.targetSemesterId && plan.semesters.some((x) => x.id === s.targetSemesterId) ? s.targetSemesterId : defaultTargetSemester(plan, new Date());
      // Every add or drop is logged so the student's advisor is notified.
      const { added, dropped } = diffCourses(s.plan, plan);
      const patch = { plan, targetSemesterId: target, review: withoutSettled(s.review, plan) };
      if (added.length === 0 && dropped.length === 0) return patch;
      // The advisor already knows about a class they added themselves.
      const entry = { id: uid(), at: nowIso(), kind: 'courses', added, dropped, via, read: via === 'request' };
      return { ...patch, activity: [entry, ...s.activity].slice(0, MAX_ACTIVITY) };
    });

  const updateReview = (adviseeId, fn) => {
    if (adviseeId === MY_ID) {
      if (state.plan) set((s) => ({ review: fn(s.review) }));
      return;
    }
    const current = state.advisees.find((a) => a.id === adviseeId);
    if (current) set({ adviseeReviews: { ...state.adviseeReviews, [adviseeId]: fn(current.review) } });
  };

  const reviewOf = (adviseeId) => (adviseeId === MY_ID ? (state.plan ? state.review : null) : state.advisees.find((a) => a.id === adviseeId)?.review);
  const revisionOf = (adviseeId) => (adviseeId === MY_ID ? state.plan?.revision : state.advisees.find((a) => a.id === adviseeId)?.plan.revision);

  const ok = { ok: true };

  /** Applies a users change made by an admin, and records it in the audit log. */
  function applyUsers(result) {
    if (state.session?.role !== 'admin') return { ok: false, message: 'Only catalog admins can manage users.' };
    if (!result.ok) return result;
    const entry = { id: uid(), at: nowIso(), actor: currentUserName(state, ADMIN_NAME), ...result.audit };
    set({ users: result.users, audit: [entry, ...state.audit] });
    return { ok: true };
  }
  const fail = (message) => ({ ok: false, message });
  const creditsIn = (plan, semesterId, except) =>
    plan.records.filter((r) => r.semesterId === semesterId && r.code !== except).reduce((n, r) => n + findCourse(state.catalog, r.code).credits, 0);

  /** Why a course can't go into a semester, or null when it can. */
  function placementError(plan, code, semesterId) {
    const course = state.catalog.find((c) => c.code === code);
    if (!course) return `${code} isn’t in the catalog.`;
    const existing = plan.records.find((r) => r.code === code);
    if (!course.visible && !existing) return `${code} is no longer offered, so it can’t be added.`;
    const sem = plan.semesters.find((x) => x.id === semesterId);
    if (!sem) return 'That semester isn’t in your plan. Add it in My plan first.';
    if (compareTerms(sem.term, upcomingTerm(new Date())) < 0) return `${termLabel(sem.term)} has already started or ended, so new courses can’t be planned there.`;
    const total = creditsIn(plan, semesterId, code) + course.credits;
    if (total > CREDIT_HARD_MAX)
      return `That would put ${termLabel(sem.term)} at ${total} credits. Kent needs a dean’s approval above ${CREDIT_HARD_MAX}, so PATHWAY stops there. Move a course to another semester first.`;
    return null;
  }

  /**
   * Why a new course can't be added yet because a course it requires is missing, or null.
   * A prerequisite counts when it's completed with the right grade, or in progress or planned
   * in an earlier semester. Class standing, major and GPA rules stay as warnings only.
   */
  function prereqError(plan, code, semesterId) {
    const course = state.catalog.find((c) => c.code === code);
    if (!course?.prereq?.courses?.length || plan.records.some((r) => r.code === code)) return null;
    const { missing } = checkPrereqs({ prereq: { courses: course.prereq.courses } }, plan, semesterId, state.catalog);
    if (!missing.length) return null;
    const sem = plan.semesters.find((x) => x.id === semesterId);
    return `${code} needs ${missing.join(' and ')} first. Plan it in a semester before ${termLabel(sem.term)}, or record it as completed, then add ${code}.`;
  }

  /** The last term a plan may reach. */
  function lastTerm() {
    let limit = upcomingTerm(new Date());
    for (let i = 0; i < MAX_FUTURE_TERMS; i++) limit = nextTerm(limit);
    return limit;
  }

  /** A student's plan, when the signed-in advisor is the one assigned to them. */
  function adviseePlan(adviseeId) {
    if (state.session?.role !== 'advisor') return null;
    if (adviseeId === MY_ID) return myStudentIsAssigned(state) ? state.plan : null;
    const a = state.advisees.find((x) => x.id === adviseeId);
    return a && state.users?.[a.email]?.advisorEmail === state.session.email ? a.plan : null;
  }

  /** Why a suggested or requested class can't go in: { message, prereq } or null. The semester may be one the plan doesn't have yet. */
  function addProblem(plan, { code, semesterId }) {
    const term = parseTermId(semesterId ?? '');
    const roomy = term && compareTerms(term, lastTerm()) <= 0 ? semesterFor(plan, term).plan : plan;
    if (alreadyPlanned(plan, code, majorById(plan.majorId), state.catalog)) return { message: `${code} is already in the plan.` };
    const placement = placementError(roomy, code, semesterId);
    if (placement) return { message: placement };
    const prereq = prereqError(roomy, code, semesterId);
    return prereq ? { message: prereq, prereq: true } : null;
  }

  const findProposal = (review, id, from) => (review?.proposals ?? []).find((p) => p.id === id && p.from === from);
  const withoutProposal = (review, id) => withProposals(review, (review.proposals ?? []).filter((p) => p.id !== id));
  const changeText = (p) => `${p.type} ${p.code} ${p.type === 'add' ? 'to' : 'from'} ${termLabel(parseTermId(p.semesterId))}`;

  /** Who is signed in, saved with a comment so only they can delete it. */
  const signature = () => (state.session?.email ? { by: state.session.email } : {});
  const studentComment = (text) => ({ id: uid(), author: 'student', authorName: state.plan.name, ...signature(), text, at: nowIso() });

  return {
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** Applies data another tab saved, keeping this tab's sign-in. Returns true when something changed. */
    receive(raw) {
      const incoming = readSaved(raw);
      if (!incoming) return false;
      const shared = pick(incoming, SHARED);
      // Skipping identical data stops two open tabs from writing back and forth forever.
      if (JSON.stringify(shared) === JSON.stringify(pick(data, SHARED))) return false;
      const plan = shared.plan;
      const target =
        plan && state.targetSemesterId && plan.semesters.some((x) => x.id === state.targetSemesterId)
          ? state.targetSemesterId
          : plan
            ? defaultTargetSemester(plan, new Date())
            : null;
      set({ ...shared, targetSemesterId: target }, { persist: false });
      return true;
    },

    /** Signs this tab in as a role with a Kent email. Returns { ok, message }. */
    signIn(role, email) {
      if (!ROLES.includes(role)) return fail('Choose a workspace.');
      const check = people.signInCheck(state.users, role, email);
      if (!check.ok) return fail(check.message);
      const e = normalizeEmail(email);
      // A new student signs themselves up, with the default advisor.
      const patch = { session: { role, email: e } };
      if (check.isNew) patch.users = { ...state.users, [e]: { email: e, name: people.nameFromEmail(e), role: 'student', advisorEmail: people.DEFAULT_ADVISOR } };
      set(patch);
      return ok;
    },
    signOut: () => set({ session: null }),

    completeSetup(input) {
      const name = String(input?.name ?? '').trim();
      if (!name) return fail('Enter your first name.');
      if (name.length > NAME_MAX) return fail(`Keep your name under ${NAME_MAX} characters.`);
      if (!MAJORS.some((m) => m.id === input.majorId)) return fail('Choose one of the six majors.');
      const completed = (input.completed ?? []).filter((c) => state.catalog.some((x) => x.code === c.code));
      const plan = { ...buildInitialPlan({ ...input, name, completed }, new Date()), ...(state.session?.email ? { email: state.session.email } : {}) };
      const patch = { plan, review: emptyReview(), targetSemesterId: defaultTargetSemester(plan, new Date()), activity: [] };
      // The student's user record takes the name they entered.
      const me = state.session?.email && state.users[state.session.email];
      if (me && me.role === 'student') patch.users = { ...state.users, [me.email]: { ...me, name } };
      set(patch);
      return ok;
    },
    loadSampleStudent() {
      const plan = { ...buildSampleStudent(new Date()), ...(state.session?.email ? { email: state.session.email } : {}) };
      set({ plan, review: emptyReview(), targetSemesterId: defaultTargetSemester(plan, new Date()), activity: [] });
    },
    startOver: () => set({ plan: null, review: emptyReview(), targetSemesterId: null, activity: [] }),
    /** Clears everything this browser saved, sign-in included. */
    clearAll: () => set({ ...freshData() }),
    markActivityRead: () => set((s) => (s.activity.some((a) => !a.read) ? { activity: s.activity.map((a) => (a.read ? a : { ...a, read: true })) } : null)),

    /** Adds a course to a semester. Returns { ok, message } so the page can explain a refusal. */
    addCourse(code, semesterId) {
      if (!state.plan) return fail('Set up your plan first.');
      const error = placementError(state.plan, code, semesterId);
      if (error) return fail(error);
      // The advisor can waive a prerequisite, so the page offers to ask them.
      const missing = prereqError(state.plan, code, semesterId);
      if (missing) return { ...fail(missing), canAsk: true };
      updatePlan((p) => {
        const rec = p.records.find((r) => r.code === code);
        // A failed course (or one under the major's minimum grade) is planned again as a retake.
        if (rec && needsRetake(rec, minGradeFor(majorById(p.majorId), code, state.catalog))) return setStatus(p, code, { status: 'planned', semesterId }, new Date());
        return addCourse(p, code, semesterId);
      });
      return ok;
    },
    moveCourse(code, semesterId) {
      if (!state.plan) return fail('Set up your plan first.');
      const error = placementError(state.plan, code, semesterId);
      if (error) return fail(error);
      updatePlan((p) => moveCourse(p, code, semesterId));
      return ok;
    },
    removeCourse: (code) => updatePlan((p) => removeCourse(p, code)),
    setStatus(code, update) {
      if (!state.plan) return fail('Set up your plan first.');
      if (!state.catalog.some((c) => c.code === code)) return fail(`${code} isn’t in the catalog.`);
      if (update.status === 'planned') {
        const error = placementError(state.plan, code, update.semesterId);
        if (error) return fail(error);
      }
      updatePlan((p) => setStatus(p, code, update, new Date()));
      return ok;
    },
    addSemester(includeSummer = false) {
      if (!state.plan) return fail('Set up your plan first.');
      const limit = lastTerm();
      const last = state.plan.semesters.at(-1)?.term;
      if (last && compareTerms(nextTerm(last, includeSummer), limit) > 0) return fail(`Plans can go up to ${termLabel(limit)}, eight years ahead. Remove empty semesters at the end if you need room.`);
      updatePlan((p) => addSemester(p, includeSummer, new Date()));
      return ok;
    },
    removeSemester: (semesterId) => updatePlan((p) => removeSemester(p, semesterId)),
    /** Switching majors is remembered, so advisors can see common major changes. */
    changeMajor: (majorId) =>
      updatePlan((p) => {
        const next = changeMajor(p, majorId);
        if (next === p) return p;
        return { ...next, majorChanges: [...(p.majorChanges ?? []), { from: p.majorId, to: majorId, at: nowIso() }] };
      }),
    /** Saves the student's goals (target graduation term, minor) and tells the advisor what changed. */
    setGoals(goals) {
      if (!state.plan) return;
      const before = state.plan.goals ?? {};
      const after = cleanGoals(goals);
      const change = describeGoalChange(before, after);
      if (!change) return;
      const plan = { ...state.plan };
      if (Object.keys(after).length) plan.goals = after;
      else delete plan.goals;
      set((s) => ({ plan, activity: logActivity(s.activity, { kind: 'goals', message: change }, nowIso()) }));
    },
    applyRoute: (proposal) => updatePlan((p) => applyRoute(p, proposal), 'route'),
    setTargetSemester: (semesterId) => set({ targetSemesterId: semesterId }),

    submitForReview(note) {
      if (!state.plan) return;
      const text = note?.trim().slice(0, NOTE_MAX);
      const at = nowIso();
      set((s) => ({
        review: { ...s.review, status: 'needs-review', submittedAt: at, comments: text ? [...s.review.comments, { ...studentComment(text), at }] : s.review.comments },
        activity: logActivity(s.activity, { kind: 'submitted', ...(text ? { message: text } : {}) }, at),
      }));
    },
    addStudentComment(text) {
      const t = text?.trim().slice(0, MESSAGE_MAX);
      if (!state.plan || !t) return;
      const comment = studentComment(t);
      set((s) => ({
        review: { ...s.review, comments: [...s.review.comments, comment] },
        activity: logActivity(s.activity, { kind: 'message', message: t }, comment.at),
      }));
    },
    addComment(adviseeId, text, courseCode) {
      const t = text?.trim().slice(0, MESSAGE_MAX);
      if (!t) return;
      const comment = { id: uid(), author: 'advisor', authorName: currentUserName(state, ADVISOR_NAME), ...signature(), text: t, at: nowIso(), ...(courseCode ? { courseCode } : {}) };
      updateReview(adviseeId, (r) => ({ ...r, comments: [...r.comments, comment] }));
    },
    /** Deletes a comment you wrote. Nobody can delete someone else's. */
    deleteComment(adviseeId, id) {
      const allowed = state.session?.role === 'student' ? adviseeId === MY_ID : adviseePlan(adviseeId);
      const c = allowed && reviewOf(adviseeId)?.comments.find((x) => x.id === id);
      if (!c) return fail('That comment is no longer there.');
      if (!isMyComment(state, c)) return fail('You can only delete comments you wrote.');
      updateReview(adviseeId, (r) => ({ ...r, comments: r.comments.filter((x) => x.id !== id) }));
      // The advisor's notifications quote the student's messages, so the words go from there too.
      if (c.author === 'student') {
        const quoted = (a) => a.at === c.at && a.message === c.text;
        set((s) => ({
          activity: s.activity
            .filter((a) => !(a.kind === 'message' && quoted(a)))
            .map((a) => {
              if (a.kind !== 'submitted' || !quoted(a)) return a;
              const { message, ...rest } = a;
              return rest;
            }),
        }));
      }
      return ok;
    },
    decide(adviseeId, decision) {
      const review = reviewOf(adviseeId);
      if (!review) return;
      if (decision === 'changes-requested') {
        const since = review.submittedAt ?? '';
        if (!review.comments.some((c) => c.author === 'advisor' && c.at >= since)) throw new Error('Add a comment that explains the change before requesting changes.');
      }
      const revision = revisionOf(adviseeId);
      updateReview(adviseeId, (r) => ({ ...r, status: decision, reviewedRevision: revision }));
    },

    // ----- class changes that wait for an okay (see domain/suggestions.js) -----

    /** The advisor suggests adding or dropping a class. The plan doesn't change until the student accepts. */
    suggestChange(adviseeId, { type, code, semesterId, waive = false, note }) {
      const plan = adviseePlan(adviseeId);
      if (!plan) return fail('Only the student’s advisor can suggest changes.');
      const review = reviewOf(adviseeId);
      const open = review.proposals ?? [];
      if (open.some((p) => p.code === code && p.from === 'advisor')) return fail(`You’ve already suggested a change to ${code}.`);
      if (open.some((p) => p.code === code && p.type === type)) return fail(`The student already asked for ${code}. Answer their request instead.`);
      let waived = false;
      let where = semesterId;
      if (type === 'drop') {
        const rec = plan.records.find((r) => r.code === code);
        if (rec?.status !== 'planned') return fail(`${code} isn’t a planned class, so it can’t be dropped here.`);
        where = rec.semesterId;
      } else {
        if (alreadyPlanned(plan, code, majorById(plan.majorId), state.catalog)) return fail(`${code} is already in the plan.`);
        const problem = addProblem(previewPlan(plan, suggestionsIn(review), majorById(plan.majorId), state.catalog), { code, semesterId });
        if (problem && !problem.prereq) return fail(problem.message);
        if (problem && !waive) return { ...fail(problem.message), needsWaiver: true };
        waived = Boolean(problem);
      }
      const why = note?.trim().slice(0, NOTE_MAX);
      const proposal = { id: uid(), type, code, semesterId: where, from: 'advisor', byName: currentUserName(state, ADVISOR_NAME), at: nowIso(), ...(why ? { note: why } : {}), ...(waived ? { waive: true } : {}) };
      updateReview(adviseeId, (r) => withProposals(r, [...(r.proposals ?? []), proposal]));
      return ok;
    },

    /** Takes back your own suggestion (advisor) or request (student). */
    withdrawProposal(adviseeId, id) {
      const from = state.session?.role;
      if (from === 'advisor' ? !adviseePlan(adviseeId) : adviseeId !== MY_ID) return;
      if (findProposal(reviewOf(adviseeId), id, from)) updateReview(adviseeId, (r) => withoutProposal(r, id));
    },

    /** The student accepts suggestions. Drops go first, and a class waits for a prerequisite accepted with it. */
    acceptSuggestions(ids) {
      if (state.session?.role !== 'student' || !state.plan) return { ...fail('Only the student can accept suggestions.'), accepted: 0 };
      const chosen = ids.map((id) => findProposal(state.review, id, 'advisor')).filter(Boolean);
      if (!chosen.length) return { ...fail('That suggestion is no longer open.'), accepted: 0 };
      let waiting = [...chosen.filter((p) => p.type === 'drop'), ...chosen.filter((p) => p.type === 'add')];
      let plan = state.plan;
      let message;
      let progress = true;
      while (progress && waiting.length) {
        const left = [];
        for (const p of waiting) {
          const problem = p.type === 'add' ? addProblem(plan, p) : null;
          if (problem && !(problem.prereq && p.waive)) {
            message = problem.message;
            left.push(p);
          } else plan = applyProposal(plan, p, majorById(plan.majorId), state.catalog);
        }
        progress = left.length < waiting.length;
        waiting = left;
      }
      updatePlan(() => plan, 'suggestion');
      const accepted = chosen.length - waiting.length;
      return waiting.length ? { ...fail(message), accepted } : { ok: true, accepted };
    },

    /** The student turns a suggestion down; their advisor is told. */
    declineSuggestion(id) {
      const p = state.session?.role === 'student' && findProposal(state.review, id, 'advisor');
      if (p) set((s) => ({ review: withoutProposal(s.review, id), activity: logActivity(s.activity, { kind: 'declined', message: changeText(p) }, nowIso()) }));
    },

    /** The student asks their advisor to add a class, usually one PATHWAY won't let them add. */
    askAdvisor(code, semesterId, note) {
      if (state.session?.role !== 'student' || !state.plan) return fail('Only students can ask for a class.');
      const open = (state.review.proposals ?? []).find((p) => p.code === code && p.type === 'add');
      if (open) return fail(open.from === 'student' ? `You’ve already asked for ${code}.` : `Your advisor already suggested ${code}. Accept it in My plan.`);
      const problem = addProblem(state.plan, { code, semesterId });
      if (problem && !problem.prereq) return fail(problem.message);
      const text = note?.trim().slice(0, NOTE_MAX);
      const at = nowIso();
      const p = { id: uid(), type: 'add', code, semesterId, from: 'student', byName: state.plan.name, at, ...(text ? { note: text } : {}) };
      set((s) => ({
        review: withProposals(s.review, [...(s.review.proposals ?? []), p]),
        activity: logActivity(s.activity, { kind: 'request', message: `${code} to ${termLabel(parseTermId(semesterId))}` }, at),
      }));
      return ok;
    },

    /** The advisor answers a request. The student asked for it, so adding it goes straight into the plan. */
    answerRequest(adviseeId, id, add, reason) {
      const plan = adviseePlan(adviseeId);
      const p = plan && adviseeId === MY_ID && findProposal(state.review, id, 'student');
      if (!p) return fail('That request is no longer open.');
      const when = termLabel(parseTermId(p.semesterId));
      const why = reason?.trim().slice(0, MESSAGE_MAX);
      if (add) {
        const problem = addProblem(plan, p);
        if (problem && !problem.prereq) return fail(problem.message);
        const wasCurrent = state.review.status === 'approved' && !reviewIsStale(plan, state.review);
        updatePlan((x) => placeCourse(x, { ...p, waive: Boolean(problem) }, majorById(x.majorId), state.catalog), 'request');
        // Their own change doesn't undo an approval they already gave.
        if (wasCurrent) set((s) => ({ review: { ...s.review, reviewedRevision: s.plan.revision } }));
      } else set((s) => ({ review: withoutProposal(s.review, id) }));
      const text = add ? `I added ${p.code} to ${when}, as you asked.` : `I didn’t add ${p.code} to ${when}.`;
      this.addComment(adviseeId, why ? `${text} ${why}` : text, p.code);
      return ok;
    },

    // ----- users and roles (catalog admins only) -----
    addUser: (input) => applyUsers(people.addUser(state.users, input)),
    changeRole: (email, role) => applyUsers(people.changeRole(state.users, email, role, state.session?.email)),
    assignAdvisor: (studentEmail, advisorEmail) => applyUsers(people.assignAdvisor(state.users, studentEmail, advisorEmail)),
    removeUser: (email) => applyUsers(people.removeUser(state.users, email, state.session?.email)),

    /** Saves courses checked by the CSV importer as drafts. Returns { ok, count }. */
    importDrafts(courses) {
      if (state.session?.role !== 'admin') return fail('Only catalog admins can import courses.');
      const clean = courses.filter((c) => isCourse(c) && /^[A-Z]{2,4} \d{5}$/.test(c.code) && Number.isInteger(c.credits) && c.credits >= 1 && c.credits <= 6 && c.title.trim());
      if (!clean.length) return fail('There are no valid courses to import.');
      set((s) => ({ drafts: { ...s.drafts, ...Object.fromEntries(clean.map((c) => [c.code, c])) } }));
      return { ok: true, count: clean.length };
    },

    /** Saves a catalog draft. The editor checks the details first; this refuses anything malformed. */
    saveDraft(course) {
      if (!isCourse(course) || !/^[A-Z]{2,4} \d{5}$/.test(course.code) || !course.title.trim() || !Number.isInteger(course.credits) || course.credits < 1 || course.credits > 6) return fail('That course has missing or invalid details.');
      set((s) => ({ drafts: { ...s.drafts, [course.code]: course } }));
      return ok;
    },
    discardDraft: (code) =>
      set((s) => {
        const drafts = { ...s.drafts };
        delete drafts[code];
        return { drafts };
      }),
    publishDrafts() {
      const entries = Object.values(state.drafts);
      if (entries.length === 0) return;
      const at = nowIso();
      const newEntries = entries.map((c) => ({ id: uid(), at, actor: currentUserName(state, ADMIN_NAME), target: c.code, ...describeChange(state.catalog.find((x) => x.code === c.code), c) }));
      set({ published: { ...state.published, ...state.drafts }, drafts: {}, audit: [...newEntries, ...state.audit] });
    },
  };
}

/** The store every page shares, saved in this browser and kept in step with other open tabs. */
export const store = typeof window !== 'undefined' ? createStore(browserStorage(), tabSessionStorage()) : createStore();

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) store.receive(e.newValue);
  });
}

export const majorOf = (state) => majorById(state.plan?.majorId ?? MAJORS[0].id);
export const visibleCatalog = (state) => state.catalog.filter((c) => c.visible);
/** The signed-in person's name from Users & Roles, or a fallback. */
export function currentUserName(state, fallback) {
  return (state.session?.email && state.users?.[state.session.email]?.name) || fallback;
}

/** Did the signed-in person write this comment? Ones saved without an email go by role and name. */
export function isMyComment(state, comment) {
  const me = state.session;
  if (!me || comment.author !== me.role) return false;
  if (comment.by) return comment.by === me.email;
  return me.role === 'student' ? !state.plan?.email || state.plan.email === me.email : comment.authorName === currentUserName(state, ADVISOR_NAME);
}

/** The advisor assigned to this browser's student. */
export function myAdvisor(state) {
  const email = people.advisorOf(state.users ?? {}, state.plan?.email) ?? people.DEFAULT_ADVISOR;
  return state.users?.[email] ?? { email, name: ADVISOR_NAME };
}

/** Is this browser's student assigned to the signed-in advisor? */
export function myStudentIsAssigned(state) {
  return Boolean(state.plan) && myAdvisor(state).email === state.session?.email;
}

export const syncFromStorage = (s, raw) => s.receive(raw);
