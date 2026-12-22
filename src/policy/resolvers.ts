// Forge wiring for the policy service. Laiba registers these in src/resolvers/index.ts, one line each.

import type { Request } from '@forge/resolver';
import { userIsJiraAdmin, userSiteReads } from './jira';
import { kvsPolicyStore, readObservedSkewMs } from './kvsPolicyStore';
import { makePolicyService } from './service';

const service = makePolicyService({
  store: kvsPolicyStore,
  siteReads: userSiteReads,
  userIsJiraAdmin,
  observedSkewMs: readObservedSkewMs,
  now: () => Date.now()
});

type Payload = Record<string, unknown> | undefined;

export const listPolicies = () => service.listPolicies();
export const publishPolicy = ({ payload }: Request<Payload>) => service.publishPolicy(payload?.draft);
export const recommendPolicies = () => service.recommendPolicies();
export const siteMetadata = () => service.siteProjects();
export const projectWorkTypes = ({ payload }: Request<Payload>) => service.projectWorkTypes(payload?.projectId);
