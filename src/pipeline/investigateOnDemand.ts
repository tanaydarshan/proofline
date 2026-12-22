// investigateOnDemand (blueprint 3.3 and plan U2): read the evidence, run the engine, store the recorded result.
// Owner: Hari; built by Tanay on 22 Dec. It runs only after the access probes have passed as the signed-in user.
// A request that has not entered any guarded status yet gets a pre-flight answer, which is never stored.

import {
  ENGINE_VERSION,
  evaluateIssue,
  preflightAll,
  type EvaluationInput,
  type InvestigationResult,
  type IssueFields,
  type PolicyVersion,
  type RawChangelogItem
} from '@proofline/engine';
import { hashMatches } from '../policy/publish';
import type { InvestigatePipeline } from '../resolvers/investigate';
import { readEvidence, type JiraReader } from '../retrieval/read';
import { saveResult, type ResultStore } from '../storage/results';

/** An on-demand investigation has 20 seconds (blueprint 8.1), inside Forge's 25-second limit. */
export const INVESTIGATE_BUDGET_MS = 20_000;

export interface PipelineDeps {
  reader: JiraReader;
  listPolicyVersions(): Promise<PolicyVersion[]>;
  observedSkewMs(): Promise<number>;
  /** As the app. Site metadata only. null when it cannot be read. */
  projectIdForKey(projectKey: string): Promise<string | null>;
  results: ResultStore;
  now(): number;
}

const hasApprovalRule = (version: PolicyVersion) => version.rules.some((rule) => rule.approvalName !== undefined);

/** Only versions whose stored text still matches their hash are ever used. */
async function intactVersions(deps: PipelineDeps): Promise<PolicyVersion[]> {
  return (await deps.listPolicyVersions()).filter(hashMatches);
}

/** True if an approval rule could cover this request: its project now, or any project it moved through. */
export function approvalsNeeded(versions: PolicyVersion[], issue: IssueFields, changelog: RawChangelogItem[]): boolean {
  const approvalVersions = versions.filter(hasApprovalRule);
  if (approvalVersions.length === 0) return false;
  if (changelog.some((item) => item.field === 'project')) return true;
  return issue.projectId === null || approvalVersions.some((version) => version.scope.projectIds.includes(issue.projectId ?? ''));
}

export function makePipeline(deps: PipelineDeps): InvestigatePipeline {
  return {
    async needsApprovals(issueKey) {
      const approvalVersions = (await intactVersions(deps)).filter(hasApprovalRule);
      if (approvalVersions.length === 0) return false;
      const projectKey = issueKey.slice(0, issueKey.lastIndexOf('-'));
      let projectId: string | null = null;
      try {
        projectId = await deps.projectIdForKey(projectKey);
      } catch (error) {
        console.warn(`ProofLine: project lookup failed (${error instanceof Error ? error.name : 'non-error'})`);
      }
      // Unknown project: probe approvals too, so access fails closed.
      if (projectId === null) return true;
      return approvalVersions.some((version) => version.scope.projectIds.includes(projectId ?? ''));
    },

    async run(issueKey): Promise<InvestigationResult | null> {
      const startedAtMs = deps.now();
      const versions = await intactVersions(deps);
      const evidence = await readEvidence(issueKey, deps.reader, {
        now: deps.now,
        deadlineMs: startedAtMs + INVESTIGATE_BUDGET_MS,
        needApprovals: (issue, changelog) => approvalsNeeded(versions, issue, changelog)
      });
      if (!evidence) return null;

      const input: EvaluationInput = {
        issue: evidence.issue,
        changelog: evidence.changelog,
        approvals: evidence.approvals,
        retrieval: evidence.report,
        policyVersions: versions,
        observedSkewMs: await deps.observedSkewMs(),
        engineVersion: ENGINE_VERSION
      };
      const nowMs = deps.now();
      const record = evaluateIssue(input, nowMs);
      await saveResult(deps.results, record);

      // Not in any guarded status yet, and still open: answer "ready to start?" instead.
      if (record.evaluations.length === 0 && evidence.statusCategory !== 'done') {
        const ahead = preflightAll(input, nowMs);
        if (ahead.evaluations.length > 0) return ahead;
      }
      return record;
    }
  };
}
