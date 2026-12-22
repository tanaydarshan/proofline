// Sample mode (plan design fix 2): "Try with sample data" runs the real engine on bundled, cleaned copies of
// five demo requests. It reads nothing from the viewer's site and writes nothing to storage, so it needs no
// access check, and its evidence is never linked to the viewer's site.

import {
  ENGINE_VERSION,
  evaluateIssue,
  type ApprovalCycle,
  type EvaluationInput,
  type PolicyVersion,
  type RawChangelogItem,
  type SourceName,
  type SourceRetrieval
} from '@proofline/engine';
import { DEFAULT_EFFECTIVE_FROM_MS } from '../policy/recommend';
import { policyHash } from '../policy/publish';
import { toView, type InvestigateAnswer } from '../resolvers/investigate';
import { SAMPLE_REQUESTS, type SampleRequest } from './demoRequests';

/** Fixed, so a sample always gives the same answer: midnight at the demo site, after the last request. */
export const SAMPLE_NOW_MS = Date.UTC(2026, 11, 22, 5, 0, 0);

/** The policy "Set up recommended policies" proposes for the demo site's CHG space, as published there. */
const UNSIGNED_POLICY: Omit<PolicyVersion, 'hash'> = {
  policyId: 'change-approval-chg',
  name: 'Change approval (CHG)',
  status: 'ACTIVE',
  clockToleranceMs: 1000,
  effectiveFromMs: DEFAULT_EFFECTIVE_FROM_MS,
  scope: { projectIds: ['10201'], issueTypeIds: ['10009'] },
  rules: [
    {
      ruleId: 'cab-before-implement',
      display: 'Authorize approval before Implementing',
      gateStatusIds: ['10011'],
      includeInitialStatus: true,
      approvalName: 'Authorize',
      windowMs: null
    }
  ],
  version: 1,
  publishedAtMs: Date.UTC(2026, 11, 21, 21, 30, 0)
};

export const SAMPLE_POLICY: PolicyVersion = { ...UNSIGNED_POLICY, hash: policyHash(UNSIGNED_POLICY) };

export interface SampleSummary {
  issueKey: string;
  label: string;
}

export const UNKNOWN_SAMPLE_MESSAGE = 'There is no sample with that key.';

const DECISIONS = { approved: 'APPROVED', declined: 'DECLINED', pending: 'PENDING' } as const;

function complete(source: SourceName, items: number): SourceRetrieval {
  return { source, completeness: 'COMPLETE', pagesRead: 1, items, failures: [] };
}

/** The engine input for one sample, shaped exactly as the live pipeline would build it. */
export function sampleInput(request: SampleRequest): EvaluationInput {
  const changelog: RawChangelogItem[] = request.log.map(([historyId, createdRaw, fromId, toId, authorAccountType, itemIndex]) => ({
    historyId,
    itemIndex,
    createdRaw,
    field: 'status',
    fromId,
    toId,
    fromLabel: null,
    toLabel: null,
    authorAccountType
  }));
  const approvals: ApprovalCycle[] = request.approvals.map(([approvalId, name, decision, createdMs, completedMs]) => ({
    approvalId,
    name,
    decision: DECISIONS[decision],
    createdMs,
    completedMs,
    // Who approved is never bundled: only the decision.
    approvers: [{ accountId: null, decision: DECISIONS[decision] }],
    evidenceId: `approval:${approvalId}`
  }));

  return {
    issue: {
      issueId: request.issueId,
      issueKey: request.issueKey,
      createdRaw: request.createdRaw,
      updatedRaw: request.updatedRaw,
      statusId: request.statusId,
      projectId: request.projectId,
      issueTypeId: request.issueTypeId
    },
    changelog,
    approvals,
    retrieval: {
      issueId: request.issueId,
      identity: 'USER',
      startedAtMs: SAMPLE_NOW_MS,
      finishedAtMs: SAMPLE_NOW_MS,
      updatedAtStartRaw: request.updatedRaw,
      updatedAtEndRaw: request.updatedRaw,
      stable: true,
      issue: complete('ISSUE', 1),
      approvals: complete('APPROVALS', approvals.length),
      changelog: complete('CHANGELOG', changelog.length)
    },
    policyVersions: [SAMPLE_POLICY],
    // Every time here comes from Jira's own clock, so there is no skew between sources.
    observedSkewMs: 0,
    engineVersion: ENGINE_VERSION
  };
}

export function listSamples(): SampleSummary[] {
  return SAMPLE_REQUESTS.map(({ issueKey, label }) => ({ issueKey, label }));
}

export function investigateSample(issueKey: unknown): InvestigateAnswer {
  const request = SAMPLE_REQUESTS.find((sample) => sample.issueKey === issueKey);
  if (!request) return { kind: 'DENIED', message: UNKNOWN_SAMPLE_MESSAGE };
  return { kind: 'RESULT', result: toView(evaluateIssue(sampleInput(request), SAMPLE_NOW_MS)) };
}
