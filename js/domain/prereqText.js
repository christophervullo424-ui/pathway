import { GRADES } from './grades.js';
/** "ACCT 23020 (C), BA 24056 or ECON 22060": commas join requirements, "or" joins alternatives. */
export function formatPrereqText(prereqs) {
  return prereqs.map((group) => group.map((i) => (i.minGrade ? `${i.code} (${i.minGrade})` : i.code)).join(' or ')).join(', ');
}
const ITEM = /^([A-Za-z]{2,4})\s*(\d{5})(?:\s*\(\s*([A-Za-z][+-]?)\s*\))?$/;
export function parsePrereqText(text, known, self) {
  const trimmed = text.trim();
  if (!trimmed)
    return { prerequisites: [], error: null };
  const prerequisites = [];
  for (const part of trimmed.split(',')) {
    if (!part.trim())
      continue;
    const group = [];
    for (const raw of part.split(/\s+or\s+/i)) {
      const m = ITEM.exec(raw.trim());
      if (!m)
        return { prerequisites: [], error: `“${raw.trim()}” isn’t a course code. Use a code like ACCT 23020, with an optional grade like (C).` };
      const code = `${m[1].toUpperCase()} ${m[2]}`;
      if (code === self)
        return { prerequisites: [], error: 'A course can’t require itself.' };
      if (!known.has(code))
        return { prerequisites: [], error: `${code} isn’t in the catalog.` };
      const grade = m[3]?.toUpperCase();
      if (grade && (!GRADES.includes(grade) || grade === 'F' || grade === 'Unknown'))
        return { prerequisites: [], error: `“${m[3]}” isn’t a minimum grade. Use a letter grade like C or B-.` };
      group.push(grade ? { code, minGrade: grade } : { code });
    }
    prerequisites.push(group);
  }
  return { prerequisites, error: null };
}

/**
 * Would these prerequisites make a loop (A needs B, and B already needs A, directly
 * or through other courses)? Returns the loop as codes, e.g. ['A', 'B', 'A'], or null.
 * courses: the catalog with drafts applied.
 */
export function findPrereqCycle(courses, code, groups) {
  const byCode = new Map(courses.map((c) => [c.code, c]));
  const needs = (c) => (c === code ? groups : byCode.get(c)?.prereq?.courses ?? []).flat().map((i) => i.code);
  const seen = new Set();
  const walk = (current, path) => {
    for (const next of needs(current)) {
      if (next === code) return [...path, next];
      if (seen.has(next)) continue;
      seen.add(next);
      const found = walk(next, [...path, next]);
      if (found) return found;
    }
    return null;
  };
  return walk(code, [code]);
}
