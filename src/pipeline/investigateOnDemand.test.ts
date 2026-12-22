import { describe, expect, it } from 'vitest';
import type { PolicyVersion } from '@proofline/engine';
import { FakeJira, fakeFromSample, type FakeIssue, type FakeOptions } from '../retrieval/fakeJira';
import { SAMPLE_REQUESTS, type SampleRequest } from '../sample/demoRequests';
import { SAMPLE_NOW_MS, SAMPLE_POLICY, investigateSample } from '../sample/investigateSample';
import { MemoryResultStore } from '../storage/memoryResultStore';
import { makePipeline, type PipelineDeps } from './investigateOnDemand';

const sample = (key: string): SampleRequest => {
  const found = SAMPLE_REQUESTS.find((request) => request.issueKey === key);
  if (!found) throw new Error(`no sample ${key}`);
  return found;
};

function setup(issue: FakeIssue, fields: Partial<PipelineDeps> = {}, fake: FakeOptions = {}) {
  const results = new MemoryResultStore();
  let clock = SAMPLE_NOW_MS;
  const pipeline = makePipeline({
    reader: new FakeJira(issue, fake),
    listPolicyVersions: async () => [SAMPLE_POLICY],
    observedSkewMs: async () => 0,
    projectIdForKey: async () => '10201',
    results,
    now: () => (clock += 5),
    ...fields
  });
  return { pipeline, results };
}

/** CHG-1 stopped before Implementing, waiting in Awaiting implementation, with its approval in this state. */
function waiting(decision: 'pending' | 'approved'): FakeIssue {
  const base = fakeFromSample(sample('CHG-1'));
  const histories = base.histories.slice(0, -1);
  const approval = base.approvals[0]!;
  return {
    ...base,
    statusId: '10016',
    updated: histories.at(-1)?.created ?? base.updated,
    histories,
    approvals: [{ ...approval, finalDecision: decision, completedMs: decision === 'approved' ? approval.completedMs : null }]
  };
}

describe('investigateOnDemand', () => {
  it('gives the same verdict live as sample mode gives for every demo request', async () => {
    for (const request of SAMPLE_REQUESTS) {
      const { pipeline } = setup(fakeFromSample(request));
      const live = await pipeline.run(request.issueKey);
      const bundled = investigateSample(request.issueKey);
      expect(bundled.kind).toBe('RESULT');
      if (bundled.kind !== 'RESULT') continue;
      expect(live?.headline, request.issueKey).toBe(bundled.result.headline);
      expect(live?.evaluations.map((evaluation) => evaluation.reason)).toEqual(
        bundled.result.evaluations.map((evaluation) => evaluation.reason)
      );
    }
  });

  it('stores a recorded verdict under the request id', async () => {
    const request = sample('CHG-2');
    const { pipeline, results } = setup(fakeFromSample(request));
    const result = await pipeline.run('CHG-2');
    expect(result?.mode).toBe('RECORD');
    expect(result?.headline).toBe('NON_COMPLIANT');
    const stored = await results.get(request.issueId);
    expect(stored?.headline).toBe('NON_COMPLIANT');
    expect(stored?.rows[0]).toMatchObject({ final: true, reason: 'GATE_BEFORE_APPROVAL', gateActorType: 'PERSON' });
  });

  it('answers pre-flight before the gate, and never stores it', async () => {
    const pending = setup(waiting('pending'));
    const notReady = await pending.pipeline.run('CHG-1');
    expect(notReady?.mode).toBe('PREFLIGHT');
    expect(notReady?.headline).toBe('INCONCLUSIVE');
    expect(notReady?.evaluations[0]?.reason).toBe('PREFLIGHT_APPROVAL_PENDING');
    // Only "checked, nothing to judge yet" is stored: no pre-flight row.
    expect([...pending.results.rows.values()].map((stored) => stored.rows)).toEqual([[]]);

    const approved = setup(waiting('approved'));
    const ready = await approved.pipeline.run('CHG-1');
    expect(ready?.mode).toBe('PREFLIGHT');
    expect(ready?.headline).toBe('COMPLIANT');
    expect(ready?.evaluations[0]?.reason).toBe('PREFLIGHT_APPROVED');
  });

  it('gives no pre-flight for a closed request that never started', async () => {
    const { pipeline } = setup({ ...waiting('pending'), statusCategory: 'done' });
    const result = await pipeline.run('CHG-1');
    expect(result?.mode).toBe('RECORD');
    expect(result?.headline).toBe('NOT_APPLICABLE');
  });

  it('never uses a policy version whose stored text no longer matches its hash', async () => {
    const tampered: PolicyVersion = { ...SAMPLE_POLICY, clockToleranceMs: 99_000_000 };
    const { pipeline } = setup(fakeFromSample(sample('CHG-2')), { listPolicyVersions: async () => [tampered] });
    const result = await pipeline.run('CHG-2');
    expect(result?.headline).toBe('NOT_APPLICABLE');
    expect(result?.notApplicable[0]?.reason).toBe('NO_POLICY_VERSION_AT_GATE_TIME');
  });

  it('returns null when the request cannot be read, so the screen says to try again', async () => {
    const { pipeline } = setup(fakeFromSample(sample('CHG-2')), {}, { appStatus: { issue: 500 } });
    expect(await pipeline.run('CHG-2')).toBeNull();
  });

  describe('needsApprovals', () => {
    const issue = fakeFromSample(sample('CHG-2'));
    it('is true only when an approval policy covers the project', async () => {
      expect(await setup(issue).pipeline.needsApprovals('CHG-2')).toBe(true);
      expect(await setup(issue, { projectIdForKey: async () => '777' }).pipeline.needsApprovals('DEV-2')).toBe(false);
      expect(await setup(issue, { listPolicyVersions: async () => [] }).pipeline.needsApprovals('CHG-2')).toBe(false);
    });

    it('fails closed when the project cannot be looked up', async () => {
      expect(await setup(issue, { projectIdForKey: async () => null }).pipeline.needsApprovals('CHG-2')).toBe(true);
      const broken = setup(issue, {
        projectIdForKey: async () => {
          throw new Error('network');
        }
      });
      expect(await broken.pipeline.needsApprovals('CHG-2')).toBe(true);
    });
  });
});
