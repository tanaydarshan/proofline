// Owner: Laiba. The Investigate screen: enter a key, see the verdict, the reason in plain words and the
// Jira records behind it. Access is checked on the server first; a denial shows its message and no data.
// "Try with sample data" runs the same engine on bundled demo requests, for a site with no changes yet.

import { useCallback, useEffect, useState } from 'react';
import { callBackend } from '../backend';
import { ResultView } from './ResultView';
import type { InvestigateAnswer, SampleSummary } from './view';

interface Props {
  /** Set when opened from a Rovo link such as /investigate/CHG-2. */
  initialIssueKey?: string;
}

type State =
  | { state: 'idle' }
  | { state: 'loading'; issueKey: string }
  | { state: 'answer'; answer: InvestigateAnswer; sample: boolean }
  | { state: 'error' };

type Samples = { state: 'hidden' } | { state: 'loading' } | { state: 'shown'; samples: SampleSummary[] } | { state: 'error' };

export const SAMPLE_NOTICE = 'Sample data, not from this site: a real ProofLine check of a change request on our demo site.';

export function InvestigatePage({ initialIssueKey }: Props) {
  const [issueKey, setIssueKey] = useState(initialIssueKey ?? '');
  const [view, setView] = useState<State>({ state: 'idle' });
  const [samples, setSamples] = useState<Samples>({ state: 'hidden' });

  const check = useCallback((key: string, sample: boolean) => {
    const trimmed = key.trim().toUpperCase();
    if (trimmed === '') return;
    setView({ state: 'loading', issueKey: trimmed });
    callBackend<InvestigateAnswer>(sample ? 'investigateSample' : 'investigate', { issueKey: trimmed })
      .then((answer) => setView({ state: 'answer', answer, sample }))
      .catch((error: unknown) => {
        console.error('ProofLine: investigate failed', error);
        setView({ state: 'error' });
      });
  }, []);

  const showSamples = useCallback(() => {
    setSamples({ state: 'loading' });
    callBackend<{ samples: SampleSummary[] }>('listSamples')
      .then((list) => setSamples({ state: 'shown', samples: list.samples }))
      .catch((error: unknown) => {
        console.error('ProofLine: could not list the samples', error);
        setSamples({ state: 'error' });
      });
  }, []);

  useEffect(() => {
    if (initialIssueKey) check(initialIssueKey, false);
  }, [initialIssueKey, check]);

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
          check(issueKey, false);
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
        <button type="button" className="pl-button" onClick={showSamples} disabled={samples.state === 'loading'}>
          Try with sample data
        </button>
      </form>

      {samples.state === 'error' && (
        <p className="pl-message pl-message--error" role="alert">
          ProofLine could not load the samples. Try again.
        </p>
      )}
      {samples.state === 'shown' && (
        <section className="pl-card" aria-label="Sample data">
          <h3>Sample data</h3>
          <p className="pl-muted">Change requests from our demo site, judged by the same engine. Nothing is read from this site.</p>
          <div className="pl-actions">
            {samples.samples.map((sample) => (
              <button
                key={sample.issueKey}
                type="button"
                className="pl-button"
                disabled={view.state === 'loading'}
                onClick={() => check(sample.issueKey, true)}
              >
                {sample.issueKey}: {sample.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {view.state === 'loading' && <p className="pl-muted">Checking {view.issueKey}…</p>}
      {view.state === 'error' && (
        <p className="pl-message pl-message--error" role="alert">
          ProofLine could not check this request. Try again.
        </p>
      )}
      {view.state === 'answer' && view.answer.kind === 'DENIED' && (
        <p className="pl-message pl-message--error" role="alert">
          {view.answer.message}
        </p>
      )}
      {view.state === 'answer' && view.answer.kind === 'NOT_READY' && <p className="pl-notice pl-notice--warning">{view.answer.message}</p>}
      {view.state === 'answer' && view.answer.kind === 'RESULT' && (
        <>
          {view.sample && <p className="pl-notice pl-notice--warning">{SAMPLE_NOTICE}</p>}
          <ResultView result={view.answer.result} sample={view.sample} />
        </>
      )}
    </section>
  );
}
