import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { formatPrereqText, parsePrereqText } from '../js/domain/prereqText.js';
const known = new Set(['ACCT 23020', 'BA 24056', 'MKTG 25010', 'ECON 22060']);
describe('prerequisite text', () => {
  test('formats requirements as comma-separated text', () => {
    expect(formatPrereqText([[{ code: 'ACCT 23020', minGrade: 'C' }], [{ code: 'BA 24056' }, { code: 'ECON 22060' }]])).toBe('ACCT 23020 (C), BA 24056 or ECON 22060');
    expect(formatPrereqText([])).toBe('');
  });
  test('parses text back into requirements', () => {
    expect(parsePrereqText('acct 23020 (C), BA 24056 or econ22060', known, 'MKTG 35010')).toEqual({
      prerequisites: [[{ code: 'ACCT 23020', minGrade: 'C' }], [{ code: 'BA 24056' }, { code: 'ECON 22060' }]],
      error: null,
    });
    expect(parsePrereqText('  ', known, 'X 1')).toEqual({ prerequisites: [], error: null });
  });
  test('rejects codes that are not in the catalog, a course requiring itself, and bad grades', () => {
    expect(parsePrereqText('ACCT 99999', known, 'X 1').error).toMatch(/ACCT 99999 isn.t in the catalog/);
    expect(parsePrereqText('MKTG 25010', known, 'MKTG 25010').error).toMatch(/can.t require itself/);
    expect(parsePrereqText('ACCT 23020 (Z)', known, 'X 1').error).toMatch(/grade/i);
    expect(parsePrereqText('hello', known, 'X 1').error).toMatch(/course code/i);
  });
});
