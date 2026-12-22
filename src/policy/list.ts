// Groups stored versions into one entry per policy for the Policies screen and the resolvers.

import type { PolicyDraft, PolicyRule, PolicyStatus, PolicyVersion } from '@proofline/engine';
import { hashMatches } from './publish';

export interface RuleSummary {
  ruleId: string;
  display: string;
  gateStatusIds: string[];
  /** Plain words for the requirement, for example "JSM approval Authorize, before the gate". */
  requirement: string;
}

export interface VersionSummary {
  version: number;
  status: PolicyStatus;
  effectiveFromMs: number;
  publishedAtMs: number;
  hash: string;
  /** False if the stored text no longer matches its hash. */
  intact: boolean;
}

export interface PolicySummary {
  policyId: string;
  name: string;
  status: PolicyStatus;
  latest: VersionSummary;
  projectIds: string[];
  issueTypeIds: string[];
  rules: RuleSummary[];
  /** The latest version's draft fields, to start the next version from. */
  draft: PolicyDraft;
  /** Newest first. */
  versions: VersionSummary[];
}

function minutes(ms: number): string {
  const total = Math.round(ms / 60_000);
  if (total % (24 * 60) === 0) return `${total / (24 * 60)} day${total === 24 * 60 ? '' : 's'}`;
  if (total % 60 === 0) return `${total / 60} hour${total === 60 ? '' : 's'}`;
  return `${total} minute${total === 1 ? '' : 's'}`;
}

export function describeRequirement(rule: PolicyRule): string {
  if (rule.requiredPriorStatusIds) {
    return `Earlier status ${rule.requiredPriorStatusIds.join(' or ')} before the gate`;
  }
  const timing = rule.windowMs === null ? 'before the gate' : `within ${minutes(rule.windowMs)} after the gate`;
  const anchor = rule.anchor ? `, after status ${rule.anchor.statusIds.join(' or ')}` : '';
  return `JSM approval "${rule.approvalName}", ${timing}${anchor}`;
}

function versionSummary(version: PolicyVersion): VersionSummary {
  return {
    version: version.version,
    status: version.status,
    effectiveFromMs: version.effectiveFromMs,
    publishedAtMs: version.publishedAtMs,
    hash: version.hash,
    intact: hashMatches(version)
  };
}

export function summarizePolicies(versions: PolicyVersion[]): PolicySummary[] {
  const byPolicy = new Map<string, PolicyVersion[]>();
  for (const version of versions) {
    const list = byPolicy.get(version.policyId) ?? [];
    list.push(version);
    byPolicy.set(version.policyId, list);
  }

  const summaries: PolicySummary[] = [];
  for (const list of byPolicy.values()) {
    list.sort((a, b) => b.version - a.version);
    const latest = list[0];
    if (!latest) continue;
    summaries.push({
      policyId: latest.policyId,
      name: latest.name,
      status: latest.status,
      latest: versionSummary(latest),
      projectIds: latest.scope.projectIds,
      issueTypeIds: latest.scope.issueTypeIds,
      rules: latest.rules.map((rule) => ({
        ruleId: rule.ruleId,
        display: rule.display,
        gateStatusIds: rule.gateStatusIds,
        requirement: describeRequirement(rule)
      })),
      draft: {
        policyId: latest.policyId,
        name: latest.name,
        status: latest.status,
        clockToleranceMs: latest.clockToleranceMs,
        scope: latest.scope,
        rules: latest.rules,
        effectiveFromMs: latest.effectiveFromMs
      },
      versions: list.map(versionSummary)
    });
  }
  return summaries.sort((a, b) => a.name.localeCompare(b.name));
}
