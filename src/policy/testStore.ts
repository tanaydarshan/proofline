// In-memory PolicyStore and sample drafts. Used only by *.test.ts files.
import type { PolicyVersion } from '@proofline/engine';
import type { CreateResult, PolicyStore } from './publish';

export const JAN_1_2026 = Date.UTC(2026, 0, 1);
export const DEC_22_2026 = Date.UTC(2026, 11, 22, 3, 0, 0);

export class MemoryPolicyStore implements PolicyStore {
  readonly rows = new Map<string, PolicyVersion>();
  /** Versions another publisher writes just before ours, to simulate a race. */
  readonly raceQueue: PolicyVersion[] = [];

  async listVersions(policyId: string): Promise<PolicyVersion[]> {
    return [...this.rows.values()].filter((row) => row.policyId === policyId);
  }

  async listAllVersions(): Promise<PolicyVersion[]> {
    return [...this.rows.values()];
  }

  async createVersion(version: PolicyVersion): Promise<CreateResult> {
    const raced = this.raceQueue.shift();
    if (raced) this.rows.set(`${raced.policyId}#${raced.version}`, raced);
    const key = `${version.policyId}#${version.version}`;
    if (this.rows.has(key)) return 'EXISTS';
    this.rows.set(key, structuredClone(version));
    return 'CREATED';
  }
}

/** The demo site's change policy (docs/demo-seed.md). */
export function approvalDraft(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    policyId: 'standard-change',
    name: 'Standard change',
    status: 'ACTIVE',
    clockToleranceMs: 1000,
    effectiveFromMs: JAN_1_2026,
    scope: { projectIds: ['10201'], issueTypeIds: ['10009'] },
    rules: [
      {
        ruleId: 'cab-before-implement',
        display: 'CAB approval before Implementing',
        gateStatusIds: ['10011'],
        includeInitialStatus: true,
        approvalName: 'Authorize',
        windowMs: null
      }
    ],
    ...overrides
  };
}

/** A Jira Software review rule (plan U3). */
export function priorStatusDraft(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    policyId: 'code-review-dev',
    name: 'Code review before Done',
    status: 'ACTIVE',
    clockToleranceMs: 1000,
    effectiveFromMs: JAN_1_2026,
    scope: { projectIds: ['10300'], issueTypeIds: [] },
    rules: [
      {
        ruleId: 'review-before-done',
        display: 'In Review before Done',
        gateStatusIds: ['10302'],
        includeInitialStatus: true,
        requiredPriorStatusIds: ['10301']
      }
    ],
    ...overrides
  };
}

export function withRule(draft: Record<string, unknown>, rule: Record<string, unknown>): Record<string, unknown> {
  const rules = draft.rules as Record<string, unknown>[];
  return { ...draft, rules: [{ ...rules[0], ...rule }] };
}
