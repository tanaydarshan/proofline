import { describe, expect, it } from 'vitest';
import { DEFAULT_EFFECTIVE_FROM_MS, policyIdFor, recommendPolicies, type SiteProject, type SiteStatus } from './recommend';
import { validateDraft } from './validate';

const s = (id: string, name: string, categoryKey: string): SiteStatus => ({ id, name, categoryKey });

/** Shapes copied from the demo site (/rest/api/3/project/CHG/statuses), names only. */
const CHG: SiteProject = {
  id: '10201',
  key: 'CHG',
  name: 'Change Management',
  projectTypeKey: 'service_desk',
  workTypes: [
    { id: '10002', name: 'Task', subtask: false, statuses: [s('1', 'To Do', 'new'), s('10014', 'Done', 'done')] },
    {
      id: '10008',
      name: '[System] Service request with approvals',
      subtask: false,
      statuses: [s('10020', 'Waiting for approval', 'new'), s('10014', 'Done', 'done')]
    },
    {
      id: '10009',
      name: '[System] Change',
      subtask: false,
      statuses: [
        s('10010', 'Review', 'new'),
        s('10012', 'Planning', 'indeterminate'),
        s('10013', 'Authorize', 'indeterminate'),
        s('10016', 'Awaiting implementation', 'indeterminate'),
        s('10011', 'Implementing', 'indeterminate'),
        s('10014', 'Completed', 'done')
      ]
    },
    { id: '10003', name: 'Sub-task', subtask: true, statuses: [] }
  ]
};

const DEV: SiteProject = {
  id: '10300',
  key: 'DEV',
  name: 'Developer project',
  projectTypeKey: 'software',
  workTypes: [
    {
      id: '10400',
      name: 'Story',
      subtask: false,
      statuses: [s('1', 'To Do', 'new'), s('3', 'In Progress', 'indeterminate'), s('10301', 'In Review', 'indeterminate'), s('10302', 'Done', 'done')]
    },
    {
      id: '10401',
      name: 'Bug',
      subtask: false,
      statuses: [s('1', 'To Do', 'new'), s('10301', 'In Review', 'indeterminate'), s('10302', 'Done', 'done')]
    }
  ]
};

const options = { effectiveFromMs: DEFAULT_EFFECTIVE_FROM_MS };

describe('recommendPolicies', () => {
  it('finds the CHG change approval with status ids, never names', () => {
    const [change] = recommendPolicies([CHG], options);
    expect(change).toMatchObject({ kind: 'CHANGE_APPROVAL', projectKey: 'CHG', title: 'Authorize approval before Implementing' });
    expect(change?.draft).toMatchObject({
      policyId: 'change-approval-chg',
      effectiveFromMs: DEFAULT_EFFECTIVE_FROM_MS,
      scope: { projectIds: ['10201'], issueTypeIds: ['10009'] },
      rules: [{ gateStatusIds: ['10011'], approvalName: 'Authorize', windowMs: null, includeInitialStatus: true }]
    });
  });

  it('finds "Code review before Done" in a software project and covers every work type', () => {
    const [review] = recommendPolicies([DEV], options);
    expect(review).toMatchObject({ kind: 'REVIEW_BEFORE_DONE', title: 'Code review before Done' });
    expect(review?.draft.scope).toEqual({ projectIds: ['10300'], issueTypeIds: [] });
    expect(review?.draft.rules[0]).toMatchObject({ gateStatusIds: ['10302'], requiredPriorStatusIds: ['10301'] });
  });

  it('names other review steps plainly and lists only the work types that have both statuses', () => {
    const design: SiteProject = {
      ...DEV,
      key: 'TD',
      workTypes: [
        { id: '1', name: 'Epic', subtask: false, statuses: [s('5', 'Architecture Review', 'indeterminate'), s('6', 'Done', 'done')] },
        { id: '2', name: 'Task', subtask: false, statuses: [s('6', 'Done', 'done')] }
      ]
    };
    const [review] = recommendPolicies([design], options);
    expect(review?.title).toBe('Architecture Review before Done');
    expect(review?.draft.scope.issueTypeIds).toEqual(['1']);
  });

  it('ignores triage statuses such as "Under review" that come first, not before Done', () => {
    const triage: SiteProject = {
      ...DEV,
      projectTypeKey: 'business',
      workTypes: [{ id: '1', name: 'Task', subtask: false, statuses: [s('7', 'Under review', 'new'), s('6', 'Done', 'done')] }]
    };
    expect(recommendPolicies([triage], options)).toEqual([]);
  });

  it('never treats a rejection as the finish line (seen on the demo site: "In Review before Rejected")', () => {
    const procurement: SiteProject = {
      ...DEV,
      key: 'PROC',
      projectTypeKey: 'business',
      workTypes: [
        {
          id: '1',
          name: 'Purchase',
          subtask: false,
          statuses: [s('8', 'In Review', 'indeterminate'), s('9', 'Rejected', 'done'), s('10', 'Approved', 'done')]
        }
      ]
    };
    expect(recommendPolicies([procurement], options)[0]?.title).toBe('In Review before Approved');
    const onlyRejected = {
      ...procurement,
      workTypes: [{ id: '1', name: 'Purchase', subtask: false, statuses: [s('8', 'In Review', 'indeterminate'), s('9', 'Rejected', 'done')] }]
    };
    expect(recommendPolicies([onlyRejected], options)).toEqual([]);
  });

  it('puts change approvals first and sorts by project key', () => {
    const second: SiteProject = { ...CHG, id: '10018', key: 'ENGS' };
    const kinds = recommendPolicies([DEV, second, CHG], options).map((r) => `${r.kind} ${r.projectKey}`);
    expect(kinds).toEqual(['CHANGE_APPROVAL CHG', 'CHANGE_APPROVAL ENGS', 'REVIEW_BEFORE_DONE DEV']);
  });

  it('skips projects with no change type, no gate or no approval status', () => {
    const noApproval: SiteProject = {
      ...CHG,
      workTypes: [{ id: '9', name: 'Change request', subtask: false, statuses: [s('1', 'Implementing', 'indeterminate')] }]
    };
    expect(recommendPolicies([noApproval], options)).toEqual([]);
    expect(recommendPolicies([{ ...CHG, workTypes: [] }], options)).toEqual([]);
  });

  it('every recommendation passes validation as it is', () => {
    for (const recommendation of recommendPolicies([CHG, DEV], options)) {
      expect(validateDraft(recommendation.draft)).toMatchObject({ ok: true, warnings: [] });
    }
  });

  it('builds a valid policy id from any project key', () => {
    expect(policyIdFor('change-approval', 'CHG')).toBe('change-approval-chg');
    expect(policyIdFor('review-before-done', 'A_B2')).toBe('review-before-done-a-b2');
    expect(policyIdFor('change-approval', 'VERYLONGPROJECTKEYTHATGOESON')).toMatch(/^[a-z][a-z0-9-]{2,40}$/);
  });
});
