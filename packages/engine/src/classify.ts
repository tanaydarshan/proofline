// The one place where a completion time is compared with the anchor, gate and deadline (blueprint 6.5).

import type { EpochMs } from './events.js';

export type ApprovalTiming =
  | 'BEFORE_GATE'
  | 'WITHIN_WINDOW'
  | 'AFTER_GATE_NO_WINDOW'
  | 'AFTER_WINDOW'
  | 'PREDATES_ANCHOR'
  | 'AMBIGUOUS';

export function classifyApproval(
  completedMs: EpochMs,
  gateMs: EpochMs,
  windowMs: number | null,
  anchorMs: EpochMs | null,
  toleranceMs: number,
): ApprovalTiming {
  /** Two times within the tolerance of each other cannot be ordered. */
  const tooClose = (other: EpochMs) => Math.abs(completedMs - other) <= toleranceMs;

  if (anchorMs !== null) {
    if (tooClose(anchorMs)) return 'AMBIGUOUS';
    if (completedMs < anchorMs) return 'PREDATES_ANCHOR';
  }
  if (tooClose(gateMs)) return 'AMBIGUOUS';
  if (completedMs < gateMs) return 'BEFORE_GATE';
  if (windowMs === null) return 'AFTER_GATE_NO_WINDOW';

  const deadlineMs = gateMs + windowMs;
  if (tooClose(deadlineMs)) return 'AMBIGUOUS';
  return completedMs < deadlineMs ? 'WITHIN_WINDOW' : 'AFTER_WINDOW';
}
