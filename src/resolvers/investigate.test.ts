import { describe, expect, it } from 'vitest';
import type { InvestigationResult } from '@proofline/engine';
import type { ProbeCalls } from '../auth/authorize';
import { NOT_READY_MESSAGE, investigate, pendingPipeline, type InvestigatePipeline } from './investigate';

const LICENSED = { accountType: 'licensed' };

function probes(issue: number, approvals: number, seen: string[] = []): ProbeCalls {
  return {
    issueStatus: async () => {
      seen.push('issue');
      return issue;
    },
    approvalsStatus: async () => {
      seen.push('approvals');
      return approvals;
    }
  };
}

const RESULT = {
  mode: 'RECORD',
  issueId: '10050',
  issueKey: 'CHG-1',
  generatedAtMs: 1,
  headline: 'COMPLIANT',
  retrieval: {} as InvestigationResult['retrieval'],
  evaluations: [{ reason: 'APPROVED_BEFORE_GATE', verdict: 'COMPLIANT' }],
  notApplicable: [{ policyId: null, ruleId: null, gateEventId: null, gateAtMs: null, reason: 'NO_GATE_EVENT' }]
} as unknown as InvestigationResult;

function pipeline(result: InvestigationResult | null, seen: string[] = [], needsApprovals = true): InvestigatePipeline {
  return {
    needsApprovals: async () => needsApprovals,
    run: async () => {
      seen.push('evidence');
      return result;
    }
  };
}

describe('investigate resolver', () => {
  it('reads evidence only after both probes pass, and adds plain reason text', async () => {
    const seen: string[] = [];
    const answer = await investigate('chg-1', LICENSED, { probes: probes(200, 200, seen), pipeline: pipeline(RESULT, seen) });
    expect(seen).toEqual(['issue', 'approvals', 'evidence']);
    expect(answer.kind).toBe('RESULT');
    if (answer.kind !== 'RESULT') return;
    expect(answer.result.evaluations[0]?.reasonText).toBe('The approval was complete before the work started.');
    expect(answer.result.notApplicable[0]?.reasonText).toBe('The work item never entered a status that the policy guards.');
  });

  it('user B gets the message and no data, and no evidence is read', async () => {
    const seen: string[] = [];
    const answer = await investigate('CHG-2', LICENSED, { probes: probes(404, 200, seen), pipeline: pipeline(RESULT, seen) });
    expect(answer).toEqual({ kind: 'DENIED', message: "You can't view this request in Jira." });
    expect(seen).toEqual(['issue']);
  });

  it('refuses unlicensed users and bad keys before any Jira call', async () => {
    const seen: string[] = [];
    const deps = { probes: probes(200, 200, seen), pipeline: pipeline(RESULT, seen) };
    expect(await investigate('CHG-1', { accountType: 'customer' }, deps)).toMatchObject({ kind: 'DENIED' });
    expect(await investigate('not a key', LICENSED, deps)).toEqual({
      kind: 'DENIED',
      message: 'Enter a work item key such as CHG-123.'
    });
    expect(await investigate(undefined, LICENSED, deps)).toMatchObject({ kind: 'DENIED' });
    expect(seen).toEqual([]);
  });

  it('skips the approvals probe when no rule in scope needs approvals (U3)', async () => {
    const seen: string[] = [];
    await investigate('DEV-1', LICENSED, { probes: probes(200, 404, seen), pipeline: pipeline(RESULT, seen, false) });
    expect(seen).toEqual(['issue', 'evidence']);
  });

  it('says honestly when the pipeline is not connected yet', async () => {
    const answer = await investigate('CHG-1', LICENSED, { probes: probes(200, 200), pipeline: pendingPipeline });
    expect(answer).toEqual({ kind: 'NOT_READY', issueKey: 'CHG-1', message: NOT_READY_MESSAGE });
  });
});
