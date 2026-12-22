// Stored results on plain @forge/kvs keys result:<issueId> (plan: Hari's storage; built by Tanay on 22 Dec).
// Storage never duplicates a result and never lets a weaker one replace a final one (blueprint 8.3).
// Pre-flight results are never stored, and neither is any NOT_APPLICABLE row.

import { rollUp, type ActorType, type InvestigationResult, type PersistedVerdict, type ReasonCode, type Verdict } from '@proofline/engine';

/** One evaluation as stored: no evidence text and no people, only what the audit and Rovo need. */
export interface StoredRow {
  key: string;
  policyId: string;
  policyVersion: number | null;
  policyName: string | null;
  policyHash: string | null;
  ruleId: string;
  ruleDisplay: string | null;
  gateEventId: string;
  gateAtMs: number | null;
  gateActorType: ActorType;
  verdict: PersistedVerdict;
  reason: ReasonCode;
  final: boolean;
  retrievedAtMs: number;
  engineVersion: string;
  /** Set when a later final read disagreed with this final row. The row is kept; the change is noted. */
  driftSeenAtMs?: number;
}

export interface StoredResult {
  issueId: string;
  issueKey: string;
  headline: Verdict;
  checkedAtMs: number;
  rows: StoredRow[];
}

export interface ResultStore {
  get(issueId: string): Promise<StoredResult | null>;
  put(result: StoredResult): Promise<void>;
}

export const resultKey = (issueId: string) => `result:${issueId}`;

export function toRows(result: InvestigationResult): StoredRow[] {
  return result.evaluations.map((evaluation) => ({
    key: evaluation.key,
    policyId: evaluation.policyId,
    policyVersion: evaluation.policyVersion,
    policyName: evaluation.policy?.name ?? null,
    policyHash: evaluation.policy?.hash ?? null,
    ruleId: evaluation.ruleId,
    ruleDisplay: evaluation.policy?.ruleDisplay ?? null,
    gateEventId: evaluation.gateEventId,
    gateAtMs: evaluation.gateAtMs,
    gateActorType: evaluation.gateActorType,
    verdict: evaluation.verdict,
    reason: evaluation.reason,
    final: evaluation.final,
    retrievedAtMs: evaluation.retrievedAtMs,
    engineVersion: evaluation.engineVersion
  }));
}

/** Blueprint 8.3 for one key. */
function mergeOne(existing: StoredRow | undefined, incoming: StoredRow): StoredRow {
  if (!existing) return incoming;
  if (existing.engineVersion !== incoming.engineVersion) return incoming;
  if (existing.final) {
    if (incoming.final && incoming.verdict !== existing.verdict) return { ...existing, driftSeenAtMs: incoming.retrievedAtMs };
    return existing;
  }
  return incoming.retrievedAtMs >= existing.retrievedAtMs ? incoming : existing;
}

const HISTORY_GATE = ':history';

export function mergeRows(existing: StoredRow[], incoming: StoredRow[]): StoredRow[] {
  const byKey = new Map(existing.map((row) => [row.key, row]));
  const merged = new Map<string, StoredRow>();
  for (const row of incoming) merged.set(row.key, mergeOne(byKey.get(row.key), row));
  // A final row the new read did not see again (for example, history only partly read) is kept.
  for (const row of existing) if (!merged.has(row.key) && row.final) merged.set(row.key, row);

  const rows = [...merged.values()];
  // The "<issueId>:history" pseudo-gate is hidden once the same policy has a row on a real gate.
  return rows.filter(
    (row) =>
      !row.gateEventId.endsWith(HISTORY_GATE) ||
      !rows.some((other) => other.policyId === row.policyId && !other.gateEventId.endsWith(HISTORY_GATE))
  );
}

export function merge(existing: StoredResult | null, result: InvestigationResult): StoredResult {
  const rows = mergeRows(existing?.rows ?? [], toRows(result));
  return {
    issueId: result.issueId,
    issueKey: result.issueKey,
    headline: rollUp(rows.map((row) => row.verdict)),
    checkedAtMs: result.generatedAtMs,
    rows
  };
}

/**
 * Saves a recorded result. Pre-flight is never stored. A check with nothing to judge stores no rows, only that
 * the request was checked and when, so Rovo need not check it again until the request changes.
 */
export async function saveResult(store: ResultStore, result: InvestigationResult): Promise<StoredResult | null> {
  if (result.mode !== 'RECORD') return null;
  const merged = merge(await store.get(result.issueId), result);
  await store.put(merged);
  return merged;
}
