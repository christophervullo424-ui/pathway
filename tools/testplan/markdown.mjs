/*
  Writes docs/TEST-PLAN.md, a readable copy of the test plan, from the cases in
  cases.mjs and the last saved run in results.json.
  Run with: node tools/testplan/run.mjs && node tools/testplan/markdown.mjs
*/
import { readFileSync, writeFileSync } from 'node:fs';
import { USE_CASES } from './cases.mjs';

const run = JSON.parse(readFileSync(new URL('./results.json', import.meta.url), 'utf8'));
const byId = new Map(run.results.map((r) => [r.id, r]));
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/</g, '&lt;').replace(/\n/g, ' ');

const out = [
  '# PATHWAY test plan',
  '',
  `${run.results.length} test cases covering the ${USE_CASES.length} use cases on PATHWAY's use case diagram. In the last saved run (${new Date(run.ranAt).toLocaleDateString('en-CA')}), ${run.pass} passed and ${run.failed} failed.`,
  '',
  "The steps are written the way a person would do them on the site. The script performs them by calling PATHWAY's own code, not by clicking in a browser. The [browser tests](../e2e/tests) click through the main flows in a real browser.",
  '',
  'To run every case again, use `node tools/testplan/run.mjs`. This page is generated from [`tools/testplan/cases.mjs`](../tools/testplan/cases.mjs), so change the cases there.',
];
for (const uc of USE_CASES) {
  out.push('', `## ${uc.id}: ${uc.name}`, '', `**Who:** ${uc.actor}`, '', '**Before you start:**', '', ...uc.preconditions.map((p) => `- ${p}`), '');
  out.push('| ID | What is tested | Steps | Expected result | Actual result | Result |', '|---|---|---|---|---|---|');
  uc.cases.forEach((c, i) => {
    const id = `TC-${uc.id.replace('-', '')}-${String(i + 1).padStart(3, '0')}`;
    const r = byId.get(id);
    if (!r) throw new Error(`${id} has no saved result. Run tools/testplan/run.mjs first.`);
    const steps = c.steps.map((s, n) => `${n + 1}. ${cell(s)}`).join('<br>');
    out.push(`| ${id} | ${cell(c.title)} | ${steps} | ${cell(c.expected)} | ${cell(r.actual)} | ${r.ok ? 'Pass' : 'Fail'} |`);
  });
  if (uc.notes?.length) out.push('', '**Notes:**', '', ...uc.notes.map((n) => `- ${n}`));
}
writeFileSync(new URL('../../docs/TEST-PLAN.md', import.meta.url), out.join('\n') + '\n');
console.log(`Wrote docs/TEST-PLAN.md: ${run.results.length} cases, ${USE_CASES.length} use cases`);
