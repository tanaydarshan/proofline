// Blueprint 6.8 worked examples 1 to 8 (CAB approval before Implementing, tolerance 1 s),
// then the roll-up and the cases only the whole pipeline can show.

import { describe, expect, it } from 'vitest';
import type { ApprovalCycle, Decision } from './approvals.js';
import type { EvaluationInput } from './evaluation.js';
import type { RawChangelogItem } from './events.js';
import { evaluateIssue, rollUp } from './issue.js';
import type { ApprovalRule, PolicyVersion } from './policy.js';
import type { Completeness, SourceName, SourceRetrieval } from './retrieval.js';
import { Reason } from './verdict.js';

const at = (hour: number, minute = 0) => Date.UTC(2026, 11, 22, hour, minute);
const iso = (ms: number) => new Date(ms).toISOString();
const NOW = at(18);
const OPEN = '1';
const IMPLEMENTING = '3';

const rule: ApprovalRule = {
  ruleId: 'cab-before-implement',
  display: 'CAB approval before Implementing',
  gateStatusIds: [IMPLEMENTING],
  includeInitialStatus: true,
  approvalName: 'CAB approval',
  windowMs: null,
};

function policy(fields: Partial<PolicyVersion> = {}): PolicyVersion {
  return {
    policyId: 'standard-change',
    name: 'Standard change',
    status: 'ACTIVE',
    clockToleranceMs: 1000,
    scope: { projectIds: ['10010'], issueTypeIds: ['10041'] },
    rules: [rule],
    version: 1,
    hash: 'hash-1',
    publishedAtMs: at(1),
    effectiveFromMs: Date.UTC(2026, 0, 1),
    ...fields,
  };
}

const moved = (historyId: string, fromId: string, toId: string, atMs: number): RawChangelogItem => ({
  historyId,
  itemIndex: 0,
  createdRaw: iso(atMs),
  field: 'status',
  fromId,
  toId,
  fromLabel: null,
  toLabel: null,
  authorAccountType: 'app',
});
const implementing = [moved('500', OPEN, IMPLEMENTING, at(11))];

const cycle = (decision: Decision, completedMs: number | null): ApprovalCycle => ({
  approvalId: '7',
  name: 'CAB approval',
  decision,
  createdMs: at(10),
  completedMs,
  approvers: [],
  evidenceId: 'approval:7',
});

interface Case {
  changelog?: RawChangelogItem[];
  approvals?: ApprovalCycle[];
  status?: string;
  created?: number | null;
  approvalsRead?: Completeness;
  changelogRead?: Completeness;
  stable?: boolean;
  policies?: PolicyVersion[];
  projectId?: string;
}

function input({
  changelog = implementing,
  approvals = [],
  status = IMPLEMENTING,
  created = at(9),
  approvalsRead = 'COMPLETE',
  changelogRead = 'COMPLETE',
  stable = true,
  policies = [policy()],
  projectId = '10010',
}: Case): EvaluationInput {
  const source = (name: SourceName, completeness: Completeness): SourceRetrieval => ({
    source: name,
    completeness,
    pagesRead: 1,
    items: 0,
    failures: [],
  });
  const createdRaw = created === null ? null : iso(created);
  return {
    issue: {
      issueId: '10001',
      issueKey: 'CHG-1',
      createdRaw,
      updatedRaw: iso(at(12)),
      statusId: status,
      projectId,
      issueTypeId: '10041',
    },
    changelog,
    approvals,
    retrieval: {
      issueId: '10001',
      identity: 'APP',
      startedAtMs: NOW,
      finishedAtMs: NOW,
      updatedAtStartRaw: iso(at(12)),
      updatedAtEndRaw: iso(at(12)),
      stable,
      issue: source('ISSUE', 'COMPLETE'),
      approvals: source('APPROVALS', approvalsRead),
      changelog: source('CHANGELOG', changelogRead),
    },
    policyVersions: policies,
    observedSkewMs: 0,
    engineVersion: '0.1.0',
  };
}

const run = (given: Case) => evaluateIssue(input(given), NOW);
const reasons = (given: Case) => run(given).evaluations.map((evaluation) => evaluation.reason);

describe('worked examples', () => {
  it.each([
    ['1: approved 10:30, entered 11:00', { approvals: [cycle('APPROVED', at(10, 30))] }, 'COMPLIANT', Reason.APPROVED_BEFORE_GATE],
    ['2: approved after the gate', { approvals: [cycle('APPROVED', at(11, 20))] }, 'NON_COMPLIANT', Reason.GATE_BEFORE_APPROVAL],
    ['3: approval never finished', { approvals: [cycle('PENDING', null)] }, 'NON_COMPLIANT', Reason.APPROVAL_NOT_COMPLETED_AT_GATE],
    ['4: nothing visible', {}, 'INCONCLUSIVE', Reason.APPROVAL_ABSENT_UNPROVEN],
    ['5: created in the gate', { changelog: [], approvals: [cycle('APPROVED', at(9, 40))] }, 'NON_COMPLIANT', Reason.GATE_BEFORE_APPROVAL],
    ['6: approvals unreadable', { approvalsRead: 'FAILED' }, 'INCONCLUSIVE', Reason.APPROVAL_UNREADABLE],
    ['8: same instant', { approvals: [cycle('APPROVED', at(11))] }, 'INCONCLUSIVE', Reason.ORDERING_AMBIGUOUS],
  ] as [string, Case, string, string][])('example %s', (_name, given, headline, reason) => {
    const result = run(given);
    expect(result.headline).toBe(headline);
    expect(result.evaluations.map((evaluation) => evaluation.reason)).toEqual([reason]);
  });

  it('example 7: the first history page failed', () => {
    const result = run({ changelog: [], changelogRead: 'FAILED' });
    expect(result.headline).toBe('INCONCLUSIVE');
    expect(result.evaluations).toMatchObject([
      { reason: Reason.INITIAL_STATUS_UNKNOWN, gateEventId: '10001:history', policyVersion: null },
    ]);
  });
});

describe('result', () => {
  it('records what was judged and who moved it', () => {
    const [evaluation] = run({ approvals: [cycle('APPROVED', at(10, 30))] }).evaluations;
    expect(evaluation).toMatchObject({
      gateEventId: '10001:cl:500:0',
      gateAtMs: at(11),
      gateActorType: 'APP',
      policyVersion: 1,
      policy: { name: 'Standard change', ruleDisplay: 'CAB approval before Implementing' },
      final: true,
      toleranceMs: 1000,
    });
    expect(evaluation?.key).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is identical on a repeat run', () => {
    expect(run({})).toEqual(run({}));
  });

  it('judges each gate by the version in force at that time', () => {
    const versions = [policy(), policy({ version: 2, hash: 'hash-2', effectiveFromMs: at(13) })];
    const changelog = [...implementing, moved('501', IMPLEMENTING, OPEN, at(12)), moved('502', OPEN, IMPLEMENTING, at(14))];
    const result = run({ changelog, policies: versions });
    expect(result.evaluations.map((evaluation) => evaluation.policyVersion)).toEqual([1, 2]);
  });

  it('lists an uncovered gate separately', () => {
    const result = run({ policies: [policy({ effectiveFromMs: at(12) })] });
    expect(result.headline).toBe('NOT_APPLICABLE');
    expect(result.notApplicable).toMatchObject([{ reason: Reason.NO_POLICY_VERSION_AT_GATE_TIME }]);
  });

  it('is out of scope for another project', () => {
    expect(run({ projectId: '999' }).notApplicable).toMatchObject([{ reason: Reason.OUT_OF_SCOPE }]);
  });

  it('says so when no guarded status was entered', () => {
    const result = run({ changelog: [], status: OPEN });
    expect(result.evaluations).toEqual([]);
    expect(result.notApplicable).toMatchObject([{ reason: Reason.NO_GATE_EVENT }]);
  });

  it('does not claim there was no gate when the item changed during the read', () => {
    expect(reasons({ changelog: [], status: OPEN, stable: false })).toEqual([Reason.DATA_CHANGED_DURING_READ]);
  });

  it('gives GATE_TIME_UNKNOWN, with no version, when created is missing', () => {
    const result = run({ changelog: [], created: null });
    expect(result.evaluations).toMatchObject([{ reason: Reason.GATE_TIME_UNKNOWN, policyVersion: null }]);
  });

  it('gives INITIAL_STATUS_UNKNOWN when the first status item has no from', () => {
    const changelog = [{ ...moved('500', OPEN, OPEN, at(10)), fromId: null }];
    expect(reasons({ changelog, status: OPEN })).toEqual([Reason.INITIAL_STATUS_UNKNOWN]);
  });

  it('never reports NON_COMPLIANT from a partial or unstable read', () => {
    for (const given of [{ approvalsRead: 'PARTIAL' }, { changelogRead: 'PARTIAL' }, { stable: false }] as Case[]) {
      expect(run({ ...given, approvals: [cycle('APPROVED', at(11, 20))] }).headline).toBe('INCONCLUSIVE');
    }
  });

  describe('required-step rules (plan U3)', () => {
    const REVIEW = '2';
    const { ruleId, display, gateStatusIds, includeInitialStatus } = rule;
    const stepRule = { ruleId, display, gateStatusIds, includeInitialStatus, requiredPriorStatusIds: [REVIEW] };
    const policies = [policy({ rules: [stepRule] })];
    const viaReview = [moved('400', OPEN, REVIEW, at(10)), moved('500', REVIEW, IMPLEMENTING, at(11))];

    it('is COMPLIANT when the step came before the gate, with both records as evidence', () => {
      const result = run({ policies, changelog: viaReview });
      expect(result.headline).toBe('COMPLIANT');
      expect(result.evaluations[0]?.reason).toBe(Reason.REQUIRED_STEP_BEFORE_GATE);
      expect(result.evaluations[0]?.evidence.map((item) => item.id)).toEqual(['10001:cl:500:0', '10001:cl:400:0']);
    });

    it('is NON_COMPLIANT when a complete, stable history shows the step was skipped', () => {
      expect(reasons({ policies })).toEqual([Reason.REQUIRED_STEP_SKIPPED]);
    });

    it('does not count a step taken only after the gate', () => {
      const late = [moved('500', OPEN, IMPLEMENTING, at(11)), moved('600', IMPLEMENTING, REVIEW, at(12))];
      expect(reasons({ policies, changelog: late, status: REVIEW })).toEqual([Reason.REQUIRED_STEP_SKIPPED]);
    });

    it('never says NON_COMPLIANT from a partial or unstable read', () => {
      expect(reasons({ policies, changelogRead: 'PARTIAL' })).not.toContain(Reason.REQUIRED_STEP_SKIPPED);
      expect(reasons({ policies, stable: false })).toEqual([Reason.DATA_CHANGED_DURING_READ]);
      expect(run({ policies, changelogRead: 'PARTIAL' }).headline).toBe('INCONCLUSIVE');
    });
  });
});

describe('rollUp', () => {
  it('puts the worst verdict first', () => {
    expect(rollUp(['COMPLIANT', 'NON_COMPLIANT', 'INCONCLUSIVE'])).toBe('NON_COMPLIANT');
    expect(rollUp(['COMPLIANT', 'INCONCLUSIVE'])).toBe('INCONCLUSIVE');
    expect(rollUp(['NOT_APPLICABLE', 'COMPLIANT'])).toBe('COMPLIANT');
    expect(rollUp([])).toBe('NOT_APPLICABLE');
  });
});
