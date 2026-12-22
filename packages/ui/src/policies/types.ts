// Shapes returned by the policy resolvers in src/policy. Kept in step by hand: the UI cannot import src/.

export interface ApprovalRuleDraft {
  ruleId: string;
  display: string;
  gateStatusIds: string[];
  includeInitialStatus: boolean;
  approvalName: string;
  windowMs: number | null;
  anchor?: { kind: 'STATUS_ENTERED'; statusIds: string[] };
}

export interface PriorStatusRuleDraft {
  ruleId: string;
  display: string;
  gateStatusIds: string[];
  includeInitialStatus: boolean;
  requiredPriorStatusIds: string[];
}

export type RuleDraft = ApprovalRuleDraft | PriorStatusRuleDraft;

export interface PolicyDraft {
  policyId: string;
  name: string;
  status: 'ACTIVE' | 'RETIRED';
  clockToleranceMs: number;
  scope: { projectIds: string[]; issueTypeIds: string[] };
  rules: RuleDraft[];
  effectiveFromMs: number;
}

export interface VersionSummary {
  version: number;
  status: 'ACTIVE' | 'RETIRED';
  effectiveFromMs: number;
  publishedAtMs: number;
  hash: string;
  intact: boolean;
}

export interface PolicySummary {
  policyId: string;
  name: string;
  status: 'ACTIVE' | 'RETIRED';
  latest: VersionSummary;
  projectIds: string[];
  issueTypeIds: string[];
  rules: { ruleId: string; display: string; gateStatusIds: string[]; requirement: string }[];
  draft: PolicyDraft;
  versions: VersionSummary[];
}

export interface PolicyIssue {
  check: string;
  path: string;
  message: string;
}

export type PublishAnswer =
  | { kind: 'PUBLISHED'; version: PolicyDraft & { version: number; hash: string; publishedAtMs: number }; warnings: PolicyIssue[] }
  | { kind: 'REJECTED'; errors: PolicyIssue[]; warnings: PolicyIssue[] }
  | { kind: 'CONFLICT'; message: string }
  | { kind: 'FORBIDDEN'; message: string };

export interface Recommendation {
  kind: 'CHANGE_APPROVAL' | 'REVIEW_BEFORE_DONE';
  projectKey: string;
  projectName: string;
  title: string;
  why: string;
  draft: PolicyDraft;
  alreadyPublished: boolean;
}

export interface ProjectRef {
  id: string;
  key: string;
  name: string;
  projectTypeKey: string;
}

export interface SiteStatus {
  id: string;
  name: string;
  categoryKey: string;
}

export interface SiteWorkType {
  id: string;
  name: string;
  subtask: boolean;
  statuses: SiteStatus[];
}
