import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { compareTerms, currentTerm, nextTerm, termId, termLabel, upcomingTerm, parseTermId } from '../js/domain/terms.js';
describe('terms', () => {
  test('labels a term as season and year', () => {
    expect(termLabel({ season: 'Spring', year: 2027 })).toBe('Spring 2027');
  });
  test('builds a stable id', () => {
    expect(termId({ season: 'Spring', year: 2027 })).toBe('2027-spring');
    expect(parseTermId('2027-fall')).toEqual({ season: 'Fall', year: 2027 });
  });
  test('orders Spring before Summer before Fall within a year', () => {
    const terms = [
      { season: 'Fall', year: 2026 },
      { season: 'Spring', year: 2027 },
      { season: 'Summer', year: 2026 },
      { season: 'Spring', year: 2026 },
    ];
    expect([...terms].sort(compareTerms).map(termLabel)).toEqual(['Spring 2026', 'Summer 2026', 'Fall 2026', 'Spring 2027']);
  });
  test('skips summer by default when stepping forward', () => {
    expect(nextTerm({ season: 'Fall', year: 2026 })).toEqual({ season: 'Spring', year: 2027 });
    expect(nextTerm({ season: 'Spring', year: 2027 })).toEqual({ season: 'Fall', year: 2027 });
  });
  test('includes summer when asked', () => {
    expect(nextTerm({ season: 'Spring', year: 2027 }, true)).toEqual({ season: 'Summer', year: 2027 });
    expect(nextTerm({ season: 'Summer', year: 2027 }, true)).toEqual({ season: 'Fall', year: 2027 });
  });
  test('knows the current and upcoming term for a date', () => {
    expect(currentTerm(new Date('2026-11-16'))).toEqual({ season: 'Fall', year: 2026 });
    expect(upcomingTerm(new Date('2026-11-16'))).toEqual({ season: 'Spring', year: 2027 });
    expect(currentTerm(new Date('2027-02-10'))).toEqual({ season: 'Spring', year: 2027 });
    expect(upcomingTerm(new Date('2027-02-10'))).toEqual({ season: 'Fall', year: 2027 });
    expect(currentTerm(new Date('2027-06-20'))).toEqual({ season: 'Summer', year: 2027 });
    expect(upcomingTerm(new Date('2027-06-20'))).toEqual({ season: 'Fall', year: 2027 });
  });
});
