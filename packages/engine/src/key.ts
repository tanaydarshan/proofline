// Deterministic keys: the same input gives the same result on every run and machine.

import { createHash } from 'node:crypto';
import type { EvaluationKeyParts } from './evaluation.js';

/** JSON with object keys sorted at every depth. Used for keys and policy hashes. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : canonicalJson(item))).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .sort()
      .filter((key) => record[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

export function evaluationKey(parts: EvaluationKeyParts): string {
  const { issueId, policyId, policyVersion, ruleId, gateEventId } = parts;
  const input = canonicalJson([issueId, policyId, policyVersion, ruleId, gateEventId]);
  return createHash('sha256').update(input, 'utf8').digest('hex');
}
