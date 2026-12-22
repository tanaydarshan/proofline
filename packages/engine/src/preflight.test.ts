// Pre-flight (plan U2): "Ready to start?" before the gate. Never NON_COMPLIANT, never final.

import { describe, expect, it } from 'vitest';
import type { ApprovalCycle, Decision } from './approvals.js';
import type { EvaluationInput } from './evaluation.js';
import type { RawChangelogItem } from './events.js';
import type { ApprovalRule, PolicyVersion, PriorStatusRule } from './policy.js';
import { preflight } from './preflight.js';
import type { Completeness, SourceName, SourceRetrieval } from './retrieval.js';
import { Reason } from './verdict.js';

const at = (hour: number, minute = 0) => Date.UTC(2026, 11, 22, hour, minute);
const iso = (ms: number) => new Date(ms).toISOString();
const NOW = at(18);
const OPEN = '1';
const REVIEW = '2';
const IMPLEMENTING = '3';

const approvalRule: ApprovalRule = {
  ruleId: 'cab-before-implement',
  display: 'CAB approval before Implementing',
  gateStatusIds: [IMPLEMENTING],
  includeInitialStatus: true,
  approvalName: 'CAB approval',
  windowMs: null,
};
const stepRule: PriorStatusRule = {
  ruleId: 'review-before-implement',
  display: 'Review before Implementing',
  gateStatusIds: [IMPLEMENTING],
  includeInitialStatus: true,
  requiredPriorStatusIds: [REVIEW],
};

function policy(fields: Partial<PolicyVersion> = {}): PolicyVersion {
  return {
    policyId: 'standard-change',
    name: 'Standard change',
    status: 'ACTIVE',
    clockToleranceMs: 1000,
    scope: { projectIds: ['10010'], issueTypeIds: [] },
    rules: [approvalRule],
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
  authorAccountType: 'atlassian',
});

const cycle = (decision: Decision, completedMs: number | null = null, id = '7'): ApprovalCycle => ({
  approvalId: id,
  name: 'CAB approval',
  decision,
  createdMs: at(10),
  completedMs,
  approvers: [],
  evidenceId: `approval:${id}`,
});

interface Case {
  changelog?: RawChangelogItem[];
  approvals?: ApprovalCycle[];
  status?: string;
  approvalsRead?: Completeness;
  changelogRead?: Completeness;
  stable?: boolean;
  policies?: PolicyVersion[];
}

function input({
  changelog = [],
  approvals = [],
  status = OPEN,
  approvalsRead = 'COMPLETE',
  changelogRead = 'COMPLETE',
  stable = true,
  policies = [policy()],
}: Case): EvaluationInput {
  const source = (name: SourceName, completeness: Completeness): SourceRetrieval => ({
    source: name,
    completeness,
    pagesRead: 1,
    items: 0,
    failures: [],
  });
  return {
    issue: {
      issueId: '10001',
      issueKey: 'CHG-5',
      createdRaw: iso(at(9)),
      updatedRaw: iso(at(12)),
      statusId: status,
      projectId: '10010',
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
    engineVersion: 'test',
  };
}

const run = (given: Case) => preflight(input(given), NOW);
const reasons = (given: Case) => run(given).evaluations.map((evaluation) => evaluation.reason);

describe('preflight', () => {
  it('is ready when the approval is complete, citing it', () => {
    const result = run({ approvals: [cycle('APPROVED', at(11))] });
    expect(result.mode).toBe('PREFLIGHT');
    expect(result.headline).toBe('COMPLIANT');
    expect(result.evaluations[0]?.reason).toBe(Reason.READY_APPROVED);
    expect(result.evaluations[0]?.evidence[0]).toMatchObject({ kind: 'APPROVAL', id: 'approval:7', atMs: at(11) });
  });

  it('is not ready while the approval is pending, declined or missing', () => {
    expect(reasons({ approvals: [cycle('PENDING')] })).toEqual([Reason.NOT_READY_PENDING]);
    expect(reasons({ approvals: [cycle('DECLINED', at(11))] })).toEqual([Reason.NOT_READY_DECLINED]);
    expect(reasons({})).toEqual([Reason.NOT_READY_NO_APPROVAL]);
  });

  it('prefers a newer pending cycle over an older declined one', () => {
    expect(reasons({ approvals: [cycle('DECLINED', at(10), '1'), cycle('PENDING', null, '2')] })).toEqual([
      Reason.NOT_READY_PENDING,
    ]);
  });

  it('never says NON_COMPLIANT and is never final', () => {
    const cases: Case[] = [
      {},
      { approvals: [cycle('PENDING')] },
      { approvals: [cycle('DECLINED', at(11))] },
      { approvalsRead: 'PARTIAL' },
      { approvalsRead: 'FAILED' },
      { stable: false },
      { policies: [policy({ rules: [stepRule] })] },
    ];
    for (const given of cases) {
      const result = run(given);
      expect(result.headline).not.toBe('NON_COMPLIANT');
      expect(result.evaluations.every((evaluation) => !evaluation.final && evaluation.verdict !== 'NON_COMPLIANT')).toBe(true);
    }
  });

  it('says it cannot tell when approvals were not fully read, unless one already counts', () => {
    expect(reasons({ approvalsRead: 'FAILED' })).toEqual([Reason.APPROVAL_UNREADABLE]);
    expect(reasons({ approvalsRead: 'PARTIAL' })).toEqual([Reason.APPROVAL_RETRIEVAL_INCOMPLETE]);
    expect(reasons({ approvalsRead: 'PARTIAL', approvals: [cycle('APPROVED', at(11))] })).toEqual([Reason.READY_APPROVED]);
    expect(reasons({ stable: false, approvals: [cycle('APPROVED', at(11))] })).toEqual([Reason.DATA_CHANGED_DURING_READ]);
  });

  it('lets a window rule start now', () => {
    const emergency = policy({ rules: [{ ...approvalRule, windowMs: 24 * 3600_000 }] });
    expect(reasons({ policies: [emergency] })).toEqual([Reason.READY_WITHIN_WINDOW]);
  });

  it('answers required-step rules from the history', () => {
    const policies = [policy({ rules: [stepRule] })];
    expect(reasons({ policies })).toEqual([Reason.NOT_READY_STEP_MISSING]);
    expect(reasons({ policies, changelog: [moved('400', OPEN, REVIEW, at(10))], status: REVIEW })).toEqual([
      Reason.READY_STEP_DONE,
    ]);
    expect(reasons({ policies, changelogRead: 'PARTIAL' })).toEqual([Reason.REQUIRED_STEP_UNOBSERVABLE]);
  });

  it('skips rules whose guarded status the request is already in', () => {
    const result = run({ status: IMPLEMENTING, changelog: [moved('500', OPEN, IMPLEMENTING, at(11))] });
    expect(result.evaluations).toEqual([]);
    expect(result.headline).toBe('NOT_APPLICABLE');
  });

  it('leaves out requests the policy does not cover, and policies not yet in force', () => {
    expect(run({ policies: [policy({ scope: { projectIds: ['99'], issueTypeIds: [] } })] }).notApplicable[0]?.reason).toBe(
      Reason.OUT_OF_SCOPE,
    );
    expect(run({ policies: [policy({ effectiveFromMs: at(20) })] }).notApplicable[0]?.reason).toBe(
      Reason.NO_POLICY_VERSION_AT_GATE_TIME,
    );
  });

  it('does not count an approval completed in the future of the read', () => {
    expect(reasons({ approvals: [cycle('APPROVED', at(19))] })).toEqual([Reason.NOT_READY_NO_APPROVAL]);
  });
});
