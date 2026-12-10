import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { earnsCredit, meetsMinimum, GRADES } from '../js/domain/grades.js';
describe('grades', () => {
  test('an F earns no credit; a D does', () => {
    expect(earnsCredit('F')).toBe(false);
    expect(earnsCredit('D')).toBe(true);
  });
  test('a completed course with no grade recorded earns credit', () => {
    expect(earnsCredit(undefined)).toBe(true);
    expect(earnsCredit('Unknown')).toBe(true);
  });
  test('compares a grade to a minimum', () => {
    expect(meetsMinimum('C', 'C')).toBe(true);
    expect(meetsMinimum('B-', 'C')).toBe(true);
    expect(meetsMinimum('C-', 'C')).toBe(false);
  });
  test('an unknown grade never meets a minimum', () => {
    expect(meetsMinimum('Unknown', 'C')).toBe(false);
  });
  test('Kent has no pass grade', () => {
    expect(GRADES).not.toContain('P');
  });
  test('no minimum means any credit-earning grade counts', () => {
    expect(meetsMinimum('D', undefined)).toBe(true);
    expect(meetsMinimum('F', undefined)).toBe(false);
  });
  test('lists grades from best to worst for pickers', () => {
    expect(GRADES[0]).toBe('A');
    expect(GRADES).toContain('C-');
    expect(GRADES[GRADES.length - 1]).toBe('Unknown');
  });
});
