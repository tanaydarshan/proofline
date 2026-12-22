// Types of the investigate answer and the plain-language helpers the screen and the panel share.
// Type-only imports from the engine: they disappear at build, so no engine code reaches the browser.

import type { ActorType, Completeness, Evaluation, EvidenceRef, InvestigationResult, NotApplicableRecord, Verdict } from '@proofline/engine';

export type EvaluationView = Evaluation & { reasonText: string };
export type NotApplicableView = NotApplicableRecord & { reasonText: string };
export type InvestigationView = Omit<InvestigationResult, 'evaluations' | 'notApplicable'> & {
  evaluations: EvaluationView[];
  notApplicable: NotApplicableView[];
};

export type InvestigateAnswer =
  | { kind: 'DENIED'; message: string }
  | { kind: 'NOT_READY'; issueKey: string; message: string }
  | { kind: 'RESULT'; result: InvestigationView };

/** One bundled demo request that "Try with sample data" can judge (listSamples resolver). */
export interface SampleSummary {
  issueKey: string;
  label: string;
}

export const VERDICT_LABELS: Record<Verdict, string> = {
  COMPLIANT: 'Compliant',
  NON_COMPLIANT: 'Not compliant',
  INCONCLUSIVE: 'Inconclusive',
  NOT_APPLICABLE: 'Not applicable'
};

/** Pre-flight never says NON_COMPLIANT (rule 5): nothing has happened yet. */
export function headlineText(result: Pick<InvestigationView, 'mode' | 'headline'>): string {
  if (result.mode === 'PREFLIGHT') return result.headline === 'COMPLIANT' ? 'Ready to start' : 'Not ready yet';
  return VERDICT_LABELS[result.headline];
}

export function actorText(actor: ActorType): string {
  if (actor === 'PERSON') return 'Moved by a person';
  if (actor === 'APP') return 'Moved by an app, automation or agent';
  return 'Who moved it is not recorded';
}

/** In the viewer's own time zone, with seconds, because the order of seconds can decide a verdict. */
export function formatTime(ms: number | null): string {
  if (ms === null) return 'time unknown';
  return new Date(ms).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'short'
  });
}

const SOURCE_NAMES: Record<string, string> = { issue: 'the request', approvals: 'its approvals', changelog: 'its history' };

export function completenessText(retrieval: { stable: boolean; issue: Completeness; approvals: Completeness; changelog: Completeness }): string {
  const sources = ['issue', 'approvals', 'changelog'] as const;
  const gaps = sources.filter((source) => retrieval[source] !== 'COMPLETE');
  const read =
    gaps.length === 0
      ? 'Read the request, its approvals and its full history.'
      : `Could not read all of ${gaps.map((source) => SOURCE_NAMES[source]).join(' and ')}.`;
  return retrieval.stable ? read : `${read} The request changed while it was being read.`;
}

/** Where a piece of evidence can be checked in Jira. Relative, so router.open keeps it on this site. */
export function evidencePath(issueKey: string, evidence: EvidenceRef): string | null {
  const key = encodeURIComponent(issueKey);
  if (evidence.kind === 'CHANGELOG') {
    return `/browse/${key}?page=com.atlassian.jira.plugin.system.issuetabpanels%3Achangehistory-tabpanel`;
  }
  if (evidence.kind === 'APPROVAL' || evidence.kind === 'ISSUE_FIELD') return `/browse/${key}`;
  return null;
}

export function policyLine(evaluation: Pick<EvaluationView, 'policy' | 'policyVersion'>): string {
  if (!evaluation.policy) return 'No policy version could be chosen for this time.';
  const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const version = evaluation.policyVersion === null ? '' : ` v${evaluation.policyVersion}`;
  return `${evaluation.policy.name}${version}, applies from ${day(evaluation.policy.effectiveFromMs)}, published ${day(evaluation.policy.publishedAtMs)}`;
}
