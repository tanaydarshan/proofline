import { describe, expect, it } from 'vitest';
import { normaliseDays, normaliseIssueKey, normaliseProjectKey } from './inputs';

describe('normaliseIssueKey', () => {
  it.each([
    ['CHG-2', 'CHG-2'],
    [' chg-12 ', 'CHG-12'],
    ['DEV_OPS-104', 'DEV_OPS-104'],
    ['A1-9', 'A1-9']
  ])('accepts %j as %s', (raw, expected) => {
    expect(normaliseIssueKey(raw)).toBe(expected);
  });

  it.each(['', 'CHG', 'CHG-0', 'CHG-01', '2CHG-1', 'C-1', 'CHG-1 OR 1=1', 'CHG-1/../x', 'CHG-1?x=1', 42, null, undefined])(
    'rejects %j',
    (raw) => {
      expect(normaliseIssueKey(raw)).toBeNull();
    }
  );
});

describe('normaliseProjectKey', () => {
  it('accepts and uppercases a project key', () => {
    expect(normaliseProjectKey(' chg ')).toBe('CHG');
  });

  it.each(['', 'C', '1CHG', 'CHG"', 'CHG OR project = X', 'CHG-1', {}, null])('rejects %j', (raw) => {
    expect(normaliseProjectKey(raw)).toBeNull();
  });
});

describe('normaliseDays', () => {
  it.each([
    [undefined, 7],
    [null, 7],
    ['', 7],
    ['abc', 7],
    [Number.NaN, 7],
    [30, 30],
    ['14', 14],
    [2.6, 3],
    [0, 1],
    [-5, 1],
    [365, 90]
  ])('maps %j to %d', (raw, expected) => {
    expect(normaliseDays(raw)).toBe(expected);
  });
});
