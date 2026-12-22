// PolicyStore on plain @forge/kvs keys policy:<policyId>:<version> (plan: Hari's storage keys).
// Tanay wrote it so the Policies screen works before storage lands; Hari may move it to src/storage.

import { kvs, ForgeKvsAPIError, WhereConditions } from '@forge/kvs';
import type { PolicyVersion } from '@proofline/engine';
import type { CreateResult, PolicyStore } from './publish';
import { DEFAULT_OBSERVED_SKEW_MS } from './validate';

const PREFIX = 'policy:';
const PAGE_SIZE = 100;
/** A guard against a runaway cursor loop; far above any real number of versions. */
const MAX_PAGES = 50;

export function policyKey(policyId: string, version: number): string {
  return `${PREFIX}${policyId}:${version}`;
}

/** Create-once failures only. Every other storage error is rethrown (blueprint: isConflict). */
export function isCreateOnceConflict(error: unknown): boolean {
  return error instanceof ForgeKvsAPIError && error.responseDetails.status === 409;
}

async function listByPrefix(prefix: string): Promise<PolicyVersion[]> {
  const versions: PolicyVersion[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    let query = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(PAGE_SIZE);
    if (cursor) query = query.cursor(cursor);
    const result = await query.getMany<PolicyVersion>();
    for (const row of result.results) versions.push(row.value);
    cursor = result.nextCursor;
    if (!cursor) return versions;
  }
  throw new Error(`Policy list did not finish after ${MAX_PAGES} pages.`);
}

/** config:engine { observedSkewMs } (blueprint 8.2), written by test A7. Default 2,000 ms. */
export async function readObservedSkewMs(): Promise<number> {
  const config = await kvs.get<{ observedSkewMs?: unknown }>('config:engine');
  const value = config?.observedSkewMs;
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : DEFAULT_OBSERVED_SKEW_MS;
}

export const kvsPolicyStore: PolicyStore = {
  listVersions: (policyId) => listByPrefix(`${PREFIX}${policyId}:`),
  listAllVersions: () => listByPrefix(PREFIX),
  async createVersion(version): Promise<CreateResult> {
    try {
      await kvs.set(policyKey(version.policyId, version.version), version, { keyPolicy: 'FAIL_IF_EXISTS' });
      return 'CREATED';
    } catch (error) {
      if (isCreateOnceConflict(error)) return 'EXISTS';
      throw error;
    }
  }
};
