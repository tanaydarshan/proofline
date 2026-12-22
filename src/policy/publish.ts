// Publishes the next immutable version of a policy (blueprint 7.2 P5 and P6, design fix 1).
// Takes the store and the clock as arguments, so it runs in tests without Forge.

import { createHash } from 'node:crypto';
import { canonicalJson, type PolicyVersion } from '@proofline/engine';
import { validateDraft, type PolicyIssue } from './validate';

export type CreateResult = 'CREATED' | 'EXISTS';

/** Hari's storage implements this on @forge/kvs; tests use an in-memory copy. */
export interface PolicyStore {
  /** Every stored version of one policy, in any order. */
  listVersions(policyId: string): Promise<PolicyVersion[]>;
  /** Every stored version of every policy, in any order. */
  listAllVersions(): Promise<PolicyVersion[]>;
  /** Writes once under <policyId> and <version>. Returns EXISTS, and writes nothing, if that key is taken. */
  createVersion(version: PolicyVersion): Promise<CreateResult>;
}

export interface PublishDeps {
  store: PolicyStore;
  /** Server time. Never taken from the draft. */
  now(): number;
  observedSkewMs?: number;
}

export type PublishResult =
  | { kind: 'PUBLISHED'; version: PolicyVersion; warnings: PolicyIssue[] }
  | { kind: 'REJECTED'; errors: PolicyIssue[]; warnings: PolicyIssue[] }
  | { kind: 'CONFLICT'; message: string };

export const CONFLICT_MESSAGE = 'Someone else published this policy at the same moment. Reload the policy and try again.';

/** SHA-256 of the canonical JSON of the version without "hash" (engine contract). */
export function policyHash(version: Omit<PolicyVersion, 'hash'>): string {
  const unsigned: Record<string, unknown> = { ...version };
  delete unsigned.hash;
  return createHash('sha256').update(canonicalJson(unsigned), 'utf8').digest('hex');
}

/** True when the stored text still matches its hash. */
export function hashMatches(version: PolicyVersion): boolean {
  return policyHash(version) === version.hash;
}

export function newestVersion(versions: PolicyVersion[]): PolicyVersion | null {
  let newest: PolicyVersion | null = null;
  for (const version of versions) {
    if (!newest || version.version > newest.version) newest = version;
  }
  return newest;
}

/**
 * Validates the draft, then creates version = highest stored version + 1 (P5).
 * publishedAtMs is server time; effectiveFromMs is the chosen "applies to changes from" date and
 * may not be earlier than the previous version's (P6, design fix 1). A concurrent publisher
 * re-reads and retries once, then reports a conflict.
 */
export async function publishPolicy(input: unknown, deps: PublishDeps): Promise<PublishResult> {
  const checked = validateDraft(input, { observedSkewMs: deps.observedSkewMs });
  if (!checked.ok) return { kind: 'REJECTED', errors: checked.errors, warnings: checked.warnings };
  const { draft, warnings } = checked;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const latest = newestVersion(await deps.store.listVersions(draft.policyId));
    if (latest && draft.effectiveFromMs < latest.effectiveFromMs) {
      const errors: PolicyIssue[] = [
        {
          check: 'P6',
          path: '$.effectiveFromMs',
          message: `This date is earlier than the date version ${latest.version} applies from. Choose that date or a later one.`
        }
      ];
      return { kind: 'REJECTED', errors, warnings };
    }

    const unsigned: Omit<PolicyVersion, 'hash'> = {
      ...draft,
      version: (latest?.version ?? 0) + 1,
      publishedAtMs: deps.now()
    };
    const version: PolicyVersion = { ...unsigned, hash: policyHash(unsigned) };
    if ((await deps.store.createVersion(version)) === 'CREATED') {
      return { kind: 'PUBLISHED', version, warnings };
    }
  }
  return { kind: 'CONFLICT', message: CONFLICT_MESSAGE };
}
