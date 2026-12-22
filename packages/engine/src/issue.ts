// Every gate against every policy, then one headline (blueprint 6.6 and 6.7).

import { lookupAnchor } from './anchor.js';
import type { Evaluation, EvaluationInput, InvestigationResult, NotApplicableRecord } from './evaluation.js';
import type { CanonicalEvent, EpochMs, Timeline } from './events.js';
import { evaluationKey } from './key.js';
import { gateEvents, normalise } from './normalise.js';
import type { PolicyRule, PolicyVersion } from './policy.js';
import { evaluateRule, evaluateStepRule, type RuleOutcome } from './rule.js';
import { scopeVerdict } from './scope.js';
import { selectVersion } from './select.js';
import { isFinalVerdict, Reason, verdictOf, type PersistedVerdict, type ReasonCode, type Verdict } from './verdict.js';

export function rollUp(verdicts: Verdict[]): Verdict {
  const order: Verdict[] = ['NON_COMPLIANT', 'INCONCLUSIVE', 'COMPLIANT'];
  return order.find((verdict) => verdicts.includes(verdict)) ?? 'NOT_APPLICABLE';
}

export function byPolicy(versions: PolicyVersion[]): PolicyVersion[][] {
  const groups = new Map<string, PolicyVersion[]>();
  for (const version of versions) {
    groups.set(version.policyId, [...(groups.get(version.policyId) ?? []), version]);
  }
  return [...groups.keys()].sort().map((policyId) => groups.get(policyId) ?? []);
}

/** Every rule id any version of the policy has used, newest definition first. */
function allRules(versions: PolicyVersion[]): PolicyRule[] {
  const rules = new Map<string, PolicyRule>();
  for (const version of [...versions].sort((a, b) => b.version - a.version)) {
    for (const rule of version.rules) if (!rules.has(rule.ruleId)) rules.set(rule.ruleId, rule);
  }
  return [...rules.values()];
}

export function evaluateIssue(input: EvaluationInput, nowMs: EpochMs): InvestigationResult {
  const { issue, retrieval } = input;
  const timeline = normalise(issue, input.changelog, retrieval.changelog.completeness === 'COMPLETE');
  const evaluations: Evaluation[] = [];
  const notApplicable: NotApplicableRecord[] = [];

  const record = (
    policyId: string,
    version: PolicyVersion | null,
    rule: PolicyRule,
    gate: { id: string; atMs: EpochMs | null; actorType: CanonicalEvent['actorType'] },
    outcome: RuleOutcome,
  ) => {
    const verdict = verdictOf(outcome.reason) as PersistedVerdict;
    const parts = {
      issueId: issue.issueId,
      policyId,
      policyVersion: version?.version ?? null,
      ruleId: rule.ruleId,
      gateEventId: gate.id,
    };
    evaluations.push({
      ...parts,
      key: evaluationKey(parts),
      issueKey: issue.issueKey,
      policy: version && {
        hash: version.hash,
        name: version.name,
        ruleDisplay: rule.display,
        effectiveFromMs: version.effectiveFromMs,
        publishedAtMs: version.publishedAtMs,
      },
      gateAtMs: gate.atMs,
      gateActorType: gate.actorType,
      verdict,
      reason: outcome.reason,
      final: isFinalVerdict(verdict),
      evidence: outcome.evidence,
      toleranceMs: version && Math.max(version.clockToleranceMs, input.observedSkewMs),
      reevaluateAtMs: outcome.reevaluateAtMs,
      retrievedAtMs: retrieval.finishedAtMs,
      engineVersion: input.engineVersion,
      retrieval: {
        stable: retrieval.stable,
        issue: retrieval.issue.completeness,
        approvals: retrieval.approvals.completeness,
        changelog: retrieval.changelog.completeness,
      },
    });
  };
  const bare = (reason: ReasonCode): RuleOutcome => ({ reason, evidence: [], reevaluateAtMs: null });

  for (const versions of byPolicy(input.policyVersions)) {
    const policyId = versions[0]?.policyId ?? '';
    const rules = allRules(versions);

    // Gates that can be seen in the timeline.
    const guarded = rules.flatMap((rule) => gateEvents(timeline, rule));
    for (const gate of timeline.events.filter((event) => guarded.some((other) => other.id === event.id))) {
      judgeGate(policyId, versions, rules, gate);
    }
    // Gates that may exist but cannot be seen.
    judgeUnseen(policyId, versions, rules, timeline);
  }

  function judgeGate(policyId: string, versions: PolicyVersion[], rules: PolicyRule[], gate: CanonicalEvent): void {
    const selection = selectVersion(versions, gate.atMs, input.observedSkewMs);
    const applies = (rule: PolicyRule) => gateEvents(timeline, rule).some((event) => event.id === gate.id);
    const skipped = (reason: NotApplicableRecord['reason']) =>
      notApplicable.push({ policyId, ruleId: null, gateEventId: gate.id, gateAtMs: gate.atMs, reason });

    if (selection.kind === 'UNRESOLVED') {
      for (const rule of rules.filter(applies)) record(policyId, null, rule, gate, bare(Reason.GATE_TIME_UNKNOWN));
      return;
    }
    if (selection.kind === 'UNCOVERED') {
      skipped(Reason.NO_POLICY_VERSION_AT_GATE_TIME);
      return;
    }
    const version = selection.version;
    const matching = version.rules.filter(applies);
    if (matching.length === 0) return;

    const scope = scopeVerdict(timeline, gate, version.scope);
    if (scope === 'OUT') {
      skipped(Reason.OUT_OF_SCOPE);
      return;
    }
    for (const rule of matching) {
      if (scope === 'UNKNOWN') {
        record(policyId, version, rule, gate, bare(Reason.SCOPE_UNRESOLVABLE));
      } else if (rule.approvalName === undefined) {
        const lookup = lookupAnchor(timeline, gate, rule.requiredPriorStatusIds);
        record(policyId, version, rule, gate, evaluateStepRule({ rule, gate, lookup, stable: retrieval.stable }));
      } else {
        const outcome = evaluateRule({
          rule,
          gate,
          anchor: rule.anchor ? lookupAnchor(timeline, gate, rule.anchor.statusIds) : null,
          approvals: input.approvals,
          approvalsCompleteness: retrieval.approvals.completeness,
          stable: retrieval.stable,
          toleranceMs: Math.max(version.clockToleranceMs, input.observedSkewMs),
          nowMs,
        });
        record(policyId, version, rule, gate, outcome);
      }
    }
  }

  function judgeUnseen(policyId: string, versions: PolicyVersion[], rules: PolicyRule[], seen: Timeline): void {
    for (const rule of rules) {
      let reason: ReasonCode;
      if (!seen.initial.status.known && rule.includeInitialStatus) reason = Reason.INITIAL_STATUS_UNKNOWN;
      else if (!seen.changelogComplete) reason = Reason.CHANGELOG_INCOMPLETE;
      else if (!retrieval.stable && gateEvents(seen, rule).length === 0) reason = Reason.DATA_CHANGED_DURING_READ;
      else continue;
      // No gate time is known here, so no policy version is chosen.
      record(policyId, null, rule, { id: `${issue.issueId}:history`, atMs: null, actorType: 'UNKNOWN' }, bare(reason));
    }
  }

  if (evaluations.length === 0 && notApplicable.length === 0) {
    const reason = input.policyVersions.length === 0 ? Reason.NO_POLICY_VERSION_AT_GATE_TIME : Reason.NO_GATE_EVENT;
    notApplicable.push({ policyId: null, ruleId: null, gateEventId: null, gateAtMs: null, reason });
  }

  return {
    mode: 'RECORD',
    issueId: issue.issueId,
    issueKey: issue.issueKey,
    generatedAtMs: nowMs,
    retrieval,
    evaluations,
    notApplicable,
    headline: rollUp(evaluations.map((evaluation) => evaluation.verdict)),
  };
}
