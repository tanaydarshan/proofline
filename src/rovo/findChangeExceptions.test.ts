import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { exceptionsJql, findChangeExceptions, SEARCH_BUDGET_MS } from './findChangeExceptions';
import { fakeDeps, SITE, throwsAsUserUnavailable } from './testDeps';

let log: MockInstance;

beforeEach(() => {
  log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  log.mockRestore();
});

const AUDIT = `${SITE}/jira/apps/app-123/env-456/audit?project=CHG&days=7`;

describe('find-change-exceptions', () => {
  it('builds JQL only from validated values', () => {
    expect(exceptionsJql('CHG', 7)).toBe('project = "CHG" AND updated >= -7d ORDER BY updated DESC');
  });

  it('rejects a value that is not a project key, without searching', async () => {
    const countIssuesAsUser = vi.fn();
    const result = await findChangeExceptions(
      { projectKey: 'CHG" OR project = "HR' },
      {},
      fakeDeps({ countIssuesAsUser })
    );
    expect(result.status).toBe('INVALID_INPUT');
    expect(countIssuesAsUser).not.toHaveBeenCalled();
  });

  it('counts what the user can see and links to the audit screen', async () => {
    const countIssuesAsUser = vi.fn(async () => ({ status: 200, count: 23, complete: true }));
    const result = await findChangeExceptions({ projectKey: 'chg' }, {}, fakeDeps({ countIssuesAsUser }));
    expect(countIssuesAsUser).toHaveBeenCalledWith(exceptionsJql('CHG', 7), 1_000_000 + SEARCH_BUDGET_MS);
    expect(result).toMatchObject({
      status: 'COUNTED',
      projectKey: 'CHG',
      days: 7,
      visibleWorkItems: 23,
      countComplete: true,
      links: { audit: AUDIT }
    });
    expect(result.message).toBe(
      `You can see 23 work items in CHG updated in the last 7 days. To check them all and list the exceptions, open ProofLine's Audit screen: ${AUDIT}`
    );
  });

  it('says "at least" when the count stopped early', async () => {
    const result = await findChangeExceptions(
      { projectKey: 'CHG', days: 30 },
      {},
      fakeDeps({ countIssuesAsUser: async () => ({ status: 200, count: 1000, complete: false }) })
    );
    expect(result.message).toContain('at least 1000 work items in CHG updated in the last 30 days');
  });

  it.each([400, 403, 404])('treats Jira %d as a project the user cannot see', async (status) => {
    const result = await findChangeExceptions(
      { projectKey: 'SECRET' },
      {},
      fakeDeps({ countIssuesAsUser: async () => ({ status, count: 0, complete: false }) })
    );
    expect(result).toEqual({
      status: 'NOT_VISIBLE',
      message: "You can't view project SECRET in Jira, or it does not exist.",
      projectKey: 'SECRET'
    });
  });

  it('asks the user to grant access when Jira answers 401', async () => {
    const result = await findChangeExceptions(
      { projectKey: 'CHG' },
      {},
      fakeDeps({ countIssuesAsUser: async () => ({ status: 401, count: 0, complete: false }) })
    );
    expect(result.status).toBe('NEEDS_ACCESS');
  });

  it('falls back to the audit link when asUser() is not available', async () => {
    const result = await findChangeExceptions(
      { projectKey: 'CHG', days: '1' },
      {},
      fakeDeps({ countIssuesAsUser: async () => throwsAsUserUnavailable() })
    );
    expect(result.status).toBe('LINK_ONLY');
    expect(result.message).toContain('updated in the last day');
    expect(result.links?.audit).toBe(`${SITE}/jira/apps/app-123/env-456/audit?project=CHG&days=1`);
  });

  it('points to the Apps menu when no link can be built', async () => {
    const result = await findChangeExceptions(
      { projectKey: 'CHG' },
      {},
      fakeDeps({ countIssuesAsUser: async () => ({ status: 500, count: 0, complete: false }), appIds: () => null })
    );
    expect(result.status).toBe('JIRA_UNAVAILABLE');
    expect(result.links).toBeUndefined();
    expect(result.message).toContain('Apps menu');
  });
});

describe('find-change-exceptions with results (plan U6)', () => {
  const asking = { principal: { accountId: 'someone' } };
  const issue = (n: number, updatedMs: number | null = 100) => ({ id: `${n}`, key: `CHG-${n}`, updatedMs });
  const stored = (n: number, verdict: 'COMPLIANT' | 'NON_COMPLIANT' | 'INCONCLUSIVE', actor: 'PERSON' | 'APP' = 'PERSON') => ({
    issueId: `${n}`,
    issueKey: `CHG-${n}`,
    headline: verdict,
    checkedAtMs: 500,
    rows: [
      {
        key: `k${n}`,
        policyId: 'p',
        policyVersion: 1,
        policyName: 'Change approval',
        policyHash: 'h',
        ruleId: 'r',
        ruleDisplay: 'Approval before Implementing',
        gateEventId: `${n}:cl:1:0`,
        gateAtMs: 50,
        gateActorType: actor,
        verdict,
        reason: verdict === 'NON_COMPLIANT' ? ('GATE_BEFORE_APPROVAL' as const) : ('APPROVED_BEFORE_GATE' as const),
        final: verdict !== 'INCONCLUSIVE',
        retrievedAtMs: 500,
        engineVersion: '0.1.0'
      }
    ]
  });

  it('lists the exceptions from stored results, with reasons and who moved them', async () => {
    const results = new Map([
      ['1', stored(1, 'COMPLIANT')],
      ['2', stored(2, 'NON_COMPLIANT')],
      ['7', stored(7, 'NON_COMPLIANT', 'APP')]
    ]);
    const run = vi.fn();
    const result = await findChangeExceptions(
      { projectKey: 'CHG' },
      asking,
      fakeDeps({
        countIssuesAsUser: async () => ({ status: 200, count: 3, complete: true, issues: [issue(1), issue(2), issue(7)] }),
        readStoredResult: async (id) => results.get(id) ?? null,
        pipeline: { needsApprovals: async () => true, run }
      })
    );
    expect(run).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: 'EXCEPTIONS',
      checked: 3,
      counts: { nonCompliant: 2, compliant: 1, inconclusive: 0, notJudged: 0 },
      exceptions: [
        { issueKey: 'CHG-2', reason: 'Work started before the approval was complete.', movedByApp: false },
        { issueKey: 'CHG-7', reason: 'Work started before the approval was complete.', movedByApp: true }
      ]
    });
    expect(result.message).toContain('Not compliant: CHG-2: Work started before the approval was complete.');
    expect(result.message).toContain('(moved by an app, automation or agent)');
    expect(result.message).toContain(AUDIT);
  });

  it('checks at most 5 unchecked or changed work items live, after the probes, and says how many it checked', async () => {
    const issues = Array.from({ length: 8 }, (_, index) => issue(index + 1, 900));
    const issueStatus = vi.fn(async () => 200);
    const run = vi.fn(async () => null);
    const result = await findChangeExceptions(
      { projectKey: 'CHG' },
      asking,
      fakeDeps({
        countIssuesAsUser: async () => ({ status: 200, count: 8, complete: true, issues }),
        // Stored before the work item last changed, so it does not count.
        readStoredResult: async (id) => (id === '1' ? stored(1, 'COMPLIANT') : null),
        probes: { issueStatus, approvalsStatus: async () => 200 },
        pipeline: { needsApprovals: async () => true, run }
      })
    );
    expect(issueStatus).toHaveBeenCalledTimes(5);
    expect(run).toHaveBeenCalledTimes(5);
    expect(result.checked).toBe(0);
    expect(result.message).toContain('Checked 0 of 8. To check the rest');
  });

  it('never checks live without an asking user, and never reads evidence when the probes deny', async () => {
    const run = vi.fn();
    const deps = fakeDeps({
      countIssuesAsUser: async () => ({ status: 200, count: 1, complete: true, issues: [issue(1)] }),
      probes: { issueStatus: async () => 404, approvalsStatus: async () => 200 },
      pipeline: { needsApprovals: async () => true, run }
    });
    await findChangeExceptions({ projectKey: 'CHG' }, {}, deps);
    await findChangeExceptions({ projectKey: 'CHG' }, asking, deps);
    expect(run).not.toHaveBeenCalled();
  });

  it('says plainly when nothing went live before approval', async () => {
    const result = await findChangeExceptions(
      { projectKey: 'CHG' },
      asking,
      fakeDeps({
        countIssuesAsUser: async () => ({ status: 200, count: 1, complete: true, issues: [issue(1)] }),
        readStoredResult: async () => stored(1, 'COMPLIANT')
      })
    );
    expect(result.message).toContain('None of them went live before approval.');
  });
});
