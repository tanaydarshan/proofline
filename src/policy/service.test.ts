import { describe, expect, it } from 'vitest';
import { makePolicyService, NOT_ADMIN_MESSAGE, type PolicyServiceDeps } from './service';
import type { SiteReads } from './siteMetadata';
import { DEC_22_2026, MemoryPolicyStore, approvalDraft } from './testStore';

const siteReads: SiteReads = {
  searchProjects: async () => ({
    status: 200,
    body: { isLast: true, values: [{ id: '10201', key: 'CHG', name: 'Change Management', projectTypeKey: 'service_desk' }] }
  }),
  projectStatuses: async () => ({
    status: 200,
    body: [
      {
        id: '10009',
        name: '[System] Change',
        subtask: false,
        statuses: [
          { id: '10013', name: 'Authorize', statusCategory: { key: 'indeterminate' } },
          { id: '10011', name: 'Implementing', statusCategory: { key: 'indeterminate' } }
        ]
      }
    ]
  }),
  now: () => 0
};

function service(overrides: Partial<PolicyServiceDeps> = {}) {
  const store = new MemoryPolicyStore();
  const deps: PolicyServiceDeps = {
    store,
    siteReads,
    userIsJiraAdmin: async () => true,
    observedSkewMs: async () => 2000,
    now: () => DEC_22_2026,
    ...overrides
  };
  return { store, api: makePolicyService(deps) };
}

describe('policy service', () => {
  it('publishes as a Jira administrator and lists the result', async () => {
    const { api } = service();
    const published = await api.publishPolicy(approvalDraft());
    expect(published.kind).toBe('PUBLISHED');
    const { policies } = await api.listPolicies();
    expect(policies).toHaveLength(1);
    expect(policies[0]).toMatchObject({
      policyId: 'standard-change',
      latest: { version: 1, intact: true },
      rules: [{ requirement: 'JSM approval "Authorize", before the gate' }]
    });
  });

  it('refuses to publish for anyone who is not a Jira administrator, and writes nothing', async () => {
    const { api, store } = service({ userIsJiraAdmin: async () => false });
    expect(await api.publishPolicy(approvalDraft())).toEqual({ kind: 'FORBIDDEN', message: NOT_ADMIN_MESSAGE });
    expect(store.rows.size).toBe(0);
  });

  it('recommends the change policy and marks it once published', async () => {
    const { api } = service();
    const before = await api.recommendPolicies();
    expect(before.complete).toBe(true);
    expect(before.recommendations.map((r) => [r.draft.policyId, r.alreadyPublished])).toEqual([['change-approval-chg', false]]);

    const first = before.recommendations[0];
    if (!first) throw new Error('expected a recommendation');
    expect((await api.publishPolicy(first.draft)).kind).toBe('PUBLISHED');
    const after = await api.recommendPolicies();
    expect(after.recommendations[0]?.alreadyPublished).toBe(true);
  });

  it('reads one project for the pickers and refuses a malformed id', async () => {
    const { api } = service();
    expect(await api.projectWorkTypes('10201')).toMatchObject({ workTypes: [{ id: '10009' }] });
    expect(await api.projectWorkTypes('CHG')).toEqual({ error: 'Choose a project first.' });
  });

  it('says plainly when the user cannot see a project', async () => {
    const { api } = service({ siteReads: { ...siteReads, projectStatuses: async () => ({ status: 404, body: null }) } });
    expect(await api.projectWorkTypes('10201')).toEqual({ error: "You can't view this project's statuses in Jira." });
  });
});
