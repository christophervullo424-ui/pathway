/*
  Importing courses from a CSV file. Columns (header row required, any order):
    code, title, credits                      required
    prerequisites, standing, kent_core, visible   optional
  prerequisites uses the editor's format: "ACCT 23020 (C), BA 24056 or MATH 11012".
  Every row is checked; only clean rows are imported, as drafts to publish later.
*/
import { findPrereqCycle, parsePrereqText } from './prereqText.js';
import { KCORE_LABELS } from './progress.js';

export const CSV_MAX_ROWS = 500;
export const CSV_MAX_BYTES = 1_000_000;
export const CSV_TEMPLATE = 'code,title,credits,prerequisites,standing,kent_core,visible\nMKTG 45099,Marketing with AI,3,MKTG 25010 (C),junior,,yes\nBUS 20001,Business Writing Lab,1,,,,yes\n';
const STANDINGS = ['', 'sophomore', 'junior', 'senior'];

/** Splits CSV text into rows of fields, handling quotes, doubled quotes and commas inside quotes. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const src = String(text).replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

const normCode = (raw) => {
  const m = /^([A-Za-z]{2,4})\s*(\d{5})$/.exec(String(raw).trim());
  return m ? `${m[1].toUpperCase()} ${m[2]}` : null;
};

/**
 * Checks a CSV file against the catalog (with drafts applied).
 * Returns { error } for a file-level problem, or { rows: [{ line, code, title, action, course, errors }] }.
 */
export function checkCsvImport(text, catalog) {
  if (String(text).length > CSV_MAX_BYTES) return { error: 'That file is larger than 1 MB. Split it into smaller files.' };
  const table = parseCsv(text);
  if (table.length < 2) return { error: 'The file needs a header row and at least one course.' };
  const header = table[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const col = (name) => header.indexOf(name);
  const missing = ['code', 'title', 'credits'].filter((c) => col(c) === -1);
  if (missing.length) return { error: `The header row is missing ${missing.join(', ')}. Download the template to see the expected columns.` };
  const body = table.slice(1);
  if (body.length > CSV_MAX_ROWS) return { error: `That file has ${body.length} courses. Import at most ${CSV_MAX_ROWS} at a time.` };

  const byCode = new Map(catalog.map((c) => [c.code, c]));
  const fileCodes = body.map((r) => normCode(r[col('code')] ?? ''));
  const known = new Set([...byCode.keys(), ...fileCodes.filter(Boolean)]);
  const get = (r, name) => (col(name) === -1 ? '' : String(r[col(name)] ?? '').trim());

  const rows = body.map((r, i) => {
    const line = i + 2;
    const errors = [];
    const rawCode = get(r, 'code');
    const code = normCode(rawCode);
    if (!code) errors.push(`“${rawCode || '(blank)'}” isn’t a course code like MKTG 45099.`);
    else if (fileCodes.indexOf(code) !== i) errors.push(`${code} appears more than once in this file.`);
    const title = get(r, 'title');
    if (!title) errors.push('The title is blank.');
    else if (title.length > 120) errors.push('The title is longer than 120 characters.');
    const credits = Number(get(r, 'credits'));
    if (!Number.isInteger(credits) || credits < 1 || credits > 6) errors.push(`Credits must be a whole number from 1 to 6 (got “${get(r, 'credits') || 'blank'}”).`);
    const standing = get(r, 'standing').toLowerCase();
    if (!STANDINGS.includes(standing)) errors.push(`Standing must be sophomore, junior, senior or blank (got “${standing}”).`);
    const kcore = get(r, 'kent_core').toUpperCase();
    if (kcore && !KCORE_LABELS[kcore]) errors.push(`Kent Core must be one of ${Object.keys(KCORE_LABELS).join(', ')} or blank (got “${kcore}”).`);
    const visibleRaw = get(r, 'visible').toLowerCase();
    if (visibleRaw && !['yes', 'no', 'true', 'false'].includes(visibleRaw)) errors.push('Visible must be yes or no.');
    const parsed = code ? parsePrereqText(get(r, 'prerequisites'), known, code) : { prerequisites: [], error: null };
    if (parsed.error) errors.push(parsed.error);

    let course = null;
    if (!errors.length) {
      const existing = byCode.get(code);
      const keep = { ...(existing?.prereq ?? {}) };
      delete keep.courses;
      delete keep.standing;
      const prereq = { ...keep, ...(parsed.prerequisites.length ? { courses: parsed.prerequisites } : {}), ...(standing ? { standing } : {}) };
      course = { ...(existing ?? {}), code, title, credits, visible: visibleRaw ? visibleRaw === 'yes' || visibleRaw === 'true' : existing?.visible ?? true };
      if (Object.keys(prereq).length) course.prereq = prereq;
      else delete course.prereq;
      if (kcore) course.kcore = kcore;
      else if (!existing) delete course.kcore;
    }
    return { line, code: code ?? rawCode, title, action: code && byCode.has(code) ? 'update' : 'add', course, errors };
  });

  // Loops, checked with every clean row in place.
  const merged = [...catalog.filter((c) => !rows.some((r) => r.course?.code === c.code)), ...rows.filter((r) => r.course).map((r) => r.course)];
  for (const r of rows) {
    if (!r.course) continue;
    const loop = findPrereqCycle(merged, r.course.code, r.course.prereq?.courses ?? []);
    if (loop) {
      r.errors.push(`Its prerequisites make a loop: ${loop.join(' needs ')}.`);
      r.course = null;
    }
  }
  return { rows };
}
