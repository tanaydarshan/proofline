// Owner: Laiba. The Investigate screen: enter a key, see the verdict, the reason in plain words and the
// Jira records behind it. Access is checked on the server first; a denial shows its message and no data.

import { useCallback, useEffect, useState } from 'react';
import { callBackend } from '../backend';
import { ResultView } from './ResultView';
import { SAMPLE_RESULT } from './sample';
import type { InvestigateAnswer } from './view';

interface Props {
  /** Set when opened from a Rovo link such as /investigate/CHG-2. */
  initialIssueKey?: string;
}

type State =
  | { state: 'idle' }
  | { state: 'loading'; issueKey: string }
  | { state: 'answer'; answer: InvestigateAnswer }
  | { state: 'sample' }
  | { state: 'error' };

export function InvestigatePage({ initialIssueKey }: Props) {
  const [issueKey, setIssueKey] = useState(initialIssueKey ?? '');
  const [view, setView] = useState<State>({ state: 'idle' });

  const run = useCallback((key: string) => {
    const trimmed = key.trim().toUpperCase();
    if (trimmed === '') return;
    setView({ state: 'loading', issueKey: trimmed });
    callBackend<InvestigateAnswer>('investigate', { issueKey: trimmed })
      .then((answer) => setView({ state: 'answer', answer }))
      .catch((error: unknown) => {
        console.error('ProofLine: investigate failed', error);
        setView({ state: 'error' });
      });
  }, []);

  useEffect(() => {
    if (initialIssueKey) run(initialIssueKey);
  }, [initialIssueKey, run]);

  return (
    <section aria-labelledby="pl-investigate-title">
      <h2 id="pl-investigate-title">Investigate a change</h2>
      <p className="pl-muted">
        Enter a work item key to see its verdict, the reason in plain words, and links to the Jira records behind it.
      </p>

      <form
        className="pl-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          run(issueKey);
        }}
      >
        <label className="pl-inline">
          <span className="pl-visually-hidden">Work item key</span>
          <input
            className="pl-key-input"
            value={issueKey}
            onChange={(event) => setIssueKey(event.target.value)}
            placeholder="CHG-123"
            aria-label="Work item key"
            maxLength={30}
          />
        </label>
        <button type="submit" className="pl-button pl-button--primary" disabled={view.state === 'loading'}>
          Check
        </button>
        <button type="button" className="pl-button" onClick={() => setView({ state: 'sample' })}>
          Show a sample result
        </button>
      </form>

      {view.state === 'loading' && <p className="pl-muted">Checking {view.issueKey}…</p>}
      {view.state === 'error' && (
        <p className="pl-message pl-message--error" role="alert">
          ProofLine could not check this request. Try again.
        </p>
      )}
      {view.state === 'sample' && (
        <>
          <p className="pl-notice pl-notice--warning">Sample data, not from this site.</p>
          <ResultView result={SAMPLE_RESULT} />
        </>
      )}
      {view.state === 'answer' && view.answer.kind === 'DENIED' && (
        <p className="pl-message pl-message--error" role="alert">
          {view.answer.message}
        </p>
      )}
      {view.state === 'answer' && view.answer.kind === 'NOT_READY' && <p className="pl-notice pl-notice--warning">{view.answer.message}</p>}
      {view.state === 'answer' && view.answer.kind === 'RESULT' && <ResultView result={view.answer.result} />}
    </section>
  );
}
