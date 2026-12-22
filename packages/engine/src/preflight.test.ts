// Plan U2: "Ready to start?" answered before any work has happened. Never stored, never NON_COMPLIANT.

import { describe, expect, it } from 'vitest';
import type { ApprovalCycle, Decision } from './approvals.js';
import type { EvaluationInput } from './evaluation.js';
import type { RawChangelogItem } from './events.js';
import type { ApprovalRule, PolicyRule, PolicyVersion } from './policy.js';
import { preflight, preflightAll } from './preflight.js';
import type { Completeness, SourceName, SourceRetrieval } from './retrieval.js';
import { preflightText, Reason } from './verdict.js';

const at = (hour: number, minute = 0) => Date.UTC(2026, 11, 22, hour, minute);
const iso = (ms: number) => new Date(ms).toISOString();
const utc = (ms: number) => iso(ms).slice(11, 16);
const NOW = at(11);
const AWAITING = '2';
const IMPLEMENTING = '3';

const rule: ApprovalRule = {
  ruleId: 'cab-before-implement',
  display: 'CAB approval before Implementing',
  gateStatusIds: [IMPLEMENTING],
  includeInitialStatus: true,
  approvalName: 'CAB approval',
  windowMs: null,
};

function policy(rules: PolicyRule[] = [rule], fields: Partial<PolicyVersion> = {}): PolicyVersion {
  return {
    policyId: 'standard-change',
    name: 'Standard change',
    status: 'ACTIVE',
    clockToleranceMs: 1000,
    scope: { projectIds: ['10010'], issueTypeIds: ['10041'] },
    rules,
    version: 1,
    hash: 'hash-1',
    publishedAtMs: at(1),
    effectiveFromMs: Date.UTC(2026, 0, 1),
    ...fields,
  };
}

const cycle = (decision: Decision, completedMs: number | null, name = 'CAB approval'): ApprovalCycle => ({
  approvalId: '7',
  name,
  decision,
  createdMs: at(9),
  completedMs,
  approvers: [],
  evidenceId: 'approval:7',
});

const entered = (historyId: string, fromId: string, toId: string, atMs: number): RawChangelogItem => ({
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

interface Case {
  approvals?: ApprovalCycle[];
  policies?: PolicyVersion[];
  gate?: string;
  approvalsRead?: Completeness;
  changelogRead?: Completeness;
  stable?: boolean;
  projectId?: string;
  changelog?: RawChangelogItem[];
}

function input({
  approvals = [],
  policies = [policy()],
  approvalsRead = 'COMPLETE',
  changelogRead = 'COMPLETE',
  stable = true,
  projectId = '10010',
  changelog = [entered('1', '1', AWAITING, at(9))],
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
      createdRaw: iso(at(8)),
      updatedRaw: iso(at(9)),
      statusId: AWAITING,
      projectId,
      issueTypeId: '10041',
    },
    changelog,
    approvals,
    retrieval: {
      issueId: '10001',
      identity: 'USER',
      startedAtMs: NOW,
      finishedAtMs: NOW,
      updatedAtStartRaw: iso(at(9)),
      updatedAtEndRaw: iso(at(9)),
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

const ask = (given: Case, gate = IMPLEMENTING) => preflight(input(given), gate, NOW);

const IN_REVIEW = '4';
const DONE = '6';
const stepRule: PolicyRule = {
  ruleId: 'review-before-done',
  display: 'In Review before Done',
  gateStatusIds: [DONE],
  includeInitialStatus: true,
  requiredPriorStatusIds: [IN_REVIEW],
};
const STEP_TAKEN = [
  entered('1', '1', AWAITING, at(9)),
  entered('2', AWAITING, IN_REVIEW, at(10)),
  entered('3', IN_REVIEW, AWAITING, at(10, 30)),
];

/** The one sentence a user sees for the first evaluation. */
function sentence(given: Case): string {
  const [evaluation] = ask(given).evaluations;
  if (!evaluation) throw new Error('no evaluation');
  const facts = evaluation.preflight ?? { approvalName: 'CAB approval', approvalCompletedAtMs: null };
  return preflightText(evaluation.reason, facts, utc);
}

describe('the plan wording', () => {
  it('an approved cycle is ready to start', () => {
    const result = ask({ approvals: [cycle('APPROVED', at(10, 30))] });
    expect(result.headline).toBe('COMPLIANT');
    expect(sentence({ approvals: [cycle('APPROVED', at(10, 30))] })).toBe(
      'Ready to start: CAB approval complete at 10:30',
    );
  });

  it('a pending cycle is not ready yet', () => {
    expect(ask({ approvals: [cycle('PENDING', null)] }).headline).toBe('INCONCLUSIVE');
    expect(sentence({ approvals: [cycle('PENDING', null)] })).toBe('Not ready yet: CAB approval is pending');
  });

  it('no cycle is not ready yet', () => {
    expect(sentence({})).toBe('Not ready yet: no CAB approval found');
  });

  it('a declined cycle is not ready yet', () => {
    expect(sentence({ approvals: [cycle('DECLINED', at(10))] })).toBe('Not ready yet: CAB approval was declined');
  });

  it('ignores an approval with another name', () => {
    expect(sentence({ approvals: [cycle('APPROVED', at(10), 'Legal')] })).toBe('Not ready yet: no CAB approval found');
  });
});

describe('what it will not claim', () => {
  it('cannot tell when the approvals were only partly or not read', () => {
    expect(sentence({ approvalsRead: 'PARTIAL' })).toMatch(/^Can't tell yet: /);
    expect(sentence({ approvalsRead: 'FAILED' })).toMatch(/^Can't tell yet: /);
  });

  it('cannot tell when the approval time is too close to now', () => {
    expect(sentence({ approvals: [cycle('APPROVED', NOW - 500)] })).toMatch(/^Can't tell yet: /);
  });

  it('cannot tell when the history was only partly read', () => {
    const result = ask({ approvals: [cycle('APPROVED', at(10))], changelogRead: 'PARTIAL' });
    expect(result.headline).toBe('INCONCLUSIVE');
  });

  it('cannot tell about a required step when the history was only partly read', () => {
    const result = ask({ policies: [policy([stepRule])], changelogRead: 'PARTIAL' }, DONE);
    expect(result.evaluations).toMatchObject([{ verdict: 'INCONCLUSIVE' }]);
    expect(result.evaluations[0]?.reason).not.toBe(Reason.PREFLIGHT_REQUIRED_STEP_MISSING);
  });

  it('does not call a missing step "not ready" from a read that changed under it', () => {
    const result = ask({ policies: [policy([stepRule])], stable: false }, DONE);
    expect(result.evaluations).toMatchObject([{ reason: Reason.DATA_CHANGED_DURING_READ }]);
  });

  it('is never NON_COMPLIANT, and never final, for any shape of evidence', () => {
    const cycles = [[], [cycle('PENDING', null)], [cycle('DECLINED', at(10))], [cycle('APPROVED', at(10))],
      [cycle('APPROVED', at(12))], [cycle('APPROVED', null)], [cycle('UNKNOWN', null)]];
    const anchored: ApprovalRule = { ...rule, anchor: { kind: 'STATUS_ENTERED', statusIds: ['9'] } };
    const windowed: ApprovalRule = { ...rule, windowMs: 3_600_000 };
    for (const approvals of cycles) {
      for (const rules of [[rule], [anchored], [windowed]]) {
        for (const approvalsRead of ['COMPLETE', 'PARTIAL', 'FAILED'] as Completeness[]) {
          for (const stable of [true, false]) {
            for (const changelogRead of ['COMPLETE', 'PARTIAL'] as Completeness[]) {
              const result = ask({ approvals, policies: [policy(rules)], approvalsRead, stable, changelogRead });
              expect(result.mode).toBe('PREFLIGHT');
              expect(result.headline).not.toBe('NON_COMPLIANT');
              for (const evaluation of result.evaluations) {
                expect(evaluation.verdict).not.toBe('NON_COMPLIANT');
                expect(evaluation.final).toBe(false);
              }
            }
          }
        }
      }
    }
  });
});

describe('required steps (plan U3)', () => {
  it('is ready when the required step is in the history, and links to it', () => {
    const result = ask({ policies: [policy([stepRule])], changelog: [...STEP_TAKEN] }, DONE);
    expect(result.headline).toBe('COMPLIANT');
    expect(result.evaluations).toMatchObject([
      { reason: Reason.PREFLIGHT_STEP_DONE, final: false, evidence: [{ id: '10001:cl:2:0', kind: 'CHANGELOG' }] },
    ]);
    expect(preflightText(Reason.PREFLIGHT_STEP_DONE, { approvalName: '', approvalCompletedAtMs: null }, utc)).toBe(
      'Ready to start: the required earlier step is done',
    );
  });

  it('is not ready yet, never a breach, when the step has not happened', () => {
    const result = ask({ policies: [policy([stepRule])] }, DONE);
    expect(result.headline).toBe('INCONCLUSIVE');
    expect(result.evaluations).toMatchObject([{ reason: Reason.PREFLIGHT_REQUIRED_STEP_MISSING }]);
  });
});

describe('every guarded status at once', () => {
  it('asks about each status a policy guards, except the one the request is in now', () => {
    const awaitingRule: ApprovalRule = { ...rule, ruleId: 'cab-before-awaiting', gateStatusIds: [AWAITING] };
    const result = preflightAll(
      input({ approvals: [cycle('PENDING', null)], policies: [policy([rule, awaitingRule, stepRule])] }),
      NOW,
    );
    expect(result.mode).toBe('PREFLIGHT');
    expect(result.evaluations.map((evaluation) => [evaluation.ruleId, evaluation.reason])).toEqual([
      ['cab-before-implement', Reason.PREFLIGHT_APPROVAL_PENDING],
      ['review-before-done', Reason.PREFLIGHT_REQUIRED_STEP_MISSING],
    ]);
    expect(result.headline).toBe('INCONCLUSIVE');
  });

  it('leaves out policies that do not cover the request', () => {
    const elsewhere = policy([stepRule], {
      policyId: 'dev-review',
      scope: { projectIds: ['10202'], issueTypeIds: ['10041'] },
    });
    const result = preflightAll(input({ approvals: [cycle('PENDING', null)], policies: [policy(), elsewhere] }), NOW);
    expect(result.evaluations.map((evaluation) => evaluation.policyId)).toEqual(['standard-change']);
    expect(result.notApplicable).toEqual([]);
  });

  it('says nothing is guarded when there is no policy', () => {
    const result = preflightAll(input({ policies: [] }), NOW);
    expect(result.evaluations).toEqual([]);
    expect(result.headline).toBe('NOT_APPLICABLE');
    expect(result.notApplicable).toMatchObject([{ reason: Reason.NO_POLICY_VERSION_AT_GATE_TIME }]);
  });
});

describe('what it checks against', () => {
  it('treats the approval as needed before starting, even for a rule with a window', () => {
    const windowed: ApprovalRule = { ...rule, windowMs: 86_400_000 };
    expect(sentence({ approvals: [cycle('PENDING', null)], policies: [policy([windowed])] })).toBe(
      'Not ready yet: CAB approval is pending',
    );
  });

  it('wants the earlier step first when the rule has an anchor', () => {
    const anchored: ApprovalRule = { ...rule, anchor: { kind: 'STATUS_ENTERED', statusIds: ['9'] } };
    expect(sentence({ approvals: [cycle('APPROVED', at(10))], policies: [policy([anchored])] })).toBe(
      'Not ready yet: the step before CAB approval has not happened',
    );
    const done = [entered('1', '1', '9', at(10, 30)), entered('2', '9', AWAITING, at(10, 40))];
    expect(sentence({ approvals: [cycle('APPROVED', at(10))], policies: [policy([anchored])], changelog: done })).toBe(
      'Not ready yet: CAB approval was given before an earlier step it must follow',
    );
    expect(sentence({ approvals: [cycle('APPROVED', at(10, 45))], policies: [policy([anchored])], changelog: done })).toBe(
      'Ready to start: CAB approval complete at 10:45',
    );
  });

  it('says so when no policy guards the status, or none covers it yet or here', () => {
    const reasonOf = (given: Case, gate = IMPLEMENTING) => ask(given, gate).notApplicable.map((record) => record.reason);
    expect(reasonOf({}, '99')).toEqual([Reason.NO_GATE_EVENT]);
    expect(reasonOf({ policies: [] })).toEqual([Reason.NO_POLICY_VERSION_AT_GATE_TIME]);
    expect(reasonOf({ policies: [policy([rule], { effectiveFromMs: at(12) })] })).toEqual([
      Reason.NO_POLICY_VERSION_AT_GATE_TIME,
    ]);
    expect(reasonOf({ projectId: '999' })).toEqual([Reason.OUT_OF_SCOPE]);
    expect(ask({}, '99').headline).toBe('NOT_APPLICABLE');
  });
});

describe('result', () => {
  const approved = { approvals: [cycle('APPROVED', at(10, 30))] };

  it('carries what the screens need, without the made-up gate event', () => {
    const [evaluation] = ask(approved).evaluations;
    expect(evaluation).toMatchObject({
      issueKey: 'CHG-5',
      policyVersion: 1,
      ruleId: 'cab-before-implement',
      gateAtMs: NOW,
      verdict: 'COMPLIANT',
      reason: Reason.PREFLIGHT_APPROVED,
      reevaluateAtMs: null,
      preflight: { approvalName: 'CAB approval', approvalCompletedAtMs: at(10, 30) },
      policy: { name: 'Standard change', ruleDisplay: 'CAB approval before Implementing' },
    });
    expect(evaluation?.evidence.map((ref) => ref.id)).toEqual(['approval:7']);
  });

  it('reports the latest approval when there are several', () => {
    const several = { approvals: [cycle('APPROVED', at(9, 30)), cycle('APPROVED', at(10, 30))] };
    expect(ask(several).evaluations[0]?.preflight?.approvalCompletedAtMs).toBe(at(10, 30));
  });

  it('does not change its input and gives the same answer twice', () => {
    const given = input(approved);
    const before = JSON.stringify(given);
    const first = preflight(given, IMPLEMENTING, NOW);
    expect(JSON.stringify(given)).toBe(before);
    expect(preflight(given, IMPLEMENTING, NOW)).toEqual(first);
  });
});
