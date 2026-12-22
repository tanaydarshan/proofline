import { describe, expect, it } from 'vitest';
import {
  dateInputToMs,
  draftFromForm,
  emptyForm,
  formFromDraft,
  formProblems,
  msToDateInput,
  policyIdFromName,
  requirementText,
  statusesFor,
  statusNames,
  type PolicyForm
} from './form';
import type { ApprovalRuleDraft, PolicyDraft, PriorStatusRuleDraft, SiteWorkType } from './types';

const WORK_TYPES: SiteWorkType[] = [
  {
    id: '10009',
    name: '[System] Change',
    subtask: false,
    statuses: [
      { id: '10013', name: 'Authorize', categoryKey: 'indeterminate' },
      { id: '10011', name: 'Implementing', categoryKey: 'indeterminate' }
    ]
  },
  { id: '10002', name: 'Task', subtask: false, statuses: [{ id: '10014', name: 'Done', categoryKey: 'done' }] },
  { id: '10003', name: 'Sub-task', subtask: true, statuses: [{ id: '99', name: 'Hidden', categoryKey: 'new' }] }
];

const filled: PolicyForm = {
  ...emptyForm(),
  name: 'CAB approval',
  projectId: '10201',
  issueTypeId: '10009',
  gateStatusId: '10011',
  approvalName: 'Authorize'
};

describe('policy form', () => {
  it('makes a valid policy id from any name', () => {
    expect(policyIdFromName('CAB approval (CHG)')).toBe('cab-approval-chg');
    expect(policyIdFromName('2nd review')).toBe('nd-review');
    expect(policyIdFromName('A')).toMatch(/^[a-z][a-z0-9-]{2,40}$/);
    expect(policyIdFromName('x'.repeat(80))).toHaveLength(41);
  });

  it('turns the date field into local midnight and back', () => {
    const ms = dateInputToMs('2026-01-01');
    expect(ms).not.toBeNull();
    expect(new Date(ms ?? 0).getHours()).toBe(0);
    expect(msToDateInput(ms ?? 0)).toBe('2026-01-01');
    expect(dateInputToMs('2026-02-30')).toBeNull();
    expect(dateInputToMs('01/01/2026')).toBeNull();
  });

  it('lists statuses of the chosen work type, or of all of them, without sub-tasks', () => {
    expect(statusesFor(WORK_TYPES, '10009').map((s) => s.name)).toEqual(['Authorize', 'Implementing']);
    expect(statusesFor(WORK_TYPES, '').map((s) => s.name)).toEqual(['Authorize', 'Done', 'Implementing']);
  });

  it('builds an approval draft with ids and the chosen window', () => {
    const statuses = statusesFor(WORK_TYPES, '10009');
    const draft = draftFromForm({ ...filled, windowMinutes: '2' }, statuses);
    expect(draft).toMatchObject({
      policyId: 'cab-approval',
      scope: { projectIds: ['10201'], issueTypeIds: ['10009'] },
      rules: [{ display: 'Authorize approval before Implementing', gateStatusIds: ['10011'], approvalName: 'Authorize', windowMs: 120_000 }],
      effectiveFromMs: dateInputToMs('2026-01-01')
    });
    expect(draftFromForm(filled, statuses).rules[0]).toMatchObject({ windowMs: null });
  });

  it('builds a required-step draft for any work type', () => {
    const draft = draftFromForm(
      { ...filled, issueTypeId: '', requirement: 'PRIOR_STATUS', priorStatusId: '10013', approvalName: '' },
      statusesFor(WORK_TYPES, '')
    );
    expect(draft.scope.issueTypeIds).toEqual([]);
    expect(draft.rules[0]).toEqual({
      ruleId: 'step-before-gate',
      display: 'Authorize before Implementing',
      gateStatusIds: ['10011'],
      includeInitialStatus: true,
      requiredPriorStatusIds: ['10013']
    });
  });

  it('keeps the policy id when starting a new version', () => {
    const draft = draftFromForm({ ...filled, policyId: 'standard-change', lockedPolicyId: true, name: 'Renamed' }, []);
    expect(draft.policyId).toBe('standard-change');
  });

  it('round-trips a one-rule draft and refuses multi-rule ones', () => {
    const draft: PolicyDraft = draftFromForm({ ...filled, windowMinutes: '60' }, statusesFor(WORK_TYPES, '10009'));
    const form = formFromDraft(draft, true);
    expect(form).toMatchObject({ ...filled, windowMinutes: '60', policyId: 'cab-approval', lockedPolicyId: true });
    expect(formFromDraft({ ...draft, rules: [...draft.rules, ...draft.rules] }, true)).toBeNull();
  });

  it('names what is missing before sending', () => {
    expect(formProblems(emptyForm())).toEqual([
      'Give the policy a name.',
      'Choose a project.',
      'Choose the status where work starts.',
      'Enter the approval name.'
    ]);
    expect(formProblems(filled)).toEqual([]);
    expect(formProblems({ ...filled, requirement: 'PRIOR_STATUS', priorStatusId: '10011' })).toEqual([
      'The earlier status must differ from the status where work starts.'
    ]);
  });
});

describe('published rules show status names', () => {
  const names = statusNames(WORK_TYPES);
  const step: PriorStatusRuleDraft = {
    ruleId: 'review-before-done',
    display: 'In Review before Done',
    gateStatusIds: ['10014'],
    includeInitialStatus: true,
    requiredPriorStatusIds: ['10013']
  };
  const approval: ApprovalRuleDraft = {
    ruleId: 'cab',
    display: 'Authorize before Implementing',
    gateStatusIds: ['10011'],
    includeInitialStatus: true,
    approvalName: 'Authorize',
    windowMs: null
  };

  it('reads names from every work type, sub-tasks included', () => {
    expect(names.get('10013')).toBe('Authorize');
    expect(names.get('99')).toBe('Hidden');
  });

  it('names the earlier status a step rule needs', () => {
    expect(requirementText(step, 'Earlier status 10013 before the gate', names)).toBe(
      'Earlier status "Authorize" before the gate'
    );
    expect(
      requirementText({ ...step, requiredPriorStatusIds: ['10013', '10011'] }, 'Earlier status 10013 or 10011 before the gate', names)
    ).toBe('Earlier status "Authorize" or "Implementing" before the gate');
  });

  it('names the status an approval must follow', () => {
    const anchored: ApprovalRuleDraft = { ...approval, anchor: { kind: 'STATUS_ENTERED', statusIds: ['10014'] } };
    expect(requirementText(anchored, 'JSM approval "Authorize", before the gate, after status 10014', names)).toBe(
      'JSM approval "Authorize", before the gate, after status "Done"'
    );
  });

  it("keeps the server's sentence when there is nothing to name or a name is unknown", () => {
    const plain = 'JSM approval "Authorize", before the gate';
    expect(requirementText(approval, plain, names)).toBe(plain);
    expect(requirementText(step, 'Earlier status 10013 before the gate', new Map())).toBe('Earlier status 10013 before the gate');
    expect(requirementText({ ...step, requiredPriorStatusIds: ['10013', '404'] }, 'server text', names)).toBe('server text');
    expect(requirementText(undefined, 'server text', names)).toBe('server text');
  });
});
