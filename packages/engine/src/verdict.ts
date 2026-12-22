// The single source of reason codes and their plain-language text (blueprint section 5).

export const VERDICTS = ['COMPLIANT', 'NON_COMPLIANT', 'INCONCLUSIVE', 'NOT_APPLICABLE'] as const;
export type Verdict = (typeof VERDICTS)[number];

/** NOT_APPLICABLE is returned to the caller and never stored. */
export type PersistedVerdict = Exclude<Verdict, 'NOT_APPLICABLE'>;

const TABLE = {
  APPROVED_BEFORE_GATE: ['COMPLIANT', 'The approval was complete before the work started.'],
  APPROVED_WITHIN_WINDOW: ['COMPLIANT', 'The approval was completed after the work started, within the allowed window.'],
  REQUIRED_STEP_BEFORE_GATE: ['COMPLIANT', 'The required step happened before the work item entered this status.'],

  GATE_BEFORE_APPROVAL: ['NON_COMPLIANT', 'Work started before the approval was complete.'],
  APPROVAL_NOT_COMPLETED_AT_GATE: ['NON_COMPLIANT', 'Work started while the approval was still pending or declined.'],
  APPROVED_AFTER_WINDOW: ['NON_COMPLIANT', 'The approval was completed after the allowed window had closed.'],
  WINDOW_EXPIRED_WITHOUT_APPROVAL: ['NON_COMPLIANT', 'The allowed window closed and the approval was still not given.'],
  APPROVAL_PREDATES_ANCHOR: ['NON_COMPLIANT', 'The approval was given before an earlier step that it must follow.'],
  ANCHOR_NEVER_OCCURRED: ['NON_COMPLIANT', 'The step that the approval must follow never happened before the work started.'],
  REQUIRED_STEP_SKIPPED: ['NON_COMPLIANT', 'The required step was skipped before the work item entered this status.'],

  APPROVAL_ABSENT_UNPROVEN: ['INCONCLUSIVE', 'No approval observable at this gate. This does not prove that none ever existed.'],
  APPROVAL_UNREADABLE: ['INCONCLUSIVE', 'The approvals on this request could not be read.'],
  APPROVAL_RETRIEVAL_INCOMPLETE: ['INCONCLUSIVE', 'Only some of the approvals could be read.'],
  CHANGELOG_INCOMPLETE: ['INCONCLUSIVE', 'Only part of the history could be read.'],
  ANCHOR_UNOBSERVABLE: ['INCONCLUSIVE', 'It cannot be shown whether the step the approval must follow happened.'],
  ORDERING_AMBIGUOUS: ['INCONCLUSIVE', 'Two times are too close together to tell which came first.'],
  TIMESTAMP_MISSING: ['INCONCLUSIVE', 'The approval has no usable completion time.'],
  GATE_TIME_UNKNOWN: ['INCONCLUSIVE', 'The time the work started is unknown.'],
  INITIAL_STATUS_UNKNOWN: ['INCONCLUSIVE', 'The status the work item was created in cannot be proved.'],
  SCOPE_UNRESOLVABLE: ['INCONCLUSIVE', 'The project or work type at that time cannot be worked out.'],
  WINDOW_OPEN: ['INCONCLUSIVE', 'The allowed window for approval has not closed yet.'],
  UNSCANNABLE: ['INCONCLUSIVE', 'The work item could not be read during a scan.'],
  SCAN_PARTIAL: ['INCONCLUSIVE', 'The scan ran out of time before finishing this work item.'],
  DATA_CHANGED_DURING_READ: ['INCONCLUSIVE', 'The work item changed while it was being read.'],
  REQUIRED_STEP_UNOBSERVABLE: ['INCONCLUSIVE', 'It cannot be shown whether the required step happened.'],

  // Pre-flight (plan U2): "ready to start?" before the work starts. Never stored, never NON_COMPLIANT.
  READY_APPROVED: ['COMPLIANT', 'The approval is complete, so the work can start.'],
  READY_WITHIN_WINDOW: ['COMPLIANT', 'The policy lets the work start now if the approval follows within the allowed window.'],
  READY_STEP_DONE: ['COMPLIANT', 'The required earlier step is done, so the work can start.'],
  NOT_READY_PENDING: ['INCONCLUSIVE', 'The approval is still pending.'],
  NOT_READY_DECLINED: ['INCONCLUSIVE', 'The approval was declined.'],
  NOT_READY_NO_APPROVAL: ['INCONCLUSIVE', 'No approval has been given yet.'],
  NOT_READY_STEP_MISSING: ['INCONCLUSIVE', 'The required earlier step has not happened yet.'],

  OUT_OF_SCOPE: ['NOT_APPLICABLE', 'The policy did not cover this work item at that time.'],
  NO_POLICY_VERSION_AT_GATE_TIME: ['NOT_APPLICABLE', 'No policy was in force at that time.'],
  NO_GATE_EVENT: ['NOT_APPLICABLE', 'The work item never entered a status that the policy guards.'],
} as const satisfies Record<string, readonly [Verdict, string]>;

export type ReasonCode = keyof typeof TABLE;

export type NotApplicableReason = {
  [C in ReasonCode]: (typeof TABLE)[C][0] extends 'NOT_APPLICABLE' ? C : never;
}[ReasonCode];

export const REASON_CODES = Object.keys(TABLE) as ReasonCode[];

/** Use these constants instead of writing a code as a string. */
export const Reason = Object.fromEntries(REASON_CODES.map((code) => [code, code])) as {
  readonly [C in ReasonCode]: C;
};

export function verdictOf(reason: ReasonCode): Verdict {
  return TABLE[reason][0];
}

export function reasonText(reason: ReasonCode): string {
  return TABLE[reason][1];
}

/** Final results are never replaced by a later INCONCLUSIVE read (blueprint 5.3). */
export function isFinalVerdict(verdict: Verdict): boolean {
  return verdict === 'COMPLIANT' || verdict === 'NON_COMPLIANT';
}
