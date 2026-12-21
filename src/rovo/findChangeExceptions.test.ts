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
