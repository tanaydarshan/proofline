// Recommended policies (design fix 2 and plan U3): finds change projects and review steps on the
// site and pre-fills drafts, so a judge can publish a working policy in one click.
// Pure: takes the site's projects, work types and statuses as data.

import type { PolicyDraft } from '@proofline/engine';

export type StatusCategory = 'new' | 'indeterminate' | 'done' | string;

export interface SiteStatus {
  id: string;
  name: string;
  categoryKey: StatusCategory;
}

export interface SiteWorkType {
  id: string;
  name: string;
  subtask: boolean;
  statuses: SiteStatus[];
}

export interface SiteProject {
  id: string;
  key: string;
  name: string;
  /** service_desk, software, business, product_discovery, ... */
  projectTypeKey: string;
  workTypes: SiteWorkType[];
}

export type RecommendationKind = 'CHANGE_APPROVAL' | 'REVIEW_BEFORE_DONE';

export interface Recommendation {
  kind: RecommendationKind;
  projectKey: string;
  projectName: string;
  title: string;
  /** One sentence on what was found and what to check before publishing. */
  why: string;
  draft: PolicyDraft;
}

export interface RecommendOptions {
  /** "Applies to changes from". Design fix 1 default: 1 Jan 2026. */
  effectiveFromMs: number;
  clockToleranceMs?: number;
}

export const DEFAULT_EFFECTIVE_FROM_MS = Date.UTC(2026, 0, 1);

const CHANGE_TYPE = /\bchange\b/i;
const GATE_STATUS = /^implement/i;
/** Most specific first: the status a change waits in while the CAB decides. */
const APPROVAL_STATUSES = [/authori[sz]e/i, /awaiting cab/i, /cab approval/i, /awaiting approval/i, /pending approval/i];
const REVIEW_STATUS = /review/i;
const CODE_REVIEW = /code review|in review|peer review|pull request/i;
/** Done-category statuses that end the work without delivering it. Never a gate for "review before done". */
const NEGATIVE_OUTCOME = /reject|declin|cancel|won'?t|fail|abandon|obsolete|duplicate|invalid/i;

function firstMatch(statuses: SiteStatus[], patterns: RegExp[]): SiteStatus | undefined {
  for (const pattern of patterns) {
    const found = statuses.find((status) => pattern.test(status.name));
    if (found) return found;
  }
  return undefined;
}

/** ^[a-z][a-z0-9-]{2,40}$ from a prefix and a project key. */
export function policyIdFor(prefix: string, projectKey: string): string {
  const key = projectKey.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `${prefix}-${key}`.slice(0, 41).replace(/-+$/, '');
}

function changeApproval(project: SiteProject, options: RecommendOptions): Recommendation | null {
  if (project.projectTypeKey !== 'service_desk') return null;
  for (const workType of project.workTypes) {
    if (workType.subtask || !CHANGE_TYPE.test(workType.name)) continue;
    const gate = workType.statuses.find((status) => GATE_STATUS.test(status.name));
    const approval = firstMatch(workType.statuses, APPROVAL_STATUSES);
    if (!gate || !approval || approval.id === gate.id) continue;

    return {
      kind: 'CHANGE_APPROVAL',
      projectKey: project.key,
      projectName: project.name,
      title: `${approval.name} approval before ${gate.name}`,
      why:
        `${project.key} has a "${workType.name}" work type that waits in "${approval.name}" before "${gate.name}". ` +
        `The approval name is taken from that status, which is the JSM default; check it matches the approval on one request.`,
      draft: {
        policyId: policyIdFor('change-approval', project.key),
        name: `Change approval (${project.key})`,
        status: 'ACTIVE',
        clockToleranceMs: options.clockToleranceMs ?? 1000,
        effectiveFromMs: options.effectiveFromMs,
        scope: { projectIds: [project.id], issueTypeIds: [workType.id] },
        rules: [
          {
            ruleId: 'cab-before-implement',
            display: `${approval.name} approval before ${gate.name}`,
            gateStatusIds: [gate.id],
            includeInitialStatus: true,
            approvalName: approval.name,
            windowMs: null
          }
        ]
      }
    };
  }
  return null;
}

function reviewBeforeDone(project: SiteProject, options: RecommendOptions): Recommendation | null {
  if (project.projectTypeKey !== 'software' && project.projectTypeKey !== 'business') return null;

  // The same status ids are shared by work types, so pick one review and one done status for
  // the whole project, then cover the work types that have both.
  const all = project.workTypes.filter((workType) => !workType.subtask).flatMap((workType) => workType.statuses);
  const reviews = all.filter((status) => REVIEW_STATUS.test(status.name) && status.categoryKey !== 'done' && status.categoryKey !== 'new');
  const review = reviews.find((status) => CODE_REVIEW.test(status.name)) ?? reviews[0];
  const finished = all.filter((status) => status.categoryKey === 'done' && !NEGATIVE_OUTCOME.test(status.name));
  const done = finished.find((status) => /^done$/i.test(status.name)) ?? finished[0];
  if (!review || !done) return null;

  const covered = project.workTypes.filter(
    (workType) =>
      !workType.subtask &&
      workType.statuses.some((status) => status.id === review.id) &&
      workType.statuses.some((status) => status.id === done.id)
  );
  const allTypes = project.workTypes.filter((workType) => !workType.subtask);
  if (covered.length === 0) return null;
  const issueTypeIds = covered.length === allTypes.length ? [] : covered.map((workType) => workType.id);
  const isCode = project.projectTypeKey === 'software' && CODE_REVIEW.test(review.name);

  return {
    kind: 'REVIEW_BEFORE_DONE',
    projectKey: project.key,
    projectName: project.name,
    title: isCode ? `Code review before ${done.name}` : `${review.name} before ${done.name}`,
    why:
      `${project.key} has a "${review.name}" status before "${done.name}". ` +
      `Work items that reach "${done.name}" without passing through it will be flagged. No JSM needed.`,
    draft: {
      policyId: policyIdFor('review-before-done', project.key),
      name: `${review.name} before ${done.name} (${project.key})`,
      status: 'ACTIVE',
      clockToleranceMs: options.clockToleranceMs ?? 1000,
      effectiveFromMs: options.effectiveFromMs,
      scope: { projectIds: [project.id], issueTypeIds },
      rules: [
        {
          ruleId: 'review-before-done',
          display: `${review.name} before ${done.name}`,
          gateStatusIds: [done.id],
          includeInitialStatus: true,
          requiredPriorStatusIds: [review.id]
        }
      ]
    }
  };
}

/** Change approvals first, then review steps; within each, projects in key order. */
export function recommendPolicies(projects: SiteProject[], options: RecommendOptions): Recommendation[] {
  const sorted = [...projects].sort((a, b) => a.key.localeCompare(b.key));
  const changes = sorted.map((project) => changeApproval(project, options)).filter((r): r is Recommendation => r !== null);
  const reviews = sorted.map((project) => reviewBeforeDone(project, options)).filter((r): r is Recommendation => r !== null);
  return [...changes, ...reviews];
}
