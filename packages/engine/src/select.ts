// Picks the policy version in force at a gate (blueprint 6.2). The latest version is never a default.

import type { EpochMs } from './events.js';
import type { PolicyVersion, VersionSelection } from './policy.js';

/** "versions" are all the versions of one policy. */
export function selectVersion(versions: PolicyVersion[], gateMs: EpochMs | null, skewMs: number): VersionSelection {
  if (gateMs === null) return { kind: 'UNRESOLVED' };

  let newest: PolicyVersion | undefined;
  for (const version of versions) {
    if (version.effectiveFromMs + skewMs > gateMs) continue;
    if (!newest || version.version > newest.version) newest = version;
  }
  return newest && newest.status === 'ACTIVE' ? { kind: 'VERSION', version: newest } : { kind: 'UNCOVERED' };
}
