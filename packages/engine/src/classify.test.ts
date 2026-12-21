// Blueprint 13.3, boundary rows 1 to 10 and 18, and the emergency-window table in 6.8.
// G is the gate time, D = G + 24 h, the tolerance is 1,000 ms unless stated.

import { describe, expect, it } from 'vitest';
import { classifyApproval, type ApprovalTiming } from './classify.js';

const G = Date.UTC(2026, 11, 21, 11);
const DAY = 86_400_000;
const D = G + DAY;
const E = 1000;

type Windows = 'any' | 'window' | 'no window';

const ROWS: [string, number, Windows, ApprovalTiming][] = [
  ['1: G - 5,000', G - 5000, 'any', 'BEFORE_GATE'],
  ['2: G - 1,001', G - 1001, 'any', 'BEFORE_GATE'],
  ['3: G - 1,000', G - 1000, 'any', 'AMBIGUOUS'],
  ['4: G', G, 'any', 'AMBIGUOUS'],
  ['5: G + 1,000', G + 1000, 'any', 'AMBIGUOUS'],
  ['6: G + 1,001', G + 1001, 'window', 'WITHIN_WINDOW'],
  ['7: G + 1,001', G + 1001, 'no window', 'AFTER_GATE_NO_WINDOW'],
  ['8: D - 1,001', D - 1001, 'window', 'WITHIN_WINDOW'],
  ['9: D - 1,000', D - 1000, 'window', 'AMBIGUOUS'],
  ['9: D', D, 'window', 'AMBIGUOUS'],
  ['9: D + 1,000', D + 1000, 'window', 'AMBIGUOUS'],
  ['10: D + 1,001', D + 1001, 'window', 'AFTER_WINDOW'],
];

describe('boundary rows', () => {
  it.each(ROWS)('row %s (%s ms, %s)', (_row, completed, windows, expected) => {
    const sizes = windows === 'any' ? [null, DAY] : windows === 'window' ? [DAY] : [null];
    for (const windowMs of sizes) {
      expect(classifyApproval(completed, G, windowMs, null, E)).toBe(expected);
    }
  });

  it('row 18: with no tolerance only equality is ambiguous', () => {
    expect(classifyApproval(G, G, null, null, 0)).toBe('AMBIGUOUS');
    expect(classifyApproval(G - 1, G, null, null, 0)).toBe('BEFORE_GATE');
    expect(classifyApproval(G + 1, G, null, null, 0)).toBe('AFTER_GATE_NO_WINDOW');
  });
});

describe('emergency window: 24 hours, gate Monday 11:00', () => {
  const monday = (hour: number, minute = 0, ms = 0) => Date.UTC(2026, 11, 21, hour, minute, 0, ms);
  const tuesday = (hour: number) => Date.UTC(2026, 11, 22, hour);

  it.each([
    ['Monday 10:30', monday(10, 30), 'BEFORE_GATE'],
    ['Monday 11:00:00.500', monday(11, 0, 500), 'AMBIGUOUS'],
    ['Monday 15:00', monday(15), 'WITHIN_WINDOW'],
    ['Tuesday 11:00, the deadline', tuesday(11), 'AMBIGUOUS'],
    ['Tuesday 12:00', tuesday(12), 'AFTER_WINDOW'],
  ] as const)('approved %s', (_label, completed, expected) => {
    expect(classifyApproval(completed, G, DAY, null, E)).toBe(expected);
  });
});

describe('anchor', () => {
  const anchor = G - 3_600_000;

  it('rejects an approval given before the anchor', () => {
    expect(classifyApproval(anchor - 1001, G, null, anchor, E)).toBe('PREDATES_ANCHOR');
    expect(classifyApproval(anchor - 1001, G, DAY, anchor, E)).toBe('PREDATES_ANCHOR');
  });

  it('is ambiguous within the tolerance of the anchor', () => {
    for (const completed of [anchor - 1000, anchor, anchor + 1000]) {
      expect(classifyApproval(completed, G, null, anchor, E)).toBe('AMBIGUOUS');
    }
  });

  it('goes on to the gate when the approval follows the anchor', () => {
    expect(classifyApproval(anchor + 1001, G, null, anchor, E)).toBe('BEFORE_GATE');
  });
});
