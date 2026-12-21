import { describe, expect, it } from 'vitest';
import type { PolicyVersion } from './policy.js';
import { selectVersion } from './select.js';

const JAN_1 = Date.UTC(2026, 0, 1);
const NOV_1 = Date.UTC(2026, 10, 1);
const DEC_1 = Date.UTC(2026, 11, 1);
const PUBLISHED = Date.UTC(2026, 11, 22);

function version(number: number, effectiveFromMs: number, fields: Partial<PolicyVersion> = {}): PolicyVersion {
  return {
    policyId: 'standard-change',
    name: 'Standard change',
    status: 'ACTIVE',
    clockToleranceMs: 1000,
    scope: { projectIds: ['10010'], issueTypeIds: [] },
    rules: [],
    version: number,
    hash: `hash-${number}`,
    publishedAtMs: PUBLISHED,
    effectiveFromMs,
    ...fields,
  };
}

const chosen = (versions: PolicyVersion[], gateMs: number | null, skewMs = 0) => {
  const selection = selectVersion(versions, gateMs, skewMs);
  return selection.kind === 'VERSION' ? selection.version.version : selection.kind;
};

describe('selectVersion', () => {
  const history = [version(1, NOV_1), version(2, DEC_1)];

  it('judges each gate by the version in force at that moment', () => {
    expect(chosen(history, Date.UTC(2026, 9, 15))).toBe('UNCOVERED');
    expect(chosen(history, Date.UTC(2026, 10, 20))).toBe(1);
    expect(chosen(history, Date.UTC(2026, 11, 3))).toBe(2);
  });

  it('covers a change made before publication when the policy applies from an earlier date', () => {
    expect(chosen([version(1, JAN_1)], Date.UTC(2026, 2, 10))).toBe(1);
  });

  it('includes the exact applies-from instant, after allowing for skew', () => {
    expect(chosen(history, DEC_1)).toBe(2);
    expect(chosen(history, DEC_1 + 1999, 2000)).toBe(1);
    expect(chosen(history, DEC_1 + 2000, 2000)).toBe(2);
  });

  it('takes the highest version number when two apply from the same date', () => {
    expect(chosen([version(2, JAN_1), version(1, JAN_1)], NOV_1)).toBe(2);
  });

  it('never picks a version for an unknown gate time', () => {
    expect(chosen(history, null)).toBe('UNRESOLVED');
  });

  it('treats a retired version as uncovered and leaves earlier gates alone', () => {
    const retired = [version(1, NOV_1), version(2, DEC_1, { status: 'RETIRED' })];
    expect(chosen(retired, Date.UTC(2026, 11, 3))).toBe('UNCOVERED');
    expect(chosen(retired, Date.UTC(2026, 10, 20))).toBe(1);
  });

  it('is uncovered when there is no version', () => {
    expect(chosen([], NOV_1)).toBe('UNCOVERED');
  });
});
