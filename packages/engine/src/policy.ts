// Policies and their immutable versions (blueprint section 7, plan U3 and design fix 1).

import type { EpochMs } from './events.js';

export interface Scope {
  projectIds: string[];
  /** Empty means any issue type. */
  issueTypeIds: string[];
}

export interface AnchorSpec {
  kind: 'STATUS_ENTERED';
  statusIds: string[];
}

interface RuleBase {
  ruleId: string;
  /** A label only. Never used for matching. */
  display: string;
  gateStatusIds: string[];
  includeInitialStatus: boolean;
}

/** Requires a JSM approval. */
export interface ApprovalRule extends RuleBase {
  approvalName: string;
  /** null: approval before the gate. A number: allowed time after the gate. */
  windowMs: number | null;
  anchor?: AnchorSpec;
  requiredPriorStatusIds?: never;
}

/** Requires an earlier status, in any Jira project. */
export interface PriorStatusRule extends RuleBase {
  requiredPriorStatusIds: string[];
  approvalName?: never;
  windowMs?: never;
  anchor?: never;
}

export type PolicyRule = ApprovalRule | PriorStatusRule;

export type PolicyStatus = 'ACTIVE' | 'RETIRED';

/** What an author submits. */
export interface PolicyDraft {
  policyId: string;
  name: string;
  status: PolicyStatus;
  clockToleranceMs: number;
  scope: Scope;
  rules: PolicyRule[];
  /** "Applies to changes from". */
  effectiveFromMs: EpochMs;
}

export interface PolicyVersion extends PolicyDraft {
  version: number;
  /** SHA-256 of the canonical JSON of this object without "hash". */
  hash: string;
  publishedAtMs: EpochMs;
}

export type VersionSelection =
  | { kind: 'VERSION'; version: PolicyVersion }
  | { kind: 'UNCOVERED' }
  | { kind: 'UNRESOLVED' };
