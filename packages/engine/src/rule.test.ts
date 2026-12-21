// Blueprint 13.3, boundary rows 1 to 23, as reason codes.
// G is the gate time, D = G + 24 h, the tolerance is 1,000 ms unless stated.

import { describe, expect, it } from 'vitest';
import { lookupAnchor } from './anchor.js';
import type { ApprovalCycle, Decision } from './approvals.js';
import type { IssueFields, RawChangelogItem } from './events.js';
import { gateEvents, normalise } from './normalise.js';
import type { ApprovalRule } from './policy.js';
import type { Completeness } from './retrieval.js';
import { evaluateRule } from './rule.js';
import { Reason, verdictOf, type ReasonCode } from './verdict.js';

const G = Date.UTC(2026, 11, 21, 11);
const DAY = 86_400_000;
const D = G + DAY;
const LATER = D + 7 * DAY;
const iso = (ms: number) => new Date(ms).toISOString();

const issue: IssueFields = {
  issueId: '10001',
  issueKey: 'CHG-1',
  createdRaw: iso(G - 3 * DAY),
  updatedRaw: iso(G),
  statusId: '3',
  projectId: '10010',
  issueTypeId: '10041',
};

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

const cycle = (decision: Decision, completedMs: number | null, name = 'CAB approval'): ApprovalCycle => ({
  approvalId: '7',
  name,
  decision,
  createdMs: G - 2 * DAY,
  completedMs,
  approvers: [],
  evidenceId: 'approval:7',
});
const approved = (completedMs: number | null) => [cycle('APPROVED', completedMs)];
const pending = [cycle('PENDING', null)];

interface Case {
  approvals?: ApprovalCycle[];
  window?: number | null;
  now?: number;
  tolerance?: number;
  completeness?: Completeness;
  stable?: boolean;
  anchorAt?: number | 'never';
  changelogComplete?: boolean;
}

function run({
  approvals = [],
  window = null,
  now = LATER,
  tolerance = 1000,
  completeness = 'COMPLETE',
  stable = true,
  anchorAt,
  changelogComplete = true,
}: Case) {
  const rule: ApprovalRule = {
    ruleId: 'cab',
    display: 'CAB approval before Implementing',
    gateStatusIds: ['3'],
    includeInitialStatus: true,
    approvalName: 'CAB approval',
    windowMs: window,
    ...(anchorAt === undefined ? {} : { anchor: { kind: 'STATUS_ENTERED', statusIds: ['2'] } }),
  };
  const changelog =
    typeof anchorAt === 'number'
      ? [entered('1', '1', '2', anchorAt), entered('2', '2', '3', G)]
      : [entered('2', '1', '3', G)];
  const timeline = normalise(issue, changelog, changelogComplete);
  const gate = gateEvents(timeline, rule)[0];
  if (!gate) throw new Error('fixture has no gate');
  return evaluateRule({
    rule,
    gate,
    anchor: rule.anchor ? lookupAnchor(timeline, gate, rule.anchor.statusIds) : null,
    approvals,
    approvalsCompleteness: completeness,
    stable,
    toleranceMs: tolerance,
    nowMs: now,
  });
}

const reasonOf = (input: Case): ReasonCode => run(input).reason;

describe('boundary rows 1 to 10', () => {
  it.each([
    [1, G - 5000, null, Reason.APPROVED_BEFORE_GATE],
    [2, G - 1001, null, Reason.APPROVED_BEFORE_GATE],
    [3, G - 1000, null, Reason.ORDERING_AMBIGUOUS],
    [4, G, null, Reason.ORDERING_AMBIGUOUS],
    [5, G + 1000, null, Reason.ORDERING_AMBIGUOUS],
    [6, G + 1001, DAY, Reason.APPROVED_WITHIN_WINDOW],
    [7, G + 1001, null, Reason.GATE_BEFORE_APPROVAL],
    [8, D - 1001, DAY, Reason.APPROVED_WITHIN_WINDOW],
    [9, D - 1000, DAY, Reason.ORDERING_AMBIGUOUS],
    [9, D, DAY, Reason.ORDERING_AMBIGUOUS],
    [9, D + 1000, DAY, Reason.ORDERING_AMBIGUOUS],
    [10, D + 1001, DAY, Reason.APPROVED_AFTER_WINDOW],
  ])('row %i: approved at %i', (_row, completed, window, expected) => {
    expect(reasonOf({ approvals: approved(completed), window })).toBe(expected);
  });
});

describe('boundary rows 11 to 18', () => {
  it('row 11: late approval but approvals PARTIAL', () => {
    expect(reasonOf({ approvals: approved(D + 1001), window: DAY, completeness: 'PARTIAL' })).toBe(
      Reason.APPROVAL_RETRIEVAL_INCOMPLETE,
    );
  });

  it('row 12: window still open, with the time to check again', () => {
    expect(run({ approvals: pending, window: DAY, now: D + 1000 })).toMatchObject({
      reason: Reason.WINDOW_OPEN,
      reevaluateAtMs: D + 1001,
    });
  });

  it('row 13: window expired with the cycle pending', () => {
    expect(run({ approvals: pending, window: DAY, now: D + 1001 })).toMatchObject({
      reason: Reason.WINDOW_EXPIRED_WITHOUT_APPROVAL,
      reevaluateAtMs: null,
    });
  });

  it('row 14: no cycle at all', () => {
    expect(reasonOf({ window: DAY, now: D + 1001 })).toBe(Reason.APPROVAL_ABSENT_UNPROVEN);
  });

  it('row 15: pending, checked within the tolerance of the gate', () => {
    expect(reasonOf({ approvals: pending, now: G + 1000 })).toBe(Reason.ORDERING_AMBIGUOUS);
  });

  it('row 16: pending after the gate', () => {
    expect(reasonOf({ approvals: pending, now: G + 1001 })).toBe(Reason.APPROVAL_NOT_COMPLETED_AT_GATE);
  });

  it('row 17: approved without a completion time', () => {
    for (const window of [null, DAY]) {
      expect(reasonOf({ approvals: approved(null), window })).toBe(Reason.TIMESTAMP_MISSING);
    }
  });

  it('row 18: no tolerance', () => {
    const at = (completed: number) => reasonOf({ approvals: approved(completed), tolerance: 0 });
    expect(at(G)).toBe(Reason.ORDERING_AMBIGUOUS);
    expect(at(G - 1)).toBe(Reason.APPROVED_BEFORE_GATE);
    expect(at(G + 1)).toBe(Reason.GATE_BEFORE_APPROVAL);
  });
});

describe('boundary rows 19 to 23: anchor', () => {
  const anchorAt = G - 3_600_000;

  it('row 19: approved before the anchor', () => {
    expect(reasonOf({ approvals: approved(anchorAt - 5000), anchorAt })).toBe(Reason.APPROVAL_PREDATES_ANCHOR);
  });

  it('row 20: anchor never entered', () => {
    expect(reasonOf({ approvals: approved(G - 5000), anchorAt: 'never' })).toBe(Reason.ANCHOR_NEVER_OCCURRED);
  });

  it('row 21: anchor unobservable although an approval qualifies', () => {
    expect(reasonOf({ approvals: approved(G - 5000), anchorAt, changelogComplete: false })).toBe(
      Reason.ANCHOR_UNOBSERVABLE,
    );
  });

  it('row 22: anchor never entered, approvals PARTIAL', () => {
    expect(reasonOf({ anchorAt: 'never', completeness: 'PARTIAL' })).toBe(Reason.APPROVAL_RETRIEVAL_INCOMPLETE);
  });

  it('row 23: anchor never entered, read unstable', () => {
    expect(reasonOf({ anchorAt: 'never', stable: false })).toBe(Reason.DATA_CHANGED_DURING_READ);
  });
});

describe('other decisions', () => {
  it('counts a declined cycle as present, not absent', () => {
    expect(reasonOf({ approvals: [cycle('DECLINED', G - 5000)] })).toBe(Reason.APPROVAL_NOT_COMPLETED_AT_GATE);
  });

  it('ignores a cycle with another name', () => {
    expect(reasonOf({ approvals: [cycle('APPROVED', G - 5000, 'Legal')] })).toBe(Reason.APPROVAL_ABSENT_UNPROVEN);
  });

  it('accepts any qualifying cycle among several', () => {
    expect(reasonOf({ approvals: [...approved(G + 5000), ...approved(G - 5000)] })).toBe(Reason.APPROVED_BEFORE_GATE);
  });

  it('is unreadable when the approvals failed or the decision is unrecognised', () => {
    expect(reasonOf({ completeness: 'FAILED' })).toBe(Reason.APPROVAL_UNREADABLE);
    expect(reasonOf({ approvals: [cycle('UNKNOWN', null)] })).toBe(Reason.APPROVAL_UNREADABLE);
  });

  it('cites the gate and the approval it used', () => {
    expect(run({ approvals: approved(G - 5000) }).evidence.map((ref) => ref.id)).toEqual([
      '10001:cl:2:0',
      'approval:7',
    ]);
  });
});

describe('never NON_COMPLIANT without complete, stable approvals', () => {
  const sets = [[], pending, [cycle('DECLINED', G)], approved(G - 2 * DAY), approved(G + 5000), approved(D + 5000)];
  const reads: [Completeness, boolean][] = [
    ['PARTIAL', true],
    ['FAILED', true],
    ['COMPLETE', false],
  ];

  it('holds for every cycle shape, window, anchor and time', () => {
    for (const [completeness, stable] of reads) {
      for (const approvals of sets) {
        for (const window of [null, DAY]) {
          for (const anchorAt of [undefined, G - 3_600_000, 'never' as const]) {
            for (const now of [G, G + 5000, LATER]) {
              const reason = reasonOf({ approvals, window, anchorAt, now, completeness, stable });
              expect(verdictOf(reason), reason).not.toBe('NON_COMPLIANT');
            }
          }
        }
      }
    }
  });
});
