// JSM approvals as returned now. This is not a historical record.

import type { EpochMs } from './events.js';

/** Any finalDecision other than approved, declined or pending is UNKNOWN. */
export type Decision = 'APPROVED' | 'DECLINED' | 'PENDING' | 'UNKNOWN';

export interface ApproverDecision {
  accountId: string | null;
  decision: Decision;
}

export interface ApprovalCycle {
  approvalId: string;
  name: string;
  decision: Decision;
  createdMs: EpochMs | null;
  completedMs: EpochMs | null;
  approvers: ApproverDecision[];
  /** "approval:<id>" */
  evidenceId: string;
}
