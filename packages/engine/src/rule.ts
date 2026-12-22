// One approval rule at one gate (blueprint 6.6). Every NON_COMPLIANT answer sits below the
// checks for complete and stable approvals.

import type { AnchorLookup } from './anchor.js';
import type { ApprovalCycle } from './approvals.js';
import { classifyApproval } from './classify.js';
import type { EvidenceRef } from './evaluation.js';
import type { CanonicalEvent, EpochMs } from './events.js';
import type { ApprovalRule, PriorStatusRule } from './policy.js';
import type { Completeness } from './retrieval.js';
import { Reason, type ReasonCode } from './verdict.js';

export interface RuleContext {
  rule: ApprovalRule;
  gate: CanonicalEvent;
  /** null when the rule has no anchor. */
  anchor: AnchorLookup | null;
  approvals: ApprovalCycle[];
  approvalsCompleteness: Completeness;
  stable: boolean;
  toleranceMs: number;
  nowMs: EpochMs;
}

export interface RuleOutcome {
  reason: ReasonCode;
  evidence: EvidenceRef[];
  reevaluateAtMs: EpochMs | null;
}

export function gateEvidence(gate: CanonicalEvent): EvidenceRef {
  const initial = gate.kind === 'STATUS_ENTERED' && gate.origin === 'INITIAL';
  return {
    kind: initial ? 'ISSUE_FIELD' : 'CHANGELOG',
    id: gate.id,
    atMs: gate.atMs,
    note: initial ? 'Created in the guarded status' : 'Entered the guarded status',
  };
}

function approvalEvidence(cycle: ApprovalCycle): EvidenceRef {
  return {
    kind: 'APPROVAL',
    id: cycle.evidenceId,
    atMs: cycle.completedMs,
    note: `${cycle.name}: ${cycle.decision.toLowerCase()}`,
  };
}

/** Why a negative answer cannot be given from this read, if it cannot. */
function unproven({ approvalsCompleteness, stable }: RuleContext): ReasonCode | null {
  if (approvalsCompleteness !== 'COMPLETE') return Reason.APPROVAL_RETRIEVAL_INCOMPLETE;
  return stable ? null : Reason.DATA_CHANGED_DURING_READ;
}

export function evaluateRule(context: RuleContext): RuleOutcome {
  const { rule, gate, anchor, approvals, approvalsCompleteness, toleranceMs, nowMs } = context;
  const named = approvals.filter((cycle) => cycle.name === rule.approvalName);
  const evidence = [gateEvidence(gate), ...named.map(approvalEvidence)];
  if (anchor?.kind === 'FOUND') {
    evidence.push({ kind: 'CHANGELOG', id: anchor.eventId, atMs: anchor.atMs, note: 'Entered the earlier step' });
  }
  const answer = (reason: ReasonCode, reevaluateAtMs: EpochMs | null = null): RuleOutcome => ({
    reason,
    evidence,
    reevaluateAtMs,
  });

  const gateMs = gate.atMs;
  if (gateMs === null) return answer(Reason.GATE_TIME_UNKNOWN);
  if (anchor?.kind === 'UNOBSERVABLE') return answer(Reason.ANCHOR_UNOBSERVABLE);
  if (approvalsCompleteness === 'FAILED') return answer(Reason.APPROVAL_UNREADABLE);
  if (anchor?.kind === 'NEVER') return answer(unproven(context) ?? Reason.ANCHOR_NEVER_OCCURRED);

  const approved = named.filter((cycle) => cycle.decision === 'APPROVED');
  const anchorMs = anchor?.kind === 'FOUND' ? anchor.atMs : null;
  const timings = approved.flatMap((cycle) =>
    cycle.completedMs === null
      ? []
      : [classifyApproval(cycle.completedMs, gateMs, rule.windowMs, anchorMs, toleranceMs)],
  );

  // One qualifying cycle is enough, even if other pages were not read.
  if (timings.includes('BEFORE_GATE')) return answer(Reason.APPROVED_BEFORE_GATE);
  if (timings.includes('WITHIN_WINDOW')) return answer(Reason.APPROVED_WITHIN_WINDOW);

  if (timings.includes('AMBIGUOUS')) return answer(Reason.ORDERING_AMBIGUOUS);
  if (approved.some((cycle) => cycle.completedMs === null)) return answer(Reason.TIMESTAMP_MISSING);
  if (named.some((cycle) => cycle.decision === 'UNKNOWN')) return answer(Reason.APPROVAL_UNREADABLE);

  if (rule.windowMs !== null) {
    const closesAtMs = gateMs + rule.windowMs + toleranceMs;
    if (nowMs <= closesAtMs) return answer(Reason.WINDOW_OPEN, closesAtMs + 1);
  }

  const blocked = unproven(context);
  if (blocked) return answer(blocked);

  if (timings.includes('AFTER_GATE_NO_WINDOW')) return answer(Reason.GATE_BEFORE_APPROVAL);
  if (timings.includes('AFTER_WINDOW')) return answer(Reason.APPROVED_AFTER_WINDOW);
  if (timings.includes('PREDATES_ANCHOR')) return answer(Reason.APPROVAL_PREDATES_ANCHOR);

  // Only pending or declined cycles can be left here.
  if (named.length === 0) return answer(Reason.APPROVAL_ABSENT_UNPROVEN);
  if (rule.windowMs !== null) return answer(Reason.WINDOW_EXPIRED_WITHOUT_APPROVAL);
  if (nowMs <= gateMs + toleranceMs) return answer(Reason.ORDERING_AMBIGUOUS);
  return answer(Reason.APPROVAL_NOT_COMPLETED_AT_GATE);
}

export interface StepContext {
  rule: PriorStatusRule;
  gate: CanonicalEvent;
  lookup: AnchorLookup;
  stable: boolean;
}

/**
 * A required earlier status, in any project (plan U3). The step is found before the gate, or a complete
 * history shows it never happened. Approvals play no part, so their read does not matter.
 */
export function evaluateStepRule({ gate, lookup, stable }: StepContext): RuleOutcome {
  const evidence = [gateEvidence(gate)];
  const answer = (reason: ReasonCode): RuleOutcome => ({ reason, evidence, reevaluateAtMs: null });

  if (lookup.kind === 'FOUND') {
    evidence.push({
      kind: lookup.eventId.endsWith(':initial-status') ? 'ISSUE_FIELD' : 'CHANGELOG',
      id: lookup.eventId,
      atMs: lookup.atMs,
      note: 'Entered the required earlier status',
    });
    return answer(Reason.REQUIRED_STEP_BEFORE_GATE);
  }
  if (lookup.kind === 'UNOBSERVABLE') return answer(Reason.REQUIRED_STEP_UNOBSERVABLE);
  // NEVER already needs a complete history; the read must also have been stable.
  return answer(stable ? Reason.REQUIRED_STEP_SKIPPED : Reason.DATA_CHANGED_DURING_READ);
}
