import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { checkChangeCompliance, NOT_VISIBLE_MESSAGE } from './checkChangeCompliance';
import { fakeDeps, SITE, throwsAsUserUnavailable } from './testDeps';

let log: MockInstance;

beforeEach(() => {
  log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  log.mockRestore();
});

function probeLine(): Record<string, unknown> {
  const line = String(log.mock.calls.at(-1)?.[0] ?? '');
  expect(line.startsWith('[proofline:probe] ')).toBe(true);
  return JSON.parse(line.slice('[proofline:probe] '.length));
}

describe('check-change-compliance', () => {
  it('rejects a value that is not a work item key, without calling Jira', async () => {
    const readIssueAsUser = vi.fn();
    const result = await checkChangeCompliance({ issueKey: 'CHG-1 OR 1=1' }, {}, fakeDeps({ readIssueAsUser }));
    expect(result.status).toBe('INVALID_INPUT');
    expect(readIssueAsUser).not.toHaveBeenCalled();
  });

  it('links to the work item and the ProofLine page when the user can see it', async () => {
    const result = await checkChangeCompliance({ issueKey: 'chg-2' }, {}, fakeDeps());
    expect(result).toMatchObject({
      status: 'LINK_ONLY',
      issueKey: 'CHG-2',
      currentStatus: 'Implementing',
      links: {
        issue: `${SITE}/browse/CHG-2`,
        proofline: `${SITE}/jira/apps/app-123/env-456/investigate/CHG-2`
      }
    });
    expect(result.message).toContain(`${SITE}/browse/CHG-2`);
  });

  it.each([403, 404])('says only the fail-closed message when Jira answers %d', async (status) => {
    const result = await checkChangeCompliance(
      { issueKey: 'CHG-9' },
      {},
      fakeDeps({ readIssueAsUser: async () => ({ status }) })
    );
    expect(result).toEqual({ status: 'NOT_VISIBLE', message: NOT_VISIBLE_MESSAGE, issueKey: 'CHG-9' });
  });

  it('asks the user to grant access when Jira answers 401', async () => {
    const result = await checkChangeCompliance(
      { issueKey: 'CHG-2' },
      {},
      fakeDeps({ readIssueAsUser: async () => ({ status: 401 }) })
    );
    expect(result.status).toBe('NEEDS_ACCESS');
    expect(result.links).toEqual({ proofline: `${SITE}/jira/apps/app-123/env-456/investigate/CHG-2` });
  });

  it('falls back to links when asUser() is not available, and records that in the probe', async () => {
    const result = await checkChangeCompliance(
      { issueKey: 'CHG-2' },
      {},
      fakeDeps({ readIssueAsUser: async () => throwsAsUserUnavailable() })
    );
    expect(result.status).toBe('LINK_ONLY');
    expect(result.currentStatus).toBeUndefined();
    expect(probeLine().asUserError).toContain('asUser is not available');
  });

  it('reports a Jira error without guessing', async () => {
    const result = await checkChangeCompliance(
      { issueKey: 'CHG-2' },
      {},
      fakeDeps({ readIssueAsUser: async () => ({ status: 503 }) })
    );
    expect(result.status).toBe('JIRA_UNAVAILABLE');
  });

  it('still answers, without links, when no site URL can be found', async () => {
    const result = await checkChangeCompliance(
      { issueKey: 'CHG-2' },
      {},
      fakeDeps({ fetchServerInfoBaseUrl: async () => null })
    );
    expect(result.status).toBe('LINK_ONLY');
    expect(result.links).toBeUndefined();
    expect(result.message).toContain('expand the ProofLine panel.');
  });

  it('logs where the principal is, never the account id itself', async () => {
    const accountId = '557058:secret-account-id';
    await checkChangeCompliance(
      { issueKey: 'CHG-2', context: { cloudId: 'c', principal: { accountId } } },
      { principal: { accountId } },
      fakeDeps()
    );
    const raw = String(log.mock.calls.at(-1)?.[0]);
    expect(raw).not.toContain(accountId);
    expect(probeLine()).toMatchObject({
      action: 'check-change-compliance',
      hasPrincipal: true,
      principalAt: ['context.principal', 'payload.context.principal'],
      asUserStatus: 200,
      siteUrlSource: 'server-info'
    });
  });
});
