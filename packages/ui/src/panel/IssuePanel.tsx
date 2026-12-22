// Owner: Laiba. The issue panel (design fix 3): the same resolver and access checks as the
// Investigate screen, shown compact. Pre-flight before the gate, the recorded verdict after it.

import { useEffect, useState } from 'react';
import { callBackend } from '../backend';
import { ResultView } from '../investigate/ResultView';
import type { InvestigateAnswer } from '../investigate/view';

interface Props {
  issueKey?: string;
}

type State = { state: 'loading' } | { state: 'answer'; answer: InvestigateAnswer } | { state: 'error' };

export function IssuePanel({ issueKey }: Props) {
  const [view, setView] = useState<State>({ state: 'loading' });

  useEffect(() => {
    if (!issueKey) return;
    callBackend<InvestigateAnswer>('investigate', { issueKey })
      .then((answer) => setView({ state: 'answer', answer }))
      .catch((error: unknown) => {
        console.error('ProofLine: panel check failed', error);
        setView({ state: 'error' });
      });
  }, [issueKey]);

  if (!issueKey) {
    return (
      <section className="pl-panel" aria-label="ProofLine">
        <p className="pl-muted">ProofLine could not tell which work item this is.</p>
      </section>
    );
  }

  return (
    <section className="pl-panel" aria-label="ProofLine">
      {view.state === 'loading' && <p className="pl-muted">Checking {issueKey}…</p>}
      {view.state === 'error' && <p className="pl-message--error">ProofLine could not check this request. Reload to try again.</p>}
      {view.state === 'answer' && view.answer.kind === 'DENIED' && <p className="pl-message--error">{view.answer.message}</p>}
      {view.state === 'answer' && view.answer.kind === 'NOT_READY' && <p className="pl-muted">{view.answer.message}</p>}
      {view.state === 'answer' && view.answer.kind === 'RESULT' && <ResultView result={view.answer.result} compact />}
    </section>
  );
}
