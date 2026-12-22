import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { checkChangeCompliance, NOT_VISIBLE_MESSAGE } from './checkChangeCompliance';
import { evaluateIssue, type InvestigationResult } from '@proofline/engine';
import { SAMPLE_REQUESTS } from '../sample/demoRequests';
import { SAMPLE_NOW_MS, sampleInput } from '../sample/investigateSample';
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

// Real engine results for real demo requests (src/sample), so the summary tier is tested on what the engine says.
function engineResult(issueKey: string): InvestigationResult {
  const request = SAMPLE_REQUESTS.find((sample) => sample.issueKey === issueKey);
  if (!request) throw new Error(`no sample ${issueKey}`);
  return evaluateIssue(sampleInput(request), SAMPLE_NOW_MS);
}

const ASKING = { principal: { accountId: 'never-logged' } };
const PROOFLINE_CHG2 = `${SITE}/jira/apps/app-123/env-456/investigate/CHG-2`;

function recordingDeps(seen: string[], result: InvestigationResult | null, approvals = 200) {
  return fakeDeps({
    probes: {
      issueStatus: async () => {
        seen.push('issue');
        return 200;
      },
      approvalsStatus: async () => {
        seen.push('approvals');
        return approvals;
      }
    },
    pipeline: {
      needsApprovals: async () => true,
      run: async () => {
        seen.push('run');
        return result;
      }
    }
  });
}

describe('check-change-compliance, summary tier', () => {
  it('answers with the verdict and one plain reason, only after the probes pass as the asking user', async () => {
    const seen: string[] = [];
    const result = await checkChangeCompliance({ issueKey: 'CHG-2' }, ASKING, recordingDeps(seen, engineResult('CHG-2')));
    expect(result).toMatchObject({
      status: 'VERDICT',
      headline: 'Not compliant',
      verdict: 'NON_COMPLIANT',
      reason: 'GATE_BEFORE_APPROVAL',
      why: 'Work started before the approval was complete.'
    });
    expect(result.message).toBe(
      `CHG-2: Not compliant. Work started before the approval was complete. Policy: Change approval (CHG) v1. See the evidence in ProofLine: ${PROOFLINE_CHG2}`
    );
    expect(seen).toEqual(['issue', 'approvals', 'run']);
    expect(probeLine()).toMatchObject({ access: 'GRANTED', tier: 'VERDICT' });
    expect(JSON.stringify(result)).not.toContain('never-logged');
  });

  it('says compliant in the same plain way', async () => {
    const result = await checkChangeCompliance({ issueKey: 'CHG-1' }, ASKING, recordingDeps([], engineResult('CHG-1')));
    expect(result).toMatchObject({ status: 'VERDICT', headline: 'Compliant', verdict: 'COMPLIANT', reason: 'APPROVED_BEFORE_GATE' });
  });

  it('pre-flight says only "Ready to start" or "Not ready yet", never a verdict', async () => {
    const ready = await checkChangeCompliance(
      { issueKey: 'CHG-1' },
      ASKING,
      recordingDeps([], { ...engineResult('CHG-1'), mode: 'PREFLIGHT' })
    );
    expect(ready).toMatchObject({ status: 'PREFLIGHT', headline: 'Ready to start' });
    expect(ready.verdict).toBeUndefined();

    const notReady = await checkChangeCompliance(
      { issueKey: 'CHG-2' },
      ASKING,
      recordingDeps([], { ...engineResult('CHG-2'), mode: 'PREFLIGHT' })
    );
    expect(notReady).toMatchObject({ status: 'PREFLIGHT', headline: 'Not ready yet' });
    expect(notReady.verdict).toBeUndefined();
    expect(notReady.message).not.toContain('Not compliant');
    expect(JSON.stringify(notReady)).not.toContain('NON_COMPLIANT');
  });

  it('stays link-only, and never asks the pipeline, when approvals are hidden from this user', async () => {
    const seen: string[] = [];
    const result = await checkChangeCompliance({ issueKey: 'CHG-2' }, ASKING, recordingDeps(seen, engineResult('CHG-2'), 403));
    expect(result.status).toBe('LINK_ONLY');
    expect(result.verdict).toBeUndefined();
    expect(seen).toEqual(['issue', 'approvals']);
    expect(probeLine()).toMatchObject({ access: 'APPROVALS_HIDDEN', tier: 'LINK_ONLY' });
  });

  it('stays link-only, and calls no probe, when the invocation names no asking user', async () => {
    const seen: string[] = [];
    const result = await checkChangeCompliance({ issueKey: 'CHG-2' }, {}, recordingDeps(seen, engineResult('CHG-2')));
    expect(result.status).toBe('LINK_ONLY');
    expect(seen).toEqual([]);
    expect(probeLine()).toMatchObject({ access: 'UNVERIFIED', tier: 'LINK_ONLY' });
  });

  it('says only the fail-closed message if the issue probe now says hidden', async () => {
    const deps = fakeDeps({ probes: { issueStatus: async () => 404, approvalsStatus: async () => 200 } });
    expect(await checkChangeCompliance({ issueKey: 'CHG-2' }, ASKING, deps)).toEqual({
      status: 'NOT_VISIBLE',
      message: NOT_VISIBLE_MESSAGE,
      issueKey: 'CHG-2'
    });
  });

  it('stays link-only while the pipeline cannot judge yet', async () => {
    const result = await checkChangeCompliance({ issueKey: 'CHG-2' }, ASKING, recordingDeps([], null));
    expect(result.status).toBe('LINK_ONLY');
    expect(result.links?.proofline).toBe(PROOFLINE_CHG2);
  });

  it('falls back to the link, and says why in the log, if the pipeline fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const deps = fakeDeps({
      pipeline: {
        needsApprovals: async () => true,
        run: async () => {
          throw new TypeError('boom');
        }
      }
    });
    const result = await checkChangeCompliance({ issueKey: 'CHG-2' }, ASKING, deps);
    expect(result.status).toBe('LINK_ONLY');
    expect(String(warn.mock.calls.at(-1)?.[0])).toContain('TypeError');
    warn.mockRestore();
  });

  it('never asks the pipeline when asUser() is not available', async () => {
    const seen: string[] = [];
    const deps = { ...recordingDeps(seen, engineResult('CHG-2')), readIssueAsUser: async () => throwsAsUserUnavailable() };
    const result = await checkChangeCompliance({ issueKey: 'CHG-2' }, ASKING, deps);
    expect(result.status).toBe('LINK_ONLY');
    expect(seen).toEqual([]);
  });
});
