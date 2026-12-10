import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COURSES } from '../js/data/catalog.js';
import { MAJORS } from '../js/data/majors.js';
import { KENT_CORE_PICKS, CIVIC_PICKS, ECON_ELECTIVE_PICKS, GENERAL_ELECTIVE_PICKS } from '../js/data/suggestions.js';

const byCode = new Map(COURSES.map((c) => [c.code, c]));
const PLACEHOLDERS = new Set(['KCORE', 'CIVIC', 'MATH', 'MAJOR_ELECTIVE', 'ECON_ELECTIVE', 'ALLIED_ELECTIVE', 'GEN_ELECTIVE']);

test('course codes are unique and well formed', () => {
  assert.equal(byCode.size, COURSES.length);
  for (const c of COURSES) {
    assert.match(c.code, /^[A-Z]{2,4} \d{5}$/);
    assert.ok(c.title.length > 3, c.code);
    assert.ok(c.credits >= 1 && c.credits <= 6, c.code);
  }
});

test('every prerequisite names a course in the catalog', () => {
  for (const c of COURSES) for (const group of c.prereq?.courses ?? []) for (const item of group) assert.ok(byCode.has(item.code), `${c.code} needs ${item.code}`);
});

test('prerequisites have no cycles', () => {
  const state = new Map();
  const visit = (code, path) => {
    if (state.get(code) === 'done') return;
    assert.notEqual(state.get(code), 'visiting', `cycle: ${[...path, code].join(' -> ')}`);
    state.set(code, 'visiting');
    for (const g of byCode.get(code).prereq?.courses ?? []) for (const i of g) visit(i.code, [...path, code]);
    state.set(code, 'done');
  };
  COURSES.forEach((c) => visit(c.code, []));
});

test('there are six B.B.A. majors with eight-term roadmaps', () => {
  assert.deepEqual(
    MAJORS.map((m) => m.id),
    ['general-business', 'marketing', 'accounting', 'finance', 'management', 'economics'],
  );
  for (const m of MAJORS) assert.equal(m.roadmap.length, 8, m.id);
});

test('every requirement and roadmap course exists', () => {
  for (const m of MAJORS) {
    for (const r of m.requirements) {
      for (const s of r.slots ?? []) for (const code of s.options) assert.ok(byCode.has(code), `${m.id}: ${code}`);
      for (const code of r.from ?? []) assert.ok(byCode.has(code), `${m.id}: ${code}`);
    }
    for (const term of m.roadmap)
      for (const item of term) {
        const code = item.replace(/^!/, '');
        assert.ok(PLACEHOLDERS.has(code) || byCode.has(code), `${m.id} roadmap: ${item}`);
      }
  }
});

test('Kent Core suggestions carry the right category and include labs', () => {
  for (const [cat, codes] of Object.entries(KENT_CORE_PICKS)) {
    assert.ok(codes.length >= 2, cat);
    for (const code of codes) assert.equal(byCode.get(code)?.kcore, cat, code);
  }
  assert.ok(KENT_CORE_PICKS.KBS.filter((c) => byCode.get(c).lab).length >= 3);
  for (const code of CIVIC_PICKS) assert.ok(byCode.get(code)?.civic, code);
  for (const code of [...ECON_ELECTIVE_PICKS, ...GENERAL_ELECTIVE_PICKS]) assert.ok(byCode.has(code), code);
});

test('key courses match Kent’s 2026–27 catalog', () => {
  assert.equal(byCode.get('MKTG 35046').title, 'Professional Selling');
  assert.equal(byCode.get('MKTG 45053').title, 'Marketing Research');
  assert.equal(byCode.get('UC 10001').credits, 1);
  assert.equal(byCode.get('MATH 12002').credits, 5);
  assert.deepEqual(byCode.get('MKTG 35030').prereq.majors, ['marketing']);
  assert.equal(byCode.get('BA 44062').prereq.standing, 'junior');
  assert.equal(byCode.get('MKTG 45084').wic, true);
  assert.equal(byCode.get('COMM 15000').kcore, 'KADL');
  assert.equal(byCode.get('ECON 22060').kcore, 'KSS');
});
