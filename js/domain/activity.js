import { termLabel } from './terms.js';
import { plural } from '../lib/format.js';
const active = (r) => r?.status === 'planned' || r?.status === 'in-progress';
function termOf(plan, semesterId) {
  const s = plan.semesters.find((x) => x.id === semesterId);
  return s ? termLabel(s.term) : 'an unknown term';
}
/** Courses a change added to the student's schedule or dropped from it. Moves and grades don't count. */
export function diffCourses(before, after) {
  const was = new Map(before.records.map((r) => [r.code, r]));
  const now = new Map(after.records.map((r) => [r.code, r]));
  const added = [];
  const dropped = [];
  for (const r of after.records) {
    const prev = was.get(r.code);
    if (active(r) && (!prev || prev.status === 'completed'))
      added.push({ code: r.code, term: termOf(after, r.semesterId) });
  }
  for (const r of before.records) {
    if (active(r) && !now.has(r.code))
      dropped.push({ code: r.code, term: termOf(before, r.semesterId) });
  }
  return { added, dropped };
}
function list(changes, word) {
  if (changes.length === 1)
    return `${changes[0].code} ${word} ${changes[0].term}`;
  return plural(changes.length, 'course');
}
const QUOTE_MAX = 80;
function quote(text) {
  const flat = text.replace(/\s+/g, ' ').trim();
  return `“${flat.length > QUOTE_MAX ? `${flat.slice(0, QUOTE_MAX - 1).trimEnd()}…` : flat}”`;
}
/** One-line summary for a notification. */
export function describeActivity(entry, studentName) {
  if (entry.kind === 'message')
    return `${studentName} sent you a message: ${quote(entry.message ?? '')}`;
  if (entry.kind === 'goals')
    return `${studentName} updated their goals: ${entry.message ?? ''}`;
  if (entry.kind === 'submitted')
    return entry.message ? `${studentName} submitted their plan for review with a note: ${quote(entry.message)}` : `${studentName} submitted their plan for review`;
  if (entry.kind === 'request')
    return `${studentName} asked you to add ${entry.message ?? 'a class'}`;
  if (entry.kind === 'declined')
    return `${studentName} declined your suggestion to ${entry.message ?? 'change their plan'}`;
  const { added, dropped } = entry;
  if (entry.via === 'suggestion') {
    const parts = [added.length ? `added ${list(added, 'to')}` : '', dropped.length ? `dropped ${list(dropped, 'from')}` : ''].filter(Boolean);
    return `${studentName} accepted your ${added.length + dropped.length > 1 ? 'suggestions' : 'suggestion'} and ${parts.join(' and ')}`;
  }
  if (entry.via === 'request')
    return `You added ${list(added, 'to')} at ${studentName}’s request`;
  if (entry.via === 'route') {
    const parts = [added.length ? `added ${plural(added.length, 'course')}` : '', dropped.length ? `dropped ${plural(dropped.length, 'course')}` : ''].filter(Boolean);
    return `${studentName} generated a route: ${parts.join(' and ')}`;
  }
  if (added.length && dropped.length)
    return `${studentName} added ${list(added, 'to')} and dropped ${list(dropped, 'from')}`;
  if (added.length)
    return `${studentName} added ${list(added, 'to')}`;
  return `${studentName} dropped ${list(dropped, 'from')}`;
}
