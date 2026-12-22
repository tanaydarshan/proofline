import { describe, expect, it } from 'vitest';
import { hashMatches } from '../policy/publish';
import { SAMPLE_REQUESTS } from './demoRequests';
import { SAMPLE_POLICY, UNKNOWN_SAMPLE_MESSAGE, investigateSample, listSamples } from './investigateSample';

function resultOf(issueKey: string) {
  const answer = investigateSample(issueKey);
  if (answer.kind !== 'RESULT') throw new Error(`expected a result for ${issueKey}, got ${answer.kind}`);
  return answer.result;
}

function firstEvaluation(issueKey: string) {
  const first = resultOf(issueKey).evaluations[0];
  if (!first) throw new Error(`expected an evaluation for ${issueKey}`);
  return first;
}

describe('investigateSample', () => {
  it('gives each sample the verdict the engine gave the live demo request', () => {
    expect(resultOf('CHG-1').headline).toBe('COMPLIANT');
    expect(resultOf('CHG-2').headline).toBe('NON_COMPLIANT');
    expect(resultOf('CHG-3').headline).toBe('INCONCLUSIVE');
    expect(resultOf('CHG-7').headline).toBe('NON_COMPLIANT');
    expect(resultOf('CHG-11').headline).toBe('NON_COMPLIANT');
  });

  it('explains each gate in plain words, and says who moved it', () => {
    const chg2 = resultOf('CHG-2');
    expect(chg2.evaluations.map((evaluation) => evaluation.reason)).toEqual(['GATE_BEFORE_APPROVAL', 'APPROVED_BEFORE_GATE']);
    expect(firstEvaluation('CHG-2').reasonText).not.toBe('');
    expect(firstEvaluation('CHG-2').gateActorType).toBe('PERSON');

    expect(firstEvaluation('CHG-7').reason).toBe('GATE_BEFORE_APPROVAL');
    expect(firstEvaluation('CHG-7').gateActorType).toBe('APP');

    expect(firstEvaluation('CHG-3').reason).toBe('APPROVAL_ABSENT_UNPROVEN');
  });

  it('judges with the published demo policy, read completely', () => {
    const chg1 = firstEvaluation('CHG-1');
    expect(chg1.policy?.name).toBe('Change approval (CHG)');
    expect(chg1.policyVersion).toBe(1);
    expect(resultOf('CHG-1').retrieval.changelog.completeness).toBe('COMPLETE');
    expect(hashMatches(SAMPLE_POLICY)).toBe(true);
  });

  it('gives the same answer every time', () => {
    expect(investigateSample('CHG-2')).toEqual(investigateSample('CHG-2'));
  });

  it('refuses a key that is not a sample, without judging anything', () => {
    expect(investigateSample('CHG-99')).toEqual({ kind: 'DENIED', message: UNKNOWN_SAMPLE_MESSAGE });
    expect(investigateSample(undefined)).toEqual({ kind: 'DENIED', message: UNKNOWN_SAMPLE_MESSAGE });
  });

  it('lists the five samples with a one-line label each', () => {
    const samples = listSamples();
    expect(samples.map((sample) => sample.issueKey)).toEqual(['CHG-1', 'CHG-2', 'CHG-3', 'CHG-7', 'CHG-11']);
    for (const sample of samples) expect(sample.label.length).toBeGreaterThan(0);
  });

  it('bundles no names, emails or account ids', () => {
    expect(JSON.stringify(SAMPLE_REQUESTS)).not.toContain('@');
    const authorTypes = new Set(SAMPLE_REQUESTS.flatMap((request) => request.log.map((item) => item[4])));
    expect([...authorTypes].sort()).toEqual(['app', 'atlassian']);
    for (const evidence of firstEvaluation('CHG-1').evidence) expect(JSON.stringify(evidence)).not.toMatch(/accountId":"/);
  });
});
