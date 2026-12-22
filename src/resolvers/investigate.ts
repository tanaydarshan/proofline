// The investigate resolver (blueprint 9.1 sequence). Owner: Laiba, with Hari's pipeline behind it.
// Order never changes: authorize as the signed-in user first, and read evidence only after both probes pass.

import { reasonText, type InvestigationResult, type ReasonCode } from '@proofline/engine';
import { DENY_MESSAGES, ISSUE_KEY, accountTypeOf, probeVisibility, type ProbeCalls } from '../auth/authorize';

/** Hari's investigateOnDemand, once it lands. Runs only after access is granted. */
export interface InvestigatePipeline {
  /** True if any policy rule in scope for this request needs JSM approvals (plan U3). */
  needsApprovals(issueKey: string): Promise<boolean>;
  run(issueKey: string): Promise<InvestigationResult | null>;
}

export interface InvestigateDeps {
  probes: ProbeCalls;
  pipeline: InvestigatePipeline;
}

/** What the screen shows next to each code. Built here so the UI never needs the engine. */
export type EvaluationView = InvestigationResult['evaluations'][number] & { reasonText: string };
export type NotApplicableView = InvestigationResult['notApplicable'][number] & { reasonText: string };
export type InvestigationView = Omit<InvestigationResult, 'evaluations' | 'notApplicable'> & {
  evaluations: EvaluationView[];
  notApplicable: NotApplicableView[];
};

export type InvestigateAnswer =
  | { kind: 'DENIED'; message: string }
  | { kind: 'NOT_READY'; issueKey: string; message: string }
  | { kind: 'RESULT'; result: InvestigationView };

export const NOT_READY_MESSAGE =
  'You can see this request, but ProofLine cannot judge it yet: the investigation pipeline is not connected in this build.';

function withText<T extends { reason: ReasonCode }>(item: T): T & { reasonText: string } {
  return { ...item, reasonText: reasonText(item.reason) };
}

export function toView(result: InvestigationResult): InvestigationView {
  return { ...result, evaluations: result.evaluations.map(withText), notApplicable: result.notApplicable.map(withText) };
}

export async function investigate(issueKey: unknown, context: unknown, deps: InvestigateDeps): Promise<InvestigateAnswer> {
  if (accountTypeOf(context) !== 'licensed') return { kind: 'DENIED', message: DENY_MESSAGES.NOT_LICENSED };
  const key = typeof issueKey === 'string' ? issueKey.trim().toUpperCase() : '';
  if (!ISSUE_KEY.test(key)) return { kind: 'DENIED', message: DENY_MESSAGES.BAD_KEY };

  // Reads only ProofLine's own policies, never Jira evidence, so it may run before the probes.
  const needsApprovals = await deps.pipeline.needsApprovals(key);
  const access = await probeVisibility(key, deps.probes, { needsApprovals });
  if (!access.granted) return { kind: 'DENIED', message: access.message };

  const result = await deps.pipeline.run(key);
  if (!result) return { kind: 'NOT_READY', issueKey: key, message: NOT_READY_MESSAGE };
  return { kind: 'RESULT', result: toView(result) };
}

/** Until Hari's pipeline lands: every request needs approvals (fail closed) and nothing is judged. */
export const pendingPipeline: InvestigatePipeline = {
  needsApprovals: async () => true,
  run: async () => null
};
