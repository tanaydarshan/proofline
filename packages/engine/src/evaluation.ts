// Engine input and output.

import type { ApprovalCycle } from './approvals.js';
import type { ActorType, EpochMs, IssueFields, RawChangelogItem } from './events.js';
import type { PolicyVersion } from './policy.js';
import type { Completeness, RetrievalReport } from './retrieval.js';
import type { NotApplicableReason, PersistedVerdict, PreflightFacts, ReasonCode, Verdict } from './verdict.js';

/** RECORD judges the past. PREFLIGHT answers "ready to start?" and is never stored. */
export type ResultMode = 'RECORD' | 'PREFLIGHT';

export interface EvidenceRef {
  kind: 'APPROVAL' | 'CHANGELOG' | 'ISSUE_FIELD' | 'POLICY';
  id: string;
  atMs: EpochMs | null;
  /** Plain-language text shown to the user. */
  note: string;
}

export interface EvaluationKeyParts {
  issueId: string;
  policyId: string;
  policyVersion: number | null;
  ruleId: string;
  gateEventId: string;
}

/** One result for one request, policy version, rule and gate event. */
export interface Evaluation extends EvaluationKeyParts {
  /** SHA-256 of the five key parts. */
  key: string;
  issueKey: string;
  /** null when no version could be chosen (unknown gate time). */
  policy: {
    hash: string;
    name: string;
    ruleDisplay: string;
    effectiveFromMs: EpochMs;
    publishedAtMs: EpochMs;
  } | null;
  gateAtMs: EpochMs | null;
  /** Who moved the request into the gate. */
  gateActorType: ActorType;
  verdict: PersistedVerdict;
  reason: ReasonCode;
  final: boolean;
  evidence: EvidenceRef[];
  toleranceMs: number | null;
  /** Set only while an approval window is still open. */
  reevaluateAtMs: EpochMs | null;
  retrievedAtMs: EpochMs;
  engineVersion: string;
  retrieval: { stable: boolean; issue: Completeness; approvals: Completeness; changelog: Completeness };
  /** Set only on a PREFLIGHT result, which is never stored. */
  preflight?: PreflightFacts;
}

export interface NotApplicableRecord {
  policyId: string | null;
  ruleId: string | null;
  gateEventId: string | null;
  gateAtMs: EpochMs | null;
  reason: NotApplicableReason;
}

/** The current time is not part of the input: it is passed to the engine as an argument. */
export interface EvaluationInput {
  issue: IssueFields;
  changelog: RawChangelogItem[];
  approvals: ApprovalCycle[];
  retrieval: RetrievalReport;
  policyVersions: PolicyVersion[];
  observedSkewMs: number;
  engineVersion: string;
}

export interface InvestigationResult {
  mode: ResultMode;
  issueId: string;
  issueKey: string;
  generatedAtMs: EpochMs;
  retrieval: RetrievalReport;
  evaluations: Evaluation[];
  notApplicable: NotApplicableRecord[];
  headline: Verdict;
}
