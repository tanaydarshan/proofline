import { describe, expect, it } from 'vitest';
import { evaluateIssue } from '@proofline/engine';
import { SAMPLE_REQUESTS } from '../sample/demoRequests';
import { SAMPLE_NOW_MS, sampleInput } from '../sample/investigateSample';
import { NO_POLICY_WHY, summarise, summaryMessage } from './summary';

const first = SAMPLE_REQUESTS[0];
if (!first) throw new Error('no sample requests');
const CHG1 = evaluateIssue(sampleInput(first), SAMPLE_NOW_MS);

describe('summarise', () => {
  it('names the policy version that decided it', () => {
    expect(summarise(CHG1)).toMatchObject({ status: 'VERDICT', headline: 'Compliant', policy: 'Change approval (CHG) v1' });
  });

  it('says plainly when no policy guards anything the request entered', () => {
    const summary = summarise({ ...CHG1, evaluations: [], notApplicable: [], headline: 'NOT_APPLICABLE' });
    expect(summary).toEqual({
      status: 'VERDICT',
      headline: 'Not applicable',
      verdict: 'NOT_APPLICABLE',
      reason: null,
      why: NO_POLICY_WHY,
      policy: null
    });
  });

  it('leaves the link out of the sentence when there is none', () => {
    expect(summaryMessage('CHG-1', summarise(CHG1), undefined)).toBe(
      'CHG-1: Compliant. The approval was complete before the work started. Policy: Change approval (CHG) v1.'
    );
  });
});
