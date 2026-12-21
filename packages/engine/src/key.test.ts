import { describe, expect, it } from 'vitest';
import { canonicalJson, evaluationKey } from './key.js';
import type { EvaluationKeyParts } from './evaluation.js';

const parts: EvaluationKeyParts = {
  issueId: '10001',
  policyId: 'standard-change',
  policyVersion: 1,
  ruleId: 'cab-before-implement',
  gateEventId: '10001:initial-status',
};

describe('canonicalJson', () => {
  it('sorts object keys at every depth and keeps array order', () => {
    expect(canonicalJson({ b: [{ d: 1, c: 'x' }, 2], a: null })).toBe('{"a":null,"b":[{"c":"x","d":1},2]}');
  });

  it('treats undefined the way JSON does', () => {
    expect(canonicalJson({ a: undefined, b: [undefined] })).toBe('{"b":[null]}');
  });
});

describe('evaluationKey', () => {
  it('is the SHA-256 of the five parts as a JSON array', () => {
    // Computed with: printf '%s' '["10001","standard-change",1,"cab-before-implement","10001:initial-status"]' | sha256sum
    expect(evaluationKey(parts)).toBe('ee89e7f193f44f345627d4ac46f94101ff6aeecaf5918a66b8a8e3aed4bd25b6');
  });

  it('changes when any part changes', () => {
    const variants: EvaluationKeyParts[] = [
      parts,
      { ...parts, issueId: '10002' },
      { ...parts, policyId: 'normal-change' },
      { ...parts, policyVersion: 2 },
      { ...parts, policyVersion: null },
      { ...parts, ruleId: 'other' },
      { ...parts, gateEventId: '10001:cl:5:0' },
    ];
    expect(new Set(variants.map(evaluationKey)).size).toBe(variants.length);
  });
});
