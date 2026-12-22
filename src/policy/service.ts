// The policy service behind the Policies screen: list, publish, recommend and the picker reads.
// Each function takes its dependencies, so it is tested without Forge; resolvers.ts wires Forge in.

import type { PublishResult, PolicyStore } from './publish';
import { publishPolicy } from './publish';
import { summarizePolicies, type PolicySummary } from './list';
import { DEFAULT_EFFECTIVE_FROM_MS, recommendPolicies, type Recommendation, type SiteWorkType } from './recommend';
import { readProjects, readSiteMetadata, readWorkTypes, type ProjectRef, type SiteReads } from './siteMetadata';

export interface PolicyServiceDeps {
  store: PolicyStore;
  siteReads: SiteReads;
  /** As the signed-in user. Fails closed. */
  userIsJiraAdmin(): Promise<boolean>;
  observedSkewMs(): Promise<number>;
  now(): number;
}

/** Leaves headroom inside Forge's 25-second resolver limit. */
export const READ_BUDGET_MS = 15_000;

export const NOT_ADMIN_MESSAGE = 'Only Jira administrators can publish policies, because a policy decides every verdict.';

export type PublishAnswer = PublishResult | { kind: 'FORBIDDEN'; message: string };

export interface RecommendAnswer {
  recommendations: (Recommendation & { alreadyPublished: boolean })[];
  /** False when some projects could not be read in time. */
  complete: boolean;
}

export function makePolicyService(deps: PolicyServiceDeps) {
  return {
    async listPolicies(): Promise<{ policies: PolicySummary[] }> {
      return { policies: summarizePolicies(await deps.store.listAllVersions()) };
    },

    async publishPolicy(draft: unknown): Promise<PublishAnswer> {
      if (!(await deps.userIsJiraAdmin())) return { kind: 'FORBIDDEN', message: NOT_ADMIN_MESSAGE };
      return publishPolicy(draft, { store: deps.store, now: deps.now, observedSkewMs: await deps.observedSkewMs() });
    },

    async recommendPolicies(): Promise<RecommendAnswer> {
      const site = await readSiteMetadata(deps.siteReads, deps.now() + READ_BUDGET_MS);
      const published = new Set((await deps.store.listAllVersions()).map((version) => version.policyId));
      const recommendations = recommendPolicies(site.projects, { effectiveFromMs: DEFAULT_EFFECTIVE_FROM_MS }).map(
        (recommendation) => ({ ...recommendation, alreadyPublished: published.has(recommendation.draft.policyId) })
      );
      return { recommendations, complete: site.complete };
    },

    async siteProjects(): Promise<{ projects: ProjectRef[]; complete: boolean }> {
      return readProjects(deps.siteReads, deps.now() + READ_BUDGET_MS);
    },

    async projectWorkTypes(projectId: unknown): Promise<{ workTypes: SiteWorkType[] } | { error: string }> {
      if (typeof projectId !== 'string' || !/^[0-9]{1,18}$/.test(projectId)) {
        return { error: 'Choose a project first.' };
      }
      const workTypes = await readWorkTypes(deps.siteReads, projectId);
      return workTypes ? { workTypes } : { error: "You can't view this project's statuses in Jira." };
    }
  };
}

export type PolicyService = ReturnType<typeof makePolicyService>;
