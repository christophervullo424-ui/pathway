/*
  A small expect() for Node's test runner, covering the matchers PATHWAY's
  tests use. It keeps the tests readable without any test packages.
*/
import assert from 'node:assert/strict';

function isSubset(actual, expected) {
  if (expected === null || typeof expected !== 'object') return Object.is(actual, expected);
  if (actual === null || typeof actual !== 'object') return false;
  if (Array.isArray(expected)) return Array.isArray(actual) && expected.length === actual.length && expected.every((e, i) => isSubset(actual[i], e));
  return Object.keys(expected).every((k) => isSubset(actual[k], expected[k]));
}

function matchers(actual, negate) {
  const check = (pass, message) => {
    if (negate ? pass : !pass) assert.fail(negate ? `Expected not: ${message}` : message);
  };
  const show = (v) => JSON.stringify(v);
  return {
    toBe: (e) => check(Object.is(actual, e), `${show(actual)} to be ${show(e)}`),
    toEqual: (e) => {
      let pass = true;
      try {
        assert.deepStrictEqual(actual, e);
      } catch {
        pass = false;
      }
      check(pass, `${show(actual)} to equal ${show(e)}`);
    },
    toMatchObject: (e) => check(isSubset(actual, e), `${show(actual)} to match ${show(e)}`),
    toContain: (e) => check(actual.includes(e), `${show(actual)} to contain ${show(e)}`),
    toContainEqual: (e) =>
      check(
        actual.some((a) => {
          try {
            assert.deepStrictEqual(a, e);
            return true;
          } catch {
            return false;
          }
        }),
        `${show(actual)} to contain ${show(e)}`,
      ),
    toHaveLength: (n) => check(actual.length === n, `length ${actual.length} to be ${n}`),
    toMatch: (re) => check(typeof re === 'string' ? actual.includes(re) : re.test(actual), `${show(actual)} to match ${re}`),
    toBeNull: () => check(actual === null, `${show(actual)} to be null`),
    toBeDefined: () => check(actual !== undefined, `value to be defined`),
    toBeUndefined: () => check(actual === undefined, `${show(actual)} to be undefined`),
    toBeTruthy: () => check(Boolean(actual), `${show(actual)} to be truthy`),
    toBeLessThan: (n) => check(actual < n, `${actual} to be less than ${n}`),
    toBeLessThanOrEqual: (n) => check(actual <= n, `${actual} to be at most ${n}`),
    toBeGreaterThan: (n) => check(actual > n, `${actual} to be greater than ${n}`),
    toBeGreaterThanOrEqual: (n) => check(actual >= n, `${actual} to be at least ${n}`),
    toThrow: (re) => {
      let threw = false;
      let msg = '';
      try {
        actual();
      } catch (err) {
        threw = true;
        msg = String(err?.message ?? err);
      }
      check(threw && (!re || (typeof re === 'string' ? msg.includes(re) : re.test(msg))), `function to throw ${re ?? ''}`);
    },
  };
}

export function expect(actual) {
  return { ...matchers(actual, false), not: matchers(actual, true) };
}
