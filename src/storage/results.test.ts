import { describe, expect, it } from 'vitest';
import type { InvestigationResult } from '@proofline/engine';
import { investigateSample } from '../sample/investigateSample';
import { MemoryResultStore } from './memoryResultStore';
import { merge, mergeRows, saveResult, type StoredRow } from './results';

const row = (fields: Partial<StoredRow> = {}): StoredRow => ({
  key: 'k1',
  policyId: 'p',
  policyVersion: 1,
  policyName: 'Change approval',
  policyHash: 'h',
  ruleId: 'r',
  ruleDisplay: 'Approval before Implementing',
  gateEventId: '1:cl:5:0',
  gateAtMs: 10,
  gateActorType: 'PERSON',
  verdict: 'COMPLIANT',
  reason: 'APPROVED_BEFORE_GATE',
  final: true,
  retrievedAtMs: 100,
  engineVersion: '0.1.0',
  ...fields
});
const inconclusive = (fields: Partial<StoredRow> = {}) =>
  row({ verdict: 'INCONCLUSIVE', reason: 'CHANGELOG_INCOMPLETE', final: false, retrievedAtMs: 200, ...fields });

function sampleResult(key: string): InvestigationResult {
  const answer = investigateSample(key);
  if (answer.kind !== 'RESULT') throw new Error(key);
  return answer.result;
}

describe('mergeRows (blueprint 8.3)', () => {
  it('never lets a later INCONCLUSIVE replace a final row', () => {
    expect(mergeRows([row()], [inconclusive()])).toEqual([row()]);
  });

  it('replaces a non-final row with a newer read, but not with an older one', () => {
    const newer = row({ retrievedAtMs: 300 });
    expect(mergeRows([inconclusive()], [newer])).toEqual([newer]);
    expect(mergeRows([inconclusive()], [inconclusive({ retrievedAtMs: 150, reason: 'WINDOW_OPEN' })])).toEqual([inconclusive()]);
  });

  it('keeps a final row when a later final read disagrees, and notes the drift', () => {
    const other = row({ verdict: 'NON_COMPLIANT', reason: 'GATE_BEFORE_APPROVAL', retrievedAtMs: 300 });
    expect(mergeRows([row()], [other])).toEqual([{ ...row(), driftSeenAtMs: 300 }]);
  });

  it('replaces any row when the engine version changed', () => {
    const upgraded = inconclusive({ engineVersion: '0.2.0' });
    expect(mergeRows([row()], [upgraded])).toEqual([upgraded]);
  });

  it('keeps final rows the new read did not see, and hides the history pseudo-gate once a real gate exists', () => {
    const history = inconclusive({ key: 'k2', gateEventId: '1:history' });
    expect(mergeRows([row()], [history])).toEqual([row()]);
    expect(mergeRows([], [history])).toEqual([history]);
  });
});

describe('saveResult', () => {
  it('stores a recorded verdict and rolls the headline up from the merged rows', async () => {
    const store = new MemoryResultStore();
    const result = sampleResult('CHG-2');
    const saved = await saveResult(store, result);
    expect(saved?.headline).toBe('NON_COMPLIANT');
    expect((await store.get(result.issueId))?.rows).toHaveLength(result.evaluations.length);
  });

  it('never stores pre-flight', async () => {
    const store = new MemoryResultStore();
    expect(await saveResult(store, { ...sampleResult('CHG-1'), mode: 'PREFLIGHT' })).toBeNull();
    expect(store.rows.size).toBe(0);
  });

  it('stores only "checked, nothing to judge" for a result with no evaluations', async () => {
    const store = new MemoryResultStore();
    const saved = await saveResult(store, { ...sampleResult('CHG-1'), evaluations: [] });
    expect(saved).toMatchObject({ headline: 'NOT_APPLICABLE', rows: [] });
  });

  it('keeps no evidence text and no people in the stored rows', () => {
    const stored = merge(null, sampleResult('CHG-7'));
    expect(Object.keys(stored.rows[0] ?? {})).not.toContain('evidence');
    expect(JSON.stringify(stored)).not.toMatch(/accountId|@/);
  });
});
