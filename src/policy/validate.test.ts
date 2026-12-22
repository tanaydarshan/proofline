import { describe, expect, it } from 'vitest';
import { validateDraft } from './validate';
import { approvalDraft, priorStatusDraft, withRule } from './testStore';

function errorsOf(input: unknown) {
  const result = validateDraft(input);
  return result.ok ? [] : result.errors.map((issue) => `${issue.check} ${issue.path}`);
}

describe('validateDraft: valid drafts', () => {
  it('accepts the demo change policy and returns a typed draft', () => {
    const result = validateDraft(approvalDraft());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.rules[0]).toMatchObject({ approvalName: 'Authorize', windowMs: null });
    expect(result.warnings).toEqual([]);
  });

  it('accepts a required-step rule (U3) with any work type', () => {
    const result = validateDraft(priorStatusDraft());
    expect(result.ok).toBe(true);
  });

  it('accepts an approval window and an anchor', () => {
    const draft = withRule(approvalDraft(), {
      windowMs: 120_000,
      anchor: { kind: 'STATUS_ENTERED', statusIds: ['10012'] }
    });
    expect(validateDraft(draft).ok).toBe(true);
  });

  it('accepts a retired version with no rules (P7)', () => {
    expect(validateDraft(approvalDraft({ status: 'RETIRED', rules: [] })).ok).toBe(true);
  });

  it('trims the name', () => {
    const result = validateDraft(approvalDraft({ name: '  Standard change  ' }));
    expect(result.ok && result.draft.name).toBe('Standard change');
  });
});

describe('validateDraft: P1 shape', () => {
  it('rejects a non-object', () => {
    expect(errorsOf(null)).toEqual(['P1 $']);
    expect(errorsOf([])).toEqual(['P1 $']);
  });

  it('rejects the server-assigned fields', () => {
    const errors = errorsOf(approvalDraft({ version: 3, hash: 'abc', publishedAtMs: 1 }));
    expect(errors).toEqual(['P1 $.version', 'P1 $.hash', 'P1 $.publishedAtMs']);
  });

  it('rejects unknown fields at every level with their path', () => {
    const draft = approvalDraft({ scope: { projectIds: ['10201'], issueTypeIds: [], extra: 1 } });
    expect(errorsOf(withRule(draft, { colour: 'red' }))).toEqual(['P1 $.scope.extra', 'P1 $.rules[0].colour']);
  });

  it('checks the policy id pattern', () => {
    expect(errorsOf(approvalDraft({ policyId: 'Standard Change' }))).toEqual(['P1 $.policyId']);
    expect(errorsOf(approvalDraft({ policyId: 'ab' }))).toEqual(['P1 $.policyId']);
    expect(errorsOf(approvalDraft({ policyId: '1abc' }))).toEqual(['P1 $.policyId']);
  });

  it('requires numeric ids, never names', () => {
    const draft = approvalDraft({ scope: { projectIds: ['CHG'], issueTypeIds: [] } });
    expect(errorsOf(draft)).toEqual(['P1 $.scope.projectIds[0]']);
    expect(errorsOf(withRule(approvalDraft(), { gateStatusIds: ['Implementing'] }))).toEqual([
      'P1 $.rules[0].gateStatusIds[0]'
    ]);
  });

  it('needs at least one project and one gate', () => {
    expect(errorsOf(approvalDraft({ scope: { projectIds: [], issueTypeIds: [] } }))).toEqual(['P1 $.scope.projectIds']);
    expect(errorsOf(withRule(approvalDraft(), { gateStatusIds: [] }))).toEqual(['P1 $.rules[0].gateStatusIds']);
  });

  it('rejects duplicate ids in a list', () => {
    const draft = approvalDraft({ scope: { projectIds: ['10201', '10201'], issueTypeIds: [] } });
    expect(errorsOf(draft)).toEqual(['P1 $.scope.projectIds']);
  });

  it('checks the tolerance range (0 to 300,000 ms)', () => {
    expect(errorsOf(approvalDraft({ clockToleranceMs: -1 }))).toEqual(['P1 $.clockToleranceMs']);
    expect(errorsOf(approvalDraft({ clockToleranceMs: 300_001 }))).toEqual(['P1 $.clockToleranceMs']);
    expect(errorsOf(approvalDraft({ clockToleranceMs: 1.5 }))).toEqual(['P1 $.clockToleranceMs']);
    expect(errorsOf(approvalDraft({ clockToleranceMs: 0 }))).toEqual([]);
  });

  it('checks the window range (1 minute to 30 days)', () => {
    expect(errorsOf(withRule(approvalDraft(), { windowMs: 59_999 }))).toEqual(['P1 $.rules[0].windowMs']);
    expect(errorsOf(withRule(approvalDraft(), { windowMs: 30 * 86_400_000 + 1 }))).toEqual(['P1 $.rules[0].windowMs']);
    expect(errorsOf(withRule(approvalDraft(), { windowMs: 60_000 }))).toEqual([]);
  });

  it('requires windowMs on an approval rule, even when it is null', () => {
    const rules = [{ ...(approvalDraft().rules as Record<string, unknown>[])[0] }];
    delete rules[0]!.windowMs;
    expect(errorsOf(approvalDraft({ rules }))).toEqual(['P1 $.rules[0].windowMs']);
  });

  it('rejects an "applies from" date given in seconds', () => {
    expect(errorsOf(approvalDraft({ effectiveFromMs: 1_767_225_600 }))).toEqual(['P1 $.effectiveFromMs']);
  });

  it('checks the anchor shape', () => {
    expect(errorsOf(withRule(approvalDraft(), { anchor: { kind: 'LATER', statusIds: ['1'] } }))).toEqual([
      'P1 $.rules[0].anchor.kind'
    ]);
  });

  it('requires status ACTIVE or RETIRED', () => {
    expect(errorsOf(approvalDraft({ status: 'DRAFT' }))).toEqual(['P1 $.status']);
  });
});

describe('validateDraft: U3 exactly one requirement', () => {
  it('rejects a rule with both an approval and an earlier status', () => {
    expect(errorsOf(withRule(approvalDraft(), { requiredPriorStatusIds: ['10012'] }))).toEqual(['U3 $.rules[0]']);
  });

  it('rejects a rule with neither', () => {
    const rules = [{ ...(approvalDraft().rules as Record<string, unknown>[])[0] }];
    delete rules[0]!.approvalName;
    expect(errorsOf(approvalDraft({ rules }))).toEqual(['U3 $.rules[0]']);
  });

  it('rejects a window or anchor on a required-step rule', () => {
    expect(errorsOf(withRule(priorStatusDraft(), { windowMs: 60_000 }))).toEqual(['U3 $.rules[0].windowMs']);
  });
});

describe('validateDraft: cross-checks', () => {
  it('P2: ruleIds are unique', () => {
    const rule = (approvalDraft().rules as Record<string, unknown>[])[0]!;
    const draft = approvalDraft({ rules: [rule, { ...rule, gateStatusIds: ['10016'] }] });
    expect(errorsOf(draft)).toEqual(['P2 $.rules[1].ruleId']);
  });

  it('P3: an anchor status cannot also be a gate of the same rule', () => {
    const draft = withRule(approvalDraft(), { anchor: { kind: 'STATUS_ENTERED', statusIds: ['10011'] } });
    expect(errorsOf(draft)).toEqual(['P3 $.rules[0].anchor.statusIds']);
  });

  it('P3: a required earlier status cannot also be a gate', () => {
    expect(errorsOf(withRule(priorStatusDraft(), { requiredPriorStatusIds: ['10302'] }))).toEqual([
      'P3 $.rules[0].requiredPriorStatusIds'
    ]);
  });

  it('P4: two rules cannot guard the same gate with the same approval', () => {
    const rule = (approvalDraft().rules as Record<string, unknown>[])[0]!;
    const draft = approvalDraft({ rules: [rule, { ...rule, ruleId: 'second-rule', windowMs: 3_600_000 }] });
    expect(errorsOf(draft)).toEqual(['P4 $.rules[1].gateStatusIds']);
  });

  it('P4: different approvals at the same gate are fine', () => {
    const rule = (approvalDraft().rules as Record<string, unknown>[])[0]!;
    const draft = approvalDraft({ rules: [rule, { ...rule, ruleId: 'security-review', approvalName: 'Security' }] });
    expect(errorsOf(draft)).toEqual([]);
  });

  it('P7: an active policy needs a rule, a retired one has none', () => {
    expect(errorsOf(approvalDraft({ rules: [] }))).toEqual(['P7 $.rules']);
    expect(errorsOf(approvalDraft({ status: 'RETIRED' }))).toEqual(['P7 $.rules']);
  });

  it('P8: warns, but accepts, a window no more than twice the effective tolerance', () => {
    // Effective tolerance is max(clockToleranceMs, observedSkewMs) = max(1000, 60,000).
    const result = validateDraft(withRule(approvalDraft(), { windowMs: 120_000 }), { observedSkewMs: 60_000 });
    expect(result.ok).toBe(true);
    expect(result.warnings.map((issue) => `${issue.check} ${issue.path}`)).toEqual(['P8 $.rules[0].windowMs']);

    const roomy = validateDraft(withRule(approvalDraft(), { windowMs: 120_001 }), { observedSkewMs: 60_000 });
    expect(roomy.warnings).toEqual([]);
  });

  it('collects every error in one pass', () => {
    const draft = approvalDraft({ policyId: 'X', name: '', status: 'NOPE' });
    expect(errorsOf(draft)).toEqual(['P1 $.policyId', 'P1 $.name', 'P1 $.status']);
  });
});
