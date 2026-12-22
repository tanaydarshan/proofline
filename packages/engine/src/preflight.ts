// "Ready to start?" (plan U2): the normal rule decision, asked about a gate at the current time.
// A pre-flight result is never stored and never says NON_COMPLIANT, because nothing has happened yet.

import { lookupAnchor } from './anchor.js';
import type { ApprovalCycle } from './approvals.js';
import { classifyApproval } from './classify.js';
import type { Evaluation, EvaluationInput, InvestigationResult, NotApplicableRecord } from './evaluation.js';
import type { CanonicalEvent, EpochMs } from './events.js';
import { byPolicy, rollUp } from './issue.js';
import { evaluationKey } from './key.js';
import { normalise } from './normalise.js';
import type { ApprovalRule, PolicyRule, PolicyVersion, PriorStatusRule } from './policy.js';
import { evaluateRule } from './rule.js';
import { scopeVerdict } from './scope.js';
import { selectVersion } from './select.js';
import { evaluateRequiredStep } from './step.js';
import { Reason, verdictOf, type PersistedVerdict, type ReasonCode } from './verdict.js';

/** What a pre-flight says for each answer the normal decision can give. Never a NON_COMPLIANT code. */
function preflightReason(reason: ReasonCode, named: ApprovalCycle[]): ReasonCode {
  switch (reason) {
    case 'APPROVED_BEFORE_GATE':
      return Reason.PREFLIGHT_APPROVED;
    case 'APPROVAL_NOT_COMPLETED_AT_GATE':
      return named.some((cycle) => cycle.decision === 'PENDING')
        ? Reason.PREFLIGHT_APPROVAL_PENDING
        : Reason.PREFLIGHT_APPROVAL_DECLINED;
    case 'APPROVAL_ABSENT_UNPROVEN':
      return Reason.PREFLIGHT_APPROVAL_NOT_FOUND;
    case 'ANCHOR_NEVER_OCCURRED':
      return Reason.PREFLIGHT_STEP_NOT_TAKEN;
    case 'APPROVAL_PREDATES_ANCHOR':
      return Reason.PREFLIGHT_APPROVED_BEFORE_STEP;
    default:
      // Any other accusing answer (an approval that completes after "now" can only be clock skew)
      // becomes "cannot tell". The rest are already INCONCLUSIVE and pass through.
      return verdictOf(reason) === 'NON_COMPLIANT' ? Reason.ORDERING_AMBIGUOUS : reason;
  }
}

/** The same for a required-step rule (plan U3): a step not taken yet is "not ready", never a breach. */
function preflightStepReason(reason: ReasonCode): ReasonCode {
  switch (reason) {
    case 'REQUIRED_STEP_BEFORE_GATE':
      return Reason.PREFLIGHT_STEP_DONE;
    case 'REQUIRED_STEP_SKIPPED':
      return Reason.PREFLIGHT_REQUIRED_STEP_MISSING;
    default:
      return verdictOf(reason) === 'NON_COMPLIANT' ? Reason.REQUIRED_STEP_UNOBSERVABLE : reason;
  }
}

export function preflight(input: EvaluationInput, gateStatusId: string, nowMs: EpochMs): InvestigationResult {
  const { issue, retrieval } = input;
  const base = normalise(issue, input.changelog, retrieval.changelog.completeness === 'COMPLETE');
  const gate: CanonicalEvent = {
    kind: 'STATUS_ENTERED',
    id: `${issue.issueId}:preflight:${gateStatusId}`,
    atMs: nowMs,
    seq: base.events.length,
    actorType: 'UNKNOWN',
    toStatusId: gateStatusId,
    fromStatusId: issue.statusId,
    origin: 'PREFLIGHT',
  };
  const timeline = { ...base, events: [...base.events, gate] };

  const evaluations: Evaluation[] = [];
  const notApplicable: NotApplicableRecord[] = [];
  const skipped = (policyId: string | null, reason: NotApplicableRecord['reason']) =>
    notApplicable.push({ policyId, ruleId: null, gateEventId: gate.id, gateAtMs: nowMs, reason });

  const add = (version: PolicyVersion, rule: PolicyRule, reason: ReasonCode, extra: Partial<Evaluation>) => {
    const verdict = verdictOf(reason) as PersistedVerdict;
    const parts = {
      issueId: issue.issueId,
      policyId: version.policyId,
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
      gateAtMs: nowMs,
      gateActorType: 'UNKNOWN',
      verdict,
      reason,
      // Nothing is stored, so nothing is final.
      final: false,
      evidence: [],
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
      ...extra,
    });
  };

  for (const versions of byPolicy(input.policyVersions)) {
    const policyId = versions[0]?.policyId ?? null;
    const selection = selectVersion(versions, nowMs, input.observedSkewMs);
    if (selection.kind !== 'VERSION') {
      skipped(policyId, Reason.NO_POLICY_VERSION_AT_GATE_TIME);
      continue;
    }
    const version = selection.version;
    const rules = version.rules.filter((rule) => rule.gateStatusIds.includes(gateStatusId));
    if (rules.length === 0) continue;

    const scope = scopeVerdict(timeline, gate, version.scope);
    if (scope === 'OUT') {
      skipped(policyId, Reason.OUT_OF_SCOPE);
      continue;
    }
    for (const rule of rules) {
      if (scope === 'UNKNOWN') {
        add(version, rule, Reason.SCOPE_UNRESOLVABLE, {});
      } else if (rule.approvalName === undefined) {
        addStepRule(version, rule);
      } else {
        addApprovalRule(version, rule);
      }
    }
  }

  function addStepRule(version: PolicyVersion, rule: PriorStatusRule): void {
    const outcome = evaluateRequiredStep(timeline, gate, rule, retrieval.stable);
    add(version, rule, preflightStepReason(outcome.reason), {
      // The made-up gate event has no Jira record to link to.
      evidence: outcome.evidence.filter((ref) => ref.id !== gate.id),
    });
  }

  function addApprovalRule(version: PolicyVersion, rule: ApprovalRule): void {
    const toleranceMs = Math.max(version.clockToleranceMs, input.observedSkewMs);
    const anchor = rule.anchor ? lookupAnchor(timeline, gate, rule.anchor.statusIds) : null;
    // Before starting, the approval has to be complete already, so a window after the gate does not apply.
    const outcome = evaluateRule({
      rule: { ...rule, windowMs: null },
      gate,
      anchor,
      approvals: input.approvals,
      approvalsCompleteness: retrieval.approvals.completeness,
      stable: retrieval.stable,
      toleranceMs,
      // The rule treats a pending approval within the tolerance of the gate as "might finish right now".
      // Pre-flight asks whether it is complete already, so it is judged just past that band.
      nowMs: nowMs + toleranceMs + 1,
    });

    const named = input.approvals.filter((cycle) => cycle.name === rule.approvalName);
    const anchorMs = anchor?.kind === 'FOUND' ? anchor.atMs : null;
    const completed = named
      .filter(
        (cycle) =>
          cycle.decision === 'APPROVED' &&
          cycle.completedMs !== null &&
          classifyApproval(cycle.completedMs, nowMs, null, anchorMs, toleranceMs) === 'BEFORE_GATE',
      )
      .map((cycle) => cycle.completedMs as EpochMs);
    const reason = preflightReason(outcome.reason, named);

    add(version, rule, reason, {
      // The made-up gate event has no Jira record to link to.
      evidence: outcome.evidence.filter((ref) => ref.id !== gate.id),
      preflight: {
        approvalName: rule.approvalName,
        approvalCompletedAtMs: reason === Reason.PREFLIGHT_APPROVED ? Math.max(...completed) : null,
      },
    });
  }

  if (evaluations.length === 0 && notApplicable.length === 0) {
    skipped(null, input.policyVersions.length === 0 ? Reason.NO_POLICY_VERSION_AT_GATE_TIME : Reason.NO_GATE_EVENT);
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

/**
 * Pre-flight for every status a policy guards, except the one the work item is in now. This is what the
 * screens and Rovo ask: "can this start?", without the caller having to know which statuses are gated.
 */
export function preflightAll(input: EvaluationInput, nowMs: EpochMs): InvestigationResult {
  const gateStatusIds = [
    ...new Set(input.policyVersions.flatMap((version) => version.rules.flatMap((rule) => rule.gateStatusIds))),
  ]
    .filter((statusId) => statusId !== input.issue.statusId)
    .sort();
  if (gateStatusIds.length === 0) {
    return {
      mode: 'PREFLIGHT',
      issueId: input.issue.issueId,
      issueKey: input.issue.issueKey,
      generatedAtMs: nowMs,
      retrieval: input.retrieval,
      evaluations: [],
      notApplicable: [
        {
          policyId: null,
          ruleId: null,
          gateEventId: `${input.issue.issueId}:preflight`,
          gateAtMs: nowMs,
          reason: input.policyVersions.length === 0 ? Reason.NO_POLICY_VERSION_AT_GATE_TIME : Reason.NO_GATE_EVENT,
        },
      ],
      headline: 'NOT_APPLICABLE',
    };
  }

  const results = gateStatusIds.map((statusId) => preflight(input, statusId, nowMs));
  const evaluations = results.flatMap((result) => result.evaluations);
  const seen = new Set<string>();
  const notApplicable = results
    .flatMap((result) => result.notApplicable)
    // A policy that does not cover this work item says nothing about whether it can start.
    .filter((record) => record.reason !== Reason.OUT_OF_SCOPE)
    .filter((record) => {
      const key = `${record.policyId ?? ''}|${record.reason}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  return {
    ...results[0]!,
    evaluations,
    notApplicable,
    headline: rollUp(evaluations.map((evaluation) => evaluation.verdict)),
  };
}
