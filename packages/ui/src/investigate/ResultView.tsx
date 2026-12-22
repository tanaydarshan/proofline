// One investigation result: the headline, a card per evaluation, the completeness line and the
// gates nothing covered. Used by the Investigate screen and, compact, by the issue panel.

import { router } from '@forge/bridge';
import type { EvidenceRef } from '@proofline/engine';
import { preflightText } from '@proofline/engine/verdict';
import {
  VERDICT_LABELS,
  actorText,
  completenessText,
  evidencePath,
  formatTime,
  headlineText,
  policyLine,
  type EvaluationView,
  type InvestigationView
} from './view';

interface Props {
  result: InvestigationView;
  /** The issue panel shows the headline and reasons only. */
  compact?: boolean;
  /** Sample data is not from this site, so its evidence is never linked to this site's work items. */
  sample?: boolean;
}

function openInJira(path: string) {
  router.open(path).catch((error: unknown) => console.error('ProofLine: could not open the Jira page', error));
}

function EvidenceItem({ issueKey, evidence, sample }: { issueKey: string; evidence: EvidenceRef; sample: boolean }) {
  const path = sample ? null : evidencePath(issueKey, evidence);
  return (
    <li>
      {evidence.note}, {formatTime(evidence.atMs)}
      {path && (
        <>
          {' '}
          <a
            href={path}
            onClick={(event) => {
              event.preventDefault();
              openInJira(path);
            }}
          >
            Open in Jira
          </a>
        </>
      )}
    </li>
  );
}

function EvaluationCard({
  evaluation,
  compact,
  sample,
  preflight
}: {
  evaluation: EvaluationView;
  compact: boolean;
  sample: boolean;
  preflight: boolean;
}) {
  return (
    <li className={`pl-eval pl-eval--${evaluation.verdict.toLowerCase()}`}>
      <p className="pl-eval-title">
        <span className="pl-verdict">
          {preflight ? (evaluation.verdict === 'COMPLIANT' ? 'Ready' : 'Not ready') : VERDICT_LABELS[evaluation.verdict]}
        </span>{' '}
        {evaluation.policy?.ruleDisplay ?? evaluation.ruleId}
      </p>
      <p>
        {preflight && evaluation.preflight
          ? preflightText(evaluation.reason, evaluation.preflight, formatTime)
          : evaluation.reasonText}
      </p>
      <p className="pl-muted">
        {preflight
          ? 'Work has not started yet: this is what the policy says if it starts now.'
          : `Work started ${formatTime(evaluation.gateAtMs)}. ${actorText(evaluation.gateActorType)}.`}
      </p>
      {evaluation.reevaluateAtMs !== null && (
        <p className="pl-muted">The approval window is still open. Check again after {formatTime(evaluation.reevaluateAtMs)}.</p>
      )}
      {!compact && (
        <>
          <ul className="pl-evidence">
            {evaluation.evidence.map((evidence) => (
              <EvidenceItem key={`${evidence.kind}:${evidence.id}`} issueKey={evaluation.issueKey} evidence={evidence} sample={sample} />
            ))}
          </ul>
          <p className="pl-muted pl-small">
            {policyLine(evaluation)}. Reason code {evaluation.reason}.
          </p>
        </>
      )}
    </li>
  );
}

export function ResultView({ result, compact = false, sample = false }: Props) {
  const first = result.evaluations[0];
  return (
    <article className="pl-result" aria-label={`ProofLine result for ${result.issueKey}`}>
      <p className={`pl-headline pl-headline--${result.headline.toLowerCase()}`}>
        <strong>{headlineText(result)}</strong> {result.issueKey}
      </p>
      {first ? (
        <p className="pl-muted">{completenessText(first.retrieval)}</p>
      ) : (
        <p className="pl-muted">No policy guards any status this request entered.</p>
      )}

      <ul className="pl-evals">
        {result.evaluations.map((evaluation) => (
          <EvaluationCard
            key={evaluation.key}
            evaluation={evaluation}
            compact={compact}
            sample={sample}
            preflight={result.mode === 'PREFLIGHT'}
          />
        ))}
      </ul>

      {!compact && result.notApplicable.length > 0 && (
        <section aria-label="Not judged">
          <h3 className="pl-small-heading">Not judged</h3>
          <ul className="pl-muted">
            {result.notApplicable.map((item, index) => (
              <li key={`${item.policyId ?? 'none'}:${item.gateEventId ?? index}`}>
                {item.reasonText}
                {item.gateAtMs !== null ? ` (${formatTime(item.gateAtMs)})` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
