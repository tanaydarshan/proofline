// The summary tier of check-change-compliance (plan U6): one investigation result in a few plain words.
// Built only from the engine's own result: never names approvers, never guesses, and pre-flight never says
// "not compliant" (rule 5), because nothing has happened yet.

import { reasonText, type InvestigationResult, type ReasonCode, type Verdict } from '@proofline/engine';

const LABELS: Record<Verdict, string> = {
  COMPLIANT: 'Compliant',
  NON_COMPLIANT: 'Not compliant',
  INCONCLUSIVE: 'Inconclusive',
  NOT_APPLICABLE: 'Not applicable'
};

export interface Summary {
  status: 'VERDICT' | 'PREFLIGHT';
  /** "Not compliant", or for pre-flight "Ready to start" / "Not ready yet". */
  headline: string;
  /** The recorded verdict. Never set for pre-flight. */
  verdict?: Verdict;
  reason: ReasonCode | null;
  /** One plain sentence: why. */
  why: string;
  /** "Change approval (CHG) v1", when a policy version decided it. */
  policy: string | null;
}

export const NO_POLICY_WHY = 'No policy guards any status this request entered.';

export function summarise(result: InvestigationResult): Summary {
  const deciding = result.evaluations.find((evaluation) => evaluation.verdict === result.headline) ?? result.evaluations[0];
  const reason = deciding?.reason ?? result.notApplicable[0]?.reason ?? null;
  const why = reason ? reasonText(reason) : NO_POLICY_WHY;
  const policy = deciding?.policy
    ? `${deciding.policy.name}${deciding.policyVersion === null ? '' : ` v${deciding.policyVersion}`}`
    : null;

  if (result.mode === 'PREFLIGHT') {
    return { status: 'PREFLIGHT', headline: result.headline === 'COMPLIANT' ? 'Ready to start' : 'Not ready yet', reason, why, policy };
  }
  return { status: 'VERDICT', headline: LABELS[result.headline], verdict: result.headline, reason, why, policy };
}

/** The sentence Rovo shows. The link, when there is one, goes to the evidence in ProofLine. */
export function summaryMessage(issueKey: string, summary: Summary, prooflineLink: string | undefined): string {
  const policy = summary.policy ? ` Policy: ${summary.policy}.` : '';
  const link = prooflineLink ? ` See the evidence in ProofLine: ${prooflineLink}` : '';
  return `${issueKey}: ${summary.headline}. ${summary.why}${policy}${link}`;
}
