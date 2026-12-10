import { describe, test } from 'node:test';
import { expect } from './helpers/expect.js';
import { describeActivity } from '../js/domain/activity.js';
const entry = (o) => ({ id: 'x', at: '2026-11-30T15:00:00Z', added: [], dropped: [], via: 'manual', read: false, ...o });
describe('describeActivity for messages', () => {
  test('a message quotes what the student wrote', () => {
    expect(describeActivity(entry({ kind: 'message', message: 'Can we meet this week?' }), 'Jordan Rivera')).toBe('Jordan Rivera sent you a message: “Can we meet this week?”');
  });
  test('a long message is shortened', () => {
    const text = 'a'.repeat(120);
    const out = describeActivity(entry({ kind: 'message', message: text }), 'Jordan Rivera');
    expect(out.length).toBeLessThan(120);
    expect(out.endsWith('…”')).toBe(true);
  });
  test('a submission says so, and mentions a note when there is one', () => {
    expect(describeActivity(entry({ kind: 'submitted' }), 'Jordan Rivera')).toBe('Jordan Rivera submitted their plan for review');
    expect(describeActivity(entry({ kind: 'submitted', message: 'Is this okay?' }), 'Jordan Rivera')).toBe('Jordan Rivera submitted their plan for review with a note: “Is this okay?”');
  });
  test('entries saved before messages existed still read as course changes', () => {
    expect(describeActivity(entry({ added: [{ code: 'MKTG 25010', term: 'Spring 2027' }] }), 'Jordan Rivera')).toBe('Jordan Rivera added MKTG 25010 to Spring 2027');
  });
});
