// Seed policies (blueprint 7.4). The ids come from the site; docs/demo-seed.md lists the demo site's.
// The judge path uses recommendPolicies instead, which finds these ids by itself.

import type { PolicyDraft } from '@proofline/engine';
import { DEFAULT_EFFECTIVE_FROM_MS } from '../recommend';

export interface SeedIds {
  changeProjectId: string;
  changeTypeId: string;
  implementingStatusId: string;
  /** The JSM approval name exactly as Jira returns it. */
  approvalName: string;
  /** Only for normal-change: the status the approval must follow. */
  riskAssessedStatusId?: string;
  /** Only for emergency-change: a separate work type, so it does not judge every change twice. */
  emergencyTypeId?: string;
  emergencyApprovalName?: string;
  /** The live demo uses a short window, such as 2 minutes, so it can close on camera. */
  emergencyWindowMs?: number;
}

/** The demo site one-atlas-t6a6m (docs/demo-seed.md). No risk-assessed status or emergency type there yet. */
export const DEMO_SITE_IDS: SeedIds = {
  changeProjectId: '10201',
  changeTypeId: '10009',
  implementingStatusId: '10011',
  approvalName: 'Authorize'
};

export function seedPolicies(ids: SeedIds, effectiveFromMs = DEFAULT_EFFECTIVE_FROM_MS): PolicyDraft[] {
  const base = { status: 'ACTIVE' as const, effectiveFromMs };
  const changeScope = { projectIds: [ids.changeProjectId], issueTypeIds: [ids.changeTypeId] };
  const seeds: PolicyDraft[] = [
    {
      ...base,
      policyId: 'standard-change',
      name: 'Standard change',
      clockToleranceMs: 1000,
      scope: changeScope,
      rules: [
        {
          ruleId: 'cab-before-implement',
          display: 'CAB approval before Implementing',
          gateStatusIds: [ids.implementingStatusId],
          includeInitialStatus: true,
          approvalName: ids.approvalName,
          windowMs: null
        }
      ]
    }
  ];

  if (ids.riskAssessedStatusId) {
    seeds.push({
      ...base,
      policyId: 'normal-change',
      name: 'Normal change',
      clockToleranceMs: 1000,
      scope: changeScope,
      rules: [
        {
          ruleId: 'cab-after-risk',
          display: 'CAB approval after risk assessment',
          gateStatusIds: [ids.implementingStatusId],
          includeInitialStatus: true,
          approvalName: ids.approvalName,
          windowMs: null,
          anchor: { kind: 'STATUS_ENTERED', statusIds: [ids.riskAssessedStatusId] }
        }
      ]
    });
  }

  if (ids.emergencyTypeId) {
    seeds.push({
      ...base,
      policyId: 'emergency-change',
      name: 'Emergency change',
      clockToleranceMs: 2000,
      scope: { projectIds: [ids.changeProjectId], issueTypeIds: [ids.emergencyTypeId] },
      rules: [
        {
          ruleId: 'ecab-within-window',
          display: 'ECAB approval within the window',
          gateStatusIds: [ids.implementingStatusId],
          includeInitialStatus: true,
          approvalName: ids.emergencyApprovalName ?? ids.approvalName,
          windowMs: ids.emergencyWindowMs ?? 86_400_000
        }
      ]
    });
  }
  return seeds;
}
