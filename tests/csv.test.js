import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { toCsv } from '../js/domain/csv.js';
describe('toCsv', () => {
  test('writes a header row from column labels', () => {
    expect(toCsv([{ a: 1, b: 'x' }], [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }])).toBe('A,B\n1,x');
  });
  test('quotes commas, quotes and new lines', () => {
    expect(toCsv([{ a: 'x, "y"' }], [{ key: 'a', label: 'A' }])).toBe('A\n"x, ""y"""');
    expect(toCsv([{ a: 'line\nbreak' }], [{ key: 'a', label: 'A' }])).toBe('A\n"line\nbreak"');
  });
  test('neutralises spreadsheet formulas', () => {
    expect(toCsv([{ a: '=SUM(A1)' }], [{ key: 'a', label: 'A' }])).toBe("A\n'=SUM(A1)");
  });
});
