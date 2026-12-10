/* Runs every Part 6 test case and writes tools/testplan/results.json. */
import { writeFileSync } from 'node:fs';
import { USE_CASES } from './cases.mjs';

const results = [];
let pass = 0;
let failed = 0;
for (const uc of USE_CASES) {
  for (let i = 0; i < uc.cases.length; i++) {
    const c = uc.cases[i];
    const id = `TC-${uc.id.replace('-', '')}-${String(i + 1).padStart(3, '0')}`;
    let actual;
    let ok = true;
    try {
      actual = await c.run();
    } catch (e) {
      ok = false;
      actual = `FAILED: ${e.message}`;
    }
    ok ? pass++ : failed++;
    results.push({ id, uc: uc.id, ok, actual });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${c.title}${ok ? '' : `\n      ${actual}`}`);
  }
}
writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify({ ranAt: new Date().toISOString(), pass, failed, results }, null, 2));
console.log(`\n${pass} passed, ${failed} failed, ${USE_CASES.length} use cases`);
