// Pre-flight (plan U2): "Ready to start?" before a request enters a guarded status. The same policies and
// rules as a recorded verdict, asked as if the work started at nowMs. Results are never stored and never
// NON_COMPLIANT, because nothing has happened yet.

import { lookupAnchor } from './anchor.js';
import type { ApprovalCycle } from './approvals.js';
import type {
  Evaluation,
  EvaluationInput,
  EvidenceRef,
  InvestigationResult,
  NotApplicableRecord,
} from './evaluation.js';
import type { CanonicalEvent, EpochMs, IssueFields, Timeline } from './events.js';
import { rollUp } from './issue.js';
import { evaluationKey } from './key.js';
import { normalise } from './normalise.js';
import type { ApprovalRule, PolicyRule, PolicyVersion, PriorStatusRule, Scope } from './policy.js';
import type { Completeness } from './retrieval.js';
import type { ScopeVerdict } from './scope.js';
import { selectVersion } from './select.js';
import { stepEvidence } from './step.js';
import { Reason, verdictOf, type PersistedVerdict, type ReasonCode } from './verdict.js';

interface Answer {
  reason: ReasonCode;
  evidence: EvidenceRef[];
}

function approvalEvidence(cycle: ApprovalCycle): EvidenceRef {
  return {
    kind: 'APPROVAL',
    id: cycle.evidenceId,
    atMs: cycle.completedMs,
    note: `${cycle.name}: ${cycle.decision.toLowerCase()}`,
  };
}

/** The synthetic "if it started now" event for one rule. */
function startNow(issueId: string, statusId: string | null, rule: PolicyRule, nowMs: EpochMs): CanonicalEvent {
  return {
    kind: 'STATUS_ENTERED',
    id: `${issueId}:preflight:${rule.ruleId}`,
    atMs: nowMs,
    seq: Number.MAX_SAFE_INTEGER,
    actorType: 'UNKNOWN',
    toStatusId: rule.gateStatusIds[0] ?? '',
    fromStatusId: statusId,
    origin: 'PREFLIGHT',
  };
}

export function preflightApproval(
  rule: ApprovalRule,
  approvals: ApprovalCycle[],
  completeness: Completeness,
  anchorMs: EpochMs | null | 'NEVER' | 'UNOBSERVABLE',
  nowMs: EpochMs,
): Answer {
  const named = approvals.filter((cycle) => cycle.name === rule.approvalName);
  const evidence = named.map(approvalEvidence);
  const answer = (reason: ReasonCode): Answer => ({ reason, evidence });

  if (anchorMs === 'UNOBSERVABLE') return answer(Reason.ANCHOR_UNOBSERVABLE);
  const counts = (cycle: ApprovalCycle) =>
    cycle.decision === 'APPROVED' &&
    cycle.completedMs !== null &&
    cycle.completedMs <= nowMs &&
    (typeof anchorMs !== 'number' || cycle.completedMs >= anchorMs);
  // One approval that counts is enough, even if other pages were not read.
  if (anchorMs !== 'NEVER' && named.some(counts)) return answer(Reason.READY_APPROVED);
  if (rule.windowMs !== null && anchorMs !== 'NEVER') return answer(Reason.READY_WITHIN_WINDOW);

  if (completeness === 'FAILED') return answer(Reason.APPROVAL_UNREADABLE);
  if (completeness !== 'COMPLETE') return answer(Reason.APPROVAL_RETRIEVAL_INCOMPLETE);
  if (anchorMs === 'NEVER') return answer(Reason.NOT_READY_STEP_MISSING);
  if (named.some((cycle) => cycle.decision === 'PENDING')) return answer(Reason.NOT_READY_PENDING);
  if (named.some((cycle) => cycle.decision === 'UNKNOWN')) return answer(Reason.APPROVAL_UNREADABLE);
  if (named.some((cycle) => cycle.decision === 'APPROVED' && cycle.completedMs === null)) {
    return answer(Reason.TIMESTAMP_MISSING);
  }
  if (named.some((cycle) => cycle.decision === 'DECLINED')) return answer(Reason.NOT_READY_DECLINED);
  return answer(Reason.NOT_READY_NO_APPROVAL);
}

function preflightStep(timeline: Timeline, gate: CanonicalEvent, rule: PriorStatusRule): Answer {
  const step = lookupAnchor(timeline, gate, rule.requiredPriorStatusIds);
  if (step.kind === 'FOUND') {
    return { reason: Reason.READY_STEP_DONE, evidence: [stepEvidence(timeline, step.eventId, step.atMs)] };
  }
  return {
    reason: step.kind === 'NEVER' ? Reason.NOT_READY_STEP_MISSING : Reason.REQUIRED_STEP_UNOBSERVABLE,
    evidence: [],
  };
}

/** "If it started now" uses the request's project and work type now, read from the issue itself. */
function scopeNow(issue: IssueFields, scope: Scope): ScopeVerdict {
  const anyType = scope.issueTypeIds.length === 0;
  if (issue.projectId !== null && !scope.projectIds.includes(issue.projectId)) return 'OUT';
  if (!anyType && issue.issueTypeId !== null && !scope.issueTypeIds.includes(issue.issueTypeId)) return 'OUT';
  return issue.projectId === null || (!anyType && issue.issueTypeId === null) ? 'UNKNOWN' : 'IN';
}

function byPolicy(versions: PolicyVersion[]): PolicyVersion[][] {
  const groups = new Map<string, PolicyVersion[]>();
  for (const version of versions) {
    groups.set(version.policyId, [...(groups.get(version.policyId) ?? []), version]);
  }
  return [...groups.keys()].sort().map((policyId) => groups.get(policyId) ?? []);
}

/** "Ready to start?" for every rule whose guarded status the request is not in yet. */
export function preflight(input: EvaluationInput, nowMs: EpochMs): InvestigationResult {
  const { issue, retrieval } = input;
  const timeline = normalise(issue, input.changelog, retrieval.changelog.completeness === 'COMPLETE');
  const evaluations: Evaluation[] = [];
  const notApplicable: NotApplicableRecord[] = [];

  for (const versions of byPolicy(input.policyVersions)) {
    const policyId = versions[0]?.policyId ?? '';
    const selection = selectVersion(versions, nowMs, input.observedSkewMs);
    if (selection.kind !== 'VERSION') {
      notApplicable.push({
        policyId,
        ruleId: null,
        gateEventId: null,
        gateAtMs: null,
        reason: Reason.NO_POLICY_VERSION_AT_GATE_TIME,
      });
      continue;
    }
    const version = selection.version;
    for (const rule of version.rules) {
      // Already in the guarded status: the recorded verdict answers, not pre-flight.
      if (issue.statusId !== null && rule.gateStatusIds.includes(issue.statusId)) continue;
      const gate = startNow(issue.issueId, issue.statusId, rule, nowMs);
      const scope = scopeNow(issue, version.scope);
      if (scope === 'OUT') {
        notApplicable.push({ policyId, ruleId: rule.ruleId, gateEventId: null, gateAtMs: null, reason: Reason.OUT_OF_SCOPE });
        continue;
      }

      let answer: Answer;
      if (scope === 'UNKNOWN') {
        answer = { reason: Reason.SCOPE_UNRESOLVABLE, evidence: [] };
      } else if (!retrieval.stable) {
        answer = { reason: Reason.DATA_CHANGED_DURING_READ, evidence: [] };
      } else if (rule.approvalName === undefined) {
        answer = preflightStep(timeline, gate, rule);
      } else {
        let anchorMs: EpochMs | null | 'NEVER' | 'UNOBSERVABLE' = null;
        if (rule.anchor) {
          const anchor = lookupAnchor(timeline, gate, rule.anchor.statusIds);
          anchorMs = anchor.kind === 'FOUND' ? anchor.atMs : anchor.kind;
        }
        answer = preflightApproval(rule, input.approvals, retrieval.approvals.completeness, anchorMs, nowMs);
      }

      const parts = {
        issueId: issue.issueId,
        policyId,
        policyVersion: version.version,
        ruleId: rule.ruleId,
        gateEventId: gate.id,
      };
      evaluations.push({
        ...parts,
        key: evaluationKey(parts),
        issueKey: issue.issueKey,
        policy: {
          hash: version.hash,
          name: version.name,
          ruleDisplay: rule.display,
          effectiveFromMs: version.effectiveFromMs,
          publishedAtMs: version.publishedAtMs,
        },
        gateAtMs: null,
        gateActorType: 'UNKNOWN',
        verdict: verdictOf(answer.reason) as PersistedVerdict,
        reason: answer.reason,
        final: false,
        evidence: answer.evidence,
        toleranceMs: Math.max(version.clockToleranceMs, input.observedSkewMs),
        reevaluateAtMs: null,
        retrievedAtMs: retrieval.finishedAtMs,
        engineVersion: input.engineVersion,
        retrieval: {
          stable: retrieval.stable,
          issue: retrieval.issue.completeness,
          approvals: retrieval.approvals.completeness,
          changelog: retrieval.changelog.completeness,
        },
      });
    }
  }

  if (evaluations.length === 0 && notApplicable.length === 0) {
    notApplicable.push({ policyId: null, ruleId: null, gateEventId: null, gateAtMs: null, reason: Reason.NO_GATE_EVENT });
  }

  return {
    mode: 'PREFLIGHT',
    issueId: issue.issueId,
    issueKey: issue.issueKey,
    generatedAtMs: nowMs,
    retrieval,
    evaluations,
    notApplicable,
    headline: rollUp(evaluations.map((evaluation) => evaluation.verdict)),
  };
}
