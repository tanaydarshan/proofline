// The audit's numbers, table and audit pack (plan U4), as plain functions so they are tested without a browser.
// Built by Tanay on 22 Dec for Hari's Audit screen.

import type { Verdict } from '@proofline/engine';
import { actorText, evidencePath, headlineText, type EvaluationView, type InvestigateAnswer } from '../investigate/view';

export type AuditAnswer = InvestigateAnswer | { kind: 'ERROR'; message: string };

export interface AuditItem {
  issueKey: string;
  answer: AuditAnswer;
}

export interface AuditRow {
  issueKey: string;
  /** null when the request could not be checked. */
  verdict: Verdict | null;
  /** "Not compliant", "Ready to start", or why it was not checked. */
  label: string;
  /** True for a pre-flight answer: the work has not started. */
  notStarted: boolean;
  reason: string;
  gateAtMs: number | null;
  movedBy: string;
  movedByApp: boolean;
  policy: string;
  evidence: { note: string; atMs: number | null; path: string | null }[];
}

export interface AuditSummary {
  checked: number;
  compliant: number;
  nonCompliant: number;
  inconclusive: number;
  notApplicable: number;
  notStarted: number;
  notChecked: number;
  /** Compliant share of the requests with a recorded verdict (compliant, not compliant or inconclusive). */
  compliantPercent: number | null;
  exceptionsMovedByApp: number;
  inconclusiveByReason: { reason: string; count: number }[];
}

/** The evaluation that decides the headline: the first one with the same verdict. */
function deciding(evaluations: EvaluationView[], headline: Verdict): EvaluationView | undefined {
  return evaluations.find((evaluation) => evaluation.verdict === headline) ?? evaluations[0];
}

export function toRow(item: AuditItem): AuditRow {
  const { issueKey, answer } = item;
  const blank = { gateAtMs: null, movedBy: '', movedByApp: false, policy: '', evidence: [] };
  if (answer.kind !== 'RESULT') {
    return { issueKey, verdict: null, label: 'Not checked', notStarted: false, reason: answer.message, ...blank };
  }
  const { result } = answer;
  const preflight = result.mode === 'PREFLIGHT';
  const evaluation = deciding(result.evaluations, result.headline);
  if (!evaluation) {
    const reason = result.notApplicable[0]?.reasonText ?? 'No policy guards any status this request entered.';
    return { issueKey, verdict: result.headline, label: headlineText(result), notStarted: preflight, reason, ...blank };
  }
  const version = evaluation.policyVersion === null ? '' : ` v${evaluation.policyVersion}`;
  return {
    issueKey,
    verdict: result.headline,
    label: headlineText(result),
    notStarted: preflight,
    reason: evaluation.reasonText,
    gateAtMs: preflight ? null : evaluation.gateAtMs,
    movedBy: preflight ? 'Not started' : actorText(evaluation.gateActorType),
    movedByApp: !preflight && evaluation.gateActorType === 'APP',
    policy: evaluation.policy ? `${evaluation.policy.name}${version} (${evaluation.policy.hash.slice(0, 12)})` : '',
    evidence: evaluation.evidence.map((evidence) => ({
      note: evidence.note,
      atMs: evidence.atMs,
      path: evidencePath(issueKey, evidence)
    }))
  };
}

export function summarize(rows: AuditRow[]): AuditSummary {
  const recorded = rows.filter((row) => !row.notStarted && row.verdict !== null);
  const count = (verdict: Verdict) => recorded.filter((row) => row.verdict === verdict).length;
  const compliant = count('COMPLIANT');
  const nonCompliant = count('NON_COMPLIANT');
  const inconclusive = count('INCONCLUSIVE');
  const judged = compliant + nonCompliant + inconclusive;

  const reasons = new Map<string, number>();
  for (const row of recorded.filter((candidate) => candidate.verdict === 'INCONCLUSIVE')) {
    reasons.set(row.reason, (reasons.get(row.reason) ?? 0) + 1);
  }
  return {
    checked: rows.length,
    compliant,
    nonCompliant,
    inconclusive,
    notApplicable: count('NOT_APPLICABLE'),
    notStarted: rows.filter((row) => row.notStarted).length,
    notChecked: rows.filter((row) => row.verdict === null).length,
    compliantPercent: judged === 0 ? null : Math.round((compliant / judged) * 100),
    exceptionsMovedByApp: recorded.filter((row) => row.verdict === 'NON_COMPLIANT' && row.movedByApp).length,
    inconclusiveByReason: [...reasons.entries()]
      .map(([reason, total]) => ({ reason, count: total }))
      .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason))
  };
}

const utc = (ms: number | null) => (ms === null ? '' : new Date(ms).toISOString());
const link = (siteUrl: string | null, path: string | null) => (path === null ? '' : `${siteUrl ?? ''}${path}`);

function evidenceText(row: AuditRow, siteUrl: string | null): string {
  return row.evidence
    .map((item) => [item.note, utc(item.atMs), link(siteUrl, item.path)].filter(Boolean).join(' '))
    .join('; ');
}

export interface PackHeader {
  projectKey: string;
  days: number;
  checkedAtMs: number;
  /** For absolute evidence links. null keeps them relative to the site. */
  siteUrl: string | null;
}

const COLUMNS = ['Key', 'Result', 'Reason', 'Work started (UTC)', 'Moved by', 'Policy version', 'Evidence'];

function cells(row: AuditRow, siteUrl: string | null): string[] {
  return [row.issueKey, row.label, row.reason, utc(row.gateAtMs), row.movedBy, row.policy, evidenceText(row, siteUrl)];
}

export function auditCsv(rows: AuditRow[], header: PackHeader): string {
  const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const lines = [COLUMNS, ...rows.map((row) => cells(row, header.siteUrl))].map((line) => line.map(quote).join(','));
  return `${lines.join('\n')}\n`;
}

export function auditMarkdown(rows: AuditRow[], summary: AuditSummary, header: PackHeader): string {
  const escape = (value: string) => value.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const period = header.days === 1 ? 'the last day' : `the last ${header.days} days`;
  const rate = summary.compliantPercent === null ? 'no recorded verdicts' : `${summary.compliantPercent}% compliant`;
  return [
    `# ProofLine audit: ${header.projectKey}, ${period}`,
    '',
    `Checked ${utc(header.checkedAtMs)} with each viewer's own Jira permissions. Times are UTC.`,
    '',
    `- Requests checked: ${summary.checked}`,
    `- ${rate}: ${summary.compliant} compliant, ${summary.nonCompliant} not compliant, ${summary.inconclusive} inconclusive`,
    `- Exceptions moved by an app, automation or agent: ${summary.exceptionsMovedByApp}`,
    `- Not started yet: ${summary.notStarted}. Not covered by a policy: ${summary.notApplicable}. Not checked: ${summary.notChecked}`,
    '',
    `| ${COLUMNS.join(' | ')} |`,
    `| ${COLUMNS.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${cells(row, header.siteUrl).map(escape).join(' | ')} |`),
    ''
  ].join('\n');
}

/** Runs the checks a few at a time, in order, reporting progress after each one. */
export async function runPool<T, R>(
  items: T[],
  limit: number,
  work: (item: T) => Promise<R>,
  onDone: (index: number, result: R) => void
): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      const item = items[index] as T;
      onDone(index, await work(item));
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}
