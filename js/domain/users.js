/*
  Users and roles. Every person has one Kent email and one role: student,
  advisor or catalog admin. Students are assigned to an advisor, and advisors
  only see their assigned students. Each change returns { ok, users, audit }
  or { ok: false, message }, so pages can explain refusals.
*/
import { isKentEmail, kentEmailError, normalizeEmail } from './email.js';

export const ROLES = ['student', 'advisor', 'admin'];
export const ROLE_LABELS = { student: 'Student', advisor: 'Advisor', admin: 'Catalog admin' };
export const DEFAULT_ADVISOR = 'jhayes@kent.edu';
export const DEMO_ADMIN = 'akim@kent.edu';
export const USER_NAME_MAX = 60;

const article = (role) => (role === 'advisor' ? 'an' : 'a');
const roleWord = (role) => ROLE_LABELS[role].toLowerCase();

/** The demo student, so the presentation shows a real name instead of "cvullo". */
export const DEMO_STUDENT = 'cvullo@kent.edu';
const KNOWN_NAMES = { [DEMO_STUDENT]: 'Christopher Vullo' };

/** A readable name from an email, for people who sign up themselves: "jdoe12@kent.edu" → "jdoe12". */
export const nameFromEmail = (email) => KNOWN_NAMES[normalizeEmail(email)] ?? normalizeEmail(email).split('@')[0];

/** The people PATHWAY starts with: two advisors, one admin, and the sample students. */
export function seedUsers(sampleStudents = []) {
  const users = {
    [DEFAULT_ADVISOR]: { email: DEFAULT_ADVISOR, name: 'Jordan Hayes', role: 'advisor' },
    'dreyes@kent.edu': { email: 'dreyes@kent.edu', name: 'Dr. Dana Reyes', role: 'advisor' },
    [DEMO_ADMIN]: { email: DEMO_ADMIN, name: 'Alex Kim', role: 'admin' },
  };
  for (const s of sampleStudents) users[s.email] = { email: s.email, name: s.name, role: 'student', advisorEmail: DEFAULT_ADVISOR };
  return users;
}

/** Keeps only well-formed user records (from storage or another tab). */
export function cleanUsers(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const out = {};
  for (const u of Object.values(x)) {
    if (!u || typeof u !== 'object' || !isKentEmail(u.email) || !ROLES.includes(u.role) || typeof u.name !== 'string') continue;
    const email = normalizeEmail(u.email);
    out[email] = { email, name: u.name.trim().slice(0, USER_NAME_MAX) || nameFromEmail(email), role: u.role };
    if (u.role === 'student' && isKentEmail(u.advisorEmail)) out[email].advisorEmail = normalizeEmail(u.advisorEmail);
  }
  return Object.keys(out).length ? out : null;
}

export const advisorOf = (users, studentEmail) => (studentEmail && users[normalizeEmail(studentEmail)]?.advisorEmail) || null;
export const advisors = (users) => Object.values(users).filter((u) => u.role === 'advisor');
export const studentsOf = (users, advisorEmail) => Object.values(users).filter((u) => u.role === 'student' && u.advisorEmail === advisorEmail);

/**
 * Can this email open this workspace? Unknown emails may sign themselves up as
 * students; advisors and admins have to be added by an admin first.
 */
export function signInCheck(users, role, email) {
  const error = kentEmailError(email);
  if (error) return { ok: false, message: error };
  const e = normalizeEmail(email);
  const user = users[e];
  if (user && user.role !== role) {
    return { ok: false, message: `${e} is registered as ${article(user.role)} ${roleWord(user.role)}. Open the ${roleWord(user.role)} workspace, or ask a catalog admin to change your role.` };
  }
  if (!user && role !== 'student') {
    const demo = role === 'advisor' ? DEFAULT_ADVISOR : DEMO_ADMIN;
    return { ok: false, message: `${e} isn’t registered as ${article(role)} ${roleWord(role)}. A catalog admin has to add you first. For the demo, use ${demo}.` };
  }
  return { ok: true, isNew: !user };
}

/** Adds a person. Students get the default advisor unless one is given. */
export function addUser(users, { name, email, role, advisorEmail }) {
  const error = kentEmailError(email);
  if (error) return { ok: false, message: error };
  const e = normalizeEmail(email);
  if (users[e]) return { ok: false, message: `${e} is already ${article(users[e].role)} ${roleWord(users[e].role)}.` };
  if (!ROLES.includes(role)) return { ok: false, message: 'Choose a role.' };
  const clean = String(name ?? '').trim().slice(0, USER_NAME_MAX);
  if (!clean) return { ok: false, message: 'Enter the person’s name.' };
  const user = { email: e, name: clean, role };
  if (role === 'student') {
    const adv = advisorEmail ? normalizeEmail(advisorEmail) : DEFAULT_ADVISOR;
    if (users[adv]?.role !== 'advisor') return { ok: false, message: 'Choose an advisor for this student.' };
    user.advisorEmail = adv;
  }
  return { ok: true, users: { ...users, [e]: user }, audit: { action: 'Added user', target: e, details: `${clean}, ${roleWord(role)}` } };
}

/** Changes someone's role, with the guards that keep the system usable. */
export function changeRole(users, email, role, actorEmail) {
  const e = normalizeEmail(email);
  const user = users[e];
  if (!user) return { ok: false, message: `${e} isn’t a PATHWAY user.` };
  if (!ROLES.includes(role)) return { ok: false, message: 'Choose a role.' };
  if (user.role === role) return { ok: false, message: `${user.name} is already ${article(role)} ${roleWord(role)}.` };
  if (e === normalizeEmail(actorEmail)) return { ok: false, message: 'You can’t change your own role. Ask another catalog admin.' };
  if (user.role === 'admin' && Object.values(users).filter((u) => u.role === 'admin').length === 1) return { ok: false, message: 'PATHWAY needs at least one catalog admin.' };
  const assigned = studentsOf(users, e).length;
  if (user.role === 'advisor' && assigned) return { ok: false, message: `${user.name} still advises ${assigned} student${assigned === 1 ? '' : 's'}. Assign them to another advisor first.` };
  const next = { email: e, name: user.name, role };
  if (role === 'student') {
    const fallback = advisors(users).find((a) => a.email !== e);
    if (!fallback) return { ok: false, message: 'There’s no advisor to assign this student to.' };
    next.advisorEmail = fallback.email;
  }
  return { ok: true, users: { ...users, [e]: next }, audit: { action: 'Changed role', target: e, details: `${user.name}: ${roleWord(user.role)} → ${roleWord(role)}` } };
}

/** Assigns a student to an advisor. */
export function assignAdvisor(users, studentEmail, advisorEmail) {
  const s = users[normalizeEmail(studentEmail)];
  const a = users[normalizeEmail(advisorEmail)];
  if (!s || s.role !== 'student') return { ok: false, message: 'Only students are assigned to advisors.' };
  if (!a || a.role !== 'advisor') return { ok: false, message: 'Choose an advisor.' };
  if (s.advisorEmail === a.email) return { ok: false, message: `${s.name} is already assigned to ${a.name}.` };
  return { ok: true, users: { ...users, [s.email]: { ...s, advisorEmail: a.email } }, audit: { action: 'Assigned advisor', target: s.email, details: `${s.name} → ${a.name}` } };
}

/** Removes someone, unless that would strand students or remove the last admin. */
export function removeUser(users, email, actorEmail) {
  const e = normalizeEmail(email);
  const user = users[e];
  if (!user) return { ok: false, message: `${e} isn’t a PATHWAY user.` };
  if (e === normalizeEmail(actorEmail)) return { ok: false, message: 'You can’t remove yourself.' };
  if (user.role === 'admin' && Object.values(users).filter((u) => u.role === 'admin').length === 1) return { ok: false, message: 'PATHWAY needs at least one catalog admin.' };
  const assigned = studentsOf(users, e).length;
  if (user.role === 'advisor' && assigned) return { ok: false, message: `${user.name} still advises ${assigned} student${assigned === 1 ? '' : 's'}. Assign them to another advisor first.` };
  const next = { ...users };
  delete next[e];
  return { ok: true, users: next, audit: { action: 'Removed user', target: e, details: `${user.name}, ${roleWord(user.role)}` } };
}
