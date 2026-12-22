// Plan U3: a required earlier status, in any Jira project. No approvals involved.

import { describe, expect, it } from 'vitest';
import { lookupAnchor } from './anchor.js';
import type { IssueFields, RawChangelogItem } from './events.js';
import { gateEvents, normalise } from './normalise.js';
import type { PriorStatusRule } from './policy.js';
import { evaluateStepRule } from './rule.js';
import { Reason, verdictOf } from './verdict.js';

const TO_DO = '1';
const IN_REVIEW = '2';
const DONE = '3';
const at = (hour: number, minute = 0) => Date.UTC(2026, 11, 22, hour, minute);
const iso = (ms: number) => new Date(ms).toISOString();

const rule: PriorStatusRule = {
  ruleId: 'review-before-done',
  display: 'Code review before Done',
  gateStatusIds: [DONE],
  includeInitialStatus: true,
  requiredPriorStatusIds: [IN_REVIEW],
};

const issue = (fields: Partial<IssueFields> = {}): IssueFields => ({
  issueId: '20001',
  issueKey: 'DEV-1',
  createdRaw: iso(at(8)),
  updatedRaw: iso(at(12)),
  statusId: DONE,
  projectId: '10020',
  issueTypeId: '10002',
  ...fields,
});

const moved = (historyId: string, fromId: string | null, toId: string, atMs: number): RawChangelogItem => ({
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
  changelog: RawChangelogItem[];
  complete?: boolean;
  stable?: boolean;
  fields?: Partial<IssueFields>;
  rule?: PriorStatusRule;
}

function judge({ changelog, complete = true, stable = true, fields, rule: given = rule }: Case) {
  const timeline = normalise(issue(fields), changelog, complete);
  const gate = gateEvents(timeline, given)[0];
  if (!gate) throw new Error('fixture has no gate');
  return evaluateStepRule({ rule: given, gate, lookup: lookupAnchor(timeline, gate, given.requiredPriorStatusIds), stable });
}

const reviewed = [moved('1', TO_DO, IN_REVIEW, at(9)), moved('2', IN_REVIEW, DONE, at(10))];
const skipped = [moved('1', TO_DO, DONE, at(10))];

describe('evaluateStepRule', () => {
  it('is compliant when the step happened before the gate, and cites it', () => {
    const outcome = judge({ changelog: reviewed });
    expect(outcome.reason).toBe(Reason.REQUIRED_STEP_BEFORE_GATE);
    expect(outcome.evidence.map((ref) => ref.id)).toEqual(['20001:cl:2:0', '20001:cl:1:0']);
    expect(outcome.reevaluateAtMs).toBeNull();
  });

  it('is non-compliant when a complete history never shows the step', () => {
    expect(judge({ changelog: skipped }).reason).toBe(Reason.REQUIRED_STEP_SKIPPED);
  });

  it('is non-compliant when the step came only after the gate', () => {
    const late = [moved('1', TO_DO, DONE, at(10)), moved('2', DONE, IN_REVIEW, at(11))];
    expect(judge({ changelog: late }).reason).toBe(Reason.REQUIRED_STEP_SKIPPED);
  });

  it('counts a request created in the required status', () => {
    const createdInReview = [moved('1', IN_REVIEW, DONE, at(10))];
    expect(judge({ changelog: createdInReview }).reason).toBe(Reason.REQUIRED_STEP_BEFORE_GATE);
  });

  it('is non-compliant when created directly in the gate status', () => {
    expect(judge({ changelog: [] }).reason).toBe(Reason.REQUIRED_STEP_SKIPPED);
  });

  it('accepts any one of several required statuses', () => {
    const either = { ...rule, requiredPriorStatusIds: ['7', IN_REVIEW] };
    expect(judge({ changelog: reviewed, rule: either }).reason).toBe(Reason.REQUIRED_STEP_BEFORE_GATE);
  });

  it('puts two changes in the same millisecond in the order Jira recorded them', () => {
    const sameInstant = (stepHistory: string, gateHistory: string) => [
      moved(stepHistory, TO_DO, IN_REVIEW, at(10)),
      moved(gateHistory, IN_REVIEW, DONE, at(10)),
    ];
    expect(judge({ changelog: sameInstant('500', '501') }).reason).toBe(Reason.REQUIRED_STEP_BEFORE_GATE);
    const reversed = [moved('500', TO_DO, DONE, at(10)), moved('501', DONE, IN_REVIEW, at(10))];
    expect(judge({ changelog: reversed }).reason).toBe(Reason.REQUIRED_STEP_SKIPPED);
  });

  it('cannot tell when the history is only partly read', () => {
    expect(judge({ changelog: skipped, complete: false }).reason).toBe(Reason.REQUIRED_STEP_UNOBSERVABLE);
  });

  it('cannot tell when the starting status is unknown and the step was not seen', () => {
    expect(judge({ changelog: [moved('1', null, DONE, at(10))] }).reason).toBe(Reason.REQUIRED_STEP_UNOBSERVABLE);
  });

  it('cannot tell when a step time is unreadable', () => {
    const undated = [{ ...moved('1', TO_DO, IN_REVIEW, at(9)), createdRaw: 'sometime' }, moved('2', IN_REVIEW, DONE, at(10))];
    expect(judge({ changelog: undated }).reason).toBe(Reason.REQUIRED_STEP_UNOBSERVABLE);
  });

  it('does not accuse when the request changed while it was read', () => {
    expect(judge({ changelog: skipped, stable: false }).reason).toBe(Reason.DATA_CHANGED_DURING_READ);
  });

  it('never gives NON_COMPLIANT without a complete, stable read', () => {
    for (const changelog of [reviewed, skipped, [], [moved('1', null, DONE, at(10))]]) {
      for (const complete of [true, false]) {
        for (const stable of [true, false]) {
          // An unread history with no changes shows no gate at all, so there is nothing to judge.
          if (!complete && changelog.length === 0) continue;
          const { reason } = judge({ changelog, complete, stable });
          if (verdictOf(reason) === 'NON_COMPLIANT') expect({ complete, stable }).toEqual({ complete: true, stable: true });
        }
      }
    }
  });
});
