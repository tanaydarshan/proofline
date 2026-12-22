// Required-step rules (plan U3): an earlier status must come before the gate, in any Jira project.
// NEVER comes only from a complete history with a known first status, and an unstable read proves nothing.

import { lookupAnchor } from './anchor.js';
import type { EvidenceRef } from './evaluation.js';
import type { CanonicalEvent, Timeline } from './events.js';
import type { PriorStatusRule } from './policy.js';
import { gateEvidence, type RuleOutcome } from './rule.js';
import { Reason, type ReasonCode } from './verdict.js';

/** The evidence for the earlier step: a changelog entry, or the status the request was created in. */
export function stepEvidence(timeline: Timeline, eventId: string, atMs: number): EvidenceRef {
  const event = timeline.events.find((candidate) => candidate.id === eventId);
  const initial = event?.kind === 'STATUS_ENTERED' && event.origin === 'INITIAL';
  return {
    kind: initial ? 'ISSUE_FIELD' : 'CHANGELOG',
    id: eventId,
    atMs,
    note: initial ? 'Created in the required earlier step' : 'Entered the required earlier step',
  };
}

export function evaluateRequiredStep(
  timeline: Timeline,
  gate: CanonicalEvent,
  rule: PriorStatusRule,
  stable: boolean,
): RuleOutcome {
  const evidence: EvidenceRef[] = [gateEvidence(gate)];
  const answer = (reason: ReasonCode): RuleOutcome => ({ reason, evidence, reevaluateAtMs: null });

  if (gate.atMs === null) return answer(Reason.GATE_TIME_UNKNOWN);
  const step = lookupAnchor(timeline, gate, rule.requiredPriorStatusIds);
  if (step.kind === 'FOUND') {
    evidence.push(stepEvidence(timeline, step.eventId, step.atMs));
    return answer(Reason.REQUIRED_STEP_BEFORE_GATE);
  }
  if (step.kind === 'UNOBSERVABLE') return answer(Reason.REQUIRED_STEP_UNOBSERVABLE);
  return answer(stable ? Reason.REQUIRED_STEP_SKIPPED : Reason.DATA_CHANGED_DURING_READ);
}
