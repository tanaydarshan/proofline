import { describe, expect, it } from 'vitest';
import { SAMPLE_REQUESTS } from '../sample/demoRequests';
import { FakeJira, fakeFromSample, type FakeIssue, type FakeOptions } from './fakeJira';
import { parseApprovalsPage, readEvidence, type ReadOptions } from './read';

const chg2 = fakeFromSample(SAMPLE_REQUESTS.find((sample) => sample.issueKey === 'CHG-2') ?? SAMPLE_REQUESTS[0]!);

function options(fields: Partial<ReadOptions> = {}): ReadOptions {
  let clock = 1_000;
  return { now: () => (clock += 10), deadlineMs: 1_000_000, needApprovals: () => true, ...fields };
}

async function read(issue: FakeIssue = chg2, fake: FakeOptions = {}, given: Partial<ReadOptions> = {}) {
  const jira = new FakeJira(issue, fake);
  const evidence = await readEvidence(issue.key, jira, options(given));
  return { jira, evidence };
}

describe('readEvidence', () => {
  it('reads the request, every history page and every approval, as the app', async () => {
    const { evidence, jira } = await read(chg2, { changelogPageSize: 2, approvalsPageSize: 1 });
    expect(evidence?.report.identity).toBe('APP');
    expect(evidence?.report.changelog).toMatchObject({ completeness: 'COMPLETE', items: chg2.histories.length });
    expect(evidence?.report.changelog.pagesRead).toBe(Math.ceil(chg2.histories.length / 2));
    expect(evidence?.report.approvals).toMatchObject({ completeness: 'COMPLETE', items: chg2.approvals.length });
    expect(evidence?.report.stable).toBe(true);
    expect(evidence?.issue).toMatchObject({ issueKey: 'CHG-2', statusId: chg2.statusId, projectId: '10201' });
    expect(jira.calls.every((call) => !call.includes('USER'))).toBe(true);
  });

  it('keeps who moved each item only as an account type, and uses field ids', async () => {
    const { evidence } = await read();
    expect(evidence?.changelog[0]).toMatchObject({ field: 'status', authorAccountType: 'atlassian', itemIndex: 0 });
  });

  it('repeats a read as the user only when the app is blocked, and says so', async () => {
    const { evidence, jira } = await read(chg2, { appStatus: { approvals: 404 } });
    expect(evidence?.report.identity).toBe('USER');
    expect(evidence?.report.approvals.completeness).toBe('COMPLETE');
    expect(evidence?.report.approvals.failures).toEqual([{ source: 'APPROVALS', page: 0, status: 404, kind: 'APP_ACCESS_BLOCKED' }]);
    expect(jira.calls).toContain('changelog:APP:0');
    expect(jira.calls).toContain('approvals:USER:0');
  });

  it('reports a failed later page as PARTIAL, and a failed first page as FAILED', async () => {
    const partial = await read(chg2, { changelogPageSize: 1, failChangelogPage: { page: 1, status: 500 } });
    expect(partial.evidence?.report.changelog.completeness).toBe('PARTIAL');
    const failed = await read(chg2, { appStatus: { approvals: 500 } });
    expect(failed.evidence?.report.approvals.completeness).toBe('FAILED');
  });

  it('stops at the deadline and reports BUDGET instead of guessing', async () => {
    const { evidence } = await read(chg2, { changelogPageSize: 1 }, { deadlineMs: 1_045 });
    expect(evidence?.report.changelog.completeness).toBe('PARTIAL');
    expect(evidence?.report.changelog.failures.some((failure) => failure.kind === 'BUDGET')).toBe(true);
  });

  it('marks the read unstable when "updated" changed meanwhile', async () => {
    const { evidence } = await read(chg2, { updatedAfter: '2026-12-22T10:00:00.000-0500' });
    expect(evidence?.report.stable).toBe(false);
  });

  it('does not read approvals when no approval rule could apply', async () => {
    const { evidence, jira } = await read(chg2, {}, { needApprovals: () => false });
    expect(jira.calls.some((call) => call.startsWith('approvals'))).toBe(false);
    expect(evidence?.report.approvals).toMatchObject({ completeness: 'COMPLETE', pagesRead: 0 });
  });

  it('returns null when the request itself cannot be read', async () => {
    const { evidence } = await read(chg2, { appStatus: { issue: 404 }, userStatus: { issue: 404 } });
    expect(evidence).toBeNull();
  });
});

describe('parseApprovalsPage', () => {
  it('keeps decisions and times, never who approved', () => {
    const page = parseApprovalsPage({
      isLastPage: true,
      values: [
        {
          id: 5,
          name: 'Authorize',
          finalDecision: 'odd',
          approvers: [{ approver: { accountId: 'person-1' }, approverDecision: 'approved' }],
          createdDate: { epochMillis: 1 }
        }
      ]
    });
    expect(page?.cycles[0]).toEqual({
      approvalId: '5',
      name: 'Authorize',
      decision: 'UNKNOWN',
      createdMs: 1,
      completedMs: null,
      approvers: [{ accountId: null, decision: 'APPROVED' }],
      evidenceId: 'approval:5'
    });
    expect(JSON.stringify(page)).not.toContain('person-1');
  });

  it('rejects a shape Jira does not document', () => {
    expect(parseApprovalsPage({ values: [{ name: 'x' }] })).toBeNull();
    expect(parseApprovalsPage({})).toBeNull();
  });
});
