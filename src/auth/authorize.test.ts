import { describe, expect, it } from 'vitest';
import { DENY_MESSAGES, authorizeRovo, authorizeUi, hasAskingUser, probeVisibility, type ProbeCalls } from './authorize';

function calls(issue: number | Error, approvals: number | Error, seen: string[] = []): ProbeCalls {
  const answer = (name: string, value: number | Error) => async () => {
    seen.push(name);
    if (value instanceof Error) throw value;
    return value;
  };
  return { issueStatus: answer('issue', issue), approvalsStatus: answer('approvals', approvals) };
}

const LICENSED = { accountType: 'licensed', accountId: 'never-logged' };

describe('probeVisibility', () => {
  it('grants access only when both probes return 200', async () => {
    expect(await probeVisibility('CHG-1', calls(200, 200))).toEqual({ granted: true });
  });

  it('user B: the issue probe returns 404, so no data and the plain message', async () => {
    const seen: string[] = [];
    const access = await probeVisibility('CHG-2', calls(404, 200, seen));
    expect(access).toEqual({ granted: false, reason: 'ISSUE_HIDDEN', message: "You can't view this request in Jira." });
    expect(seen).toEqual(['issue']);
  });

  it.each([401, 403, 404])('treats %i on approvals as hidden approvals', async (status) => {
    expect(await probeVisibility('CHG-1', calls(200, status))).toMatchObject({ reason: 'APPROVALS_HIDDEN' });
  });

  it.each([429, 500, 503, 302])('fails closed on %i: "Couldn\'t verify access"', async (status) => {
    expect(await probeVisibility('CHG-1', calls(status, 200))).toMatchObject({ reason: 'UNVERIFIED' });
    expect(await probeVisibility('CHG-1', calls(200, status))).toMatchObject({ reason: 'UNVERIFIED' });
  });

  it('fails closed when a probe throws', async () => {
    expect(await probeVisibility('CHG-1', calls(new Error('network'), 200))).toMatchObject({ reason: 'UNVERIFIED' });
  });

  it('skips the approvals probe only when the caller says no rule needs approvals (U3)', async () => {
    const seen: string[] = [];
    expect(await probeVisibility('DEV-1', calls(200, 404, seen), { needsApprovals: false })).toEqual({ granted: true });
    expect(seen).toEqual(['issue']);
    expect(await probeVisibility('DEV-1', calls(200, 404))).toMatchObject({ reason: 'APPROVALS_HIDDEN' });
  });

  it('rejects malformed keys before calling Jira', async () => {
    const seen: string[] = [];
    for (const key of ['chg-1', 'CHG1', 'CHG-', '1CHG-2', 'CHG-1234567890', 'CHG-1 OR 1=1']) {
      expect(await probeVisibility(key, calls(200, 200, seen))).toMatchObject({ reason: 'BAD_KEY' });
    }
    expect(seen).toEqual([]);
  });
});

describe('authorizeUi', () => {
  it('requires a licensed account', async () => {
    for (const context of [{}, { accountType: 'customer' }, { accountType: 'unlicensed' }, null]) {
      expect(await authorizeUi(context, 'CHG-1', calls(200, 200))).toEqual({
        granted: false,
        reason: 'NOT_LICENSED',
        message: DENY_MESSAGES.NOT_LICENSED
      });
    }
  });

  it('normalises the key a person typed', async () => {
    expect(await authorizeUi(LICENSED, ' chg-1 ', calls(200, 200))).toEqual({ granted: true });
  });

  it('rejects a missing or non-text key', async () => {
    expect(await authorizeUi(LICENSED, undefined, calls(200, 200))).toMatchObject({ reason: 'BAD_KEY' });
    expect(await authorizeUi(LICENSED, 42, calls(200, 200))).toMatchObject({ reason: 'BAD_KEY' });
  });
});

describe('authorizeRovo', () => {
  const ASKING = { principal: { accountId: 'never-logged' } };

  it('fails closed without an asking user, and calls no probe', async () => {
    const seen: string[] = [];
    for (const context of [{}, null, { principal: {} }, { principal: { accountId: '' } }, { principal: 'x' }]) {
      expect(await authorizeRovo(context, 'CHG-1', calls(200, 200, seen))).toEqual({
        granted: false,
        reason: 'UNVERIFIED',
        message: DENY_MESSAGES.UNVERIFIED
      });
    }
    expect(seen).toEqual([]);
  });

  it('runs the same probes as the asking user', async () => {
    expect(await authorizeRovo(ASKING, 'CHG-1', calls(200, 200))).toEqual({ granted: true });
    expect(await authorizeRovo(ASKING, 'CHG-2', calls(404, 200))).toMatchObject({ reason: 'ISSUE_HIDDEN' });
    expect(await authorizeRovo(ASKING, 'CHG-1', calls(200, 403))).toMatchObject({ reason: 'APPROVALS_HIDDEN' });
    expect(await authorizeRovo(ASKING, 'DEV-1', calls(200, 404), { needsApprovals: false })).toEqual({ granted: true });
  });

  it('only says whether an asking user exists', () => {
    expect(hasAskingUser(ASKING)).toBe(true);
    expect(hasAskingUser({ principal: { accountId: 42 } })).toBe(false);
  });
});
