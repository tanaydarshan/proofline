import { useEffect, useState } from 'react';
import { view } from '@forge/bridge';
import { GlobalPage } from './GlobalPage';
import { IssuePanel } from './panel/IssuePanel';

/** Must match the jira:issueContext key in manifest.yml. */
export const ISSUE_PANEL_MODULE = 'proofline-issue-panel';

interface ShellContext {
  moduleKey: string;
  issueKey?: string;
}

export function App() {
  const [context, setContext] = useState<ShellContext | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    view
      .getContext()
      .then((ctx) => {
        const issue = (ctx.extension as { issue?: { key?: unknown } }).issue;
        setContext({
          moduleKey: ctx.moduleKey,
          issueKey: typeof issue?.key === 'string' ? issue.key : undefined
        });
      })
      .catch((error: unknown) => {
        console.error('ProofLine: could not read the Forge context', error);
        setFailed(true);
      });
  }, []);

  if (failed) {
    return (
      <p className="pl-message pl-message--error" role="alert">
        ProofLine could not start. Reload the page to try again.
      </p>
    );
  }
  if (!context) return <p className="pl-message">Loading ProofLine…</p>;

  if (context.moduleKey === ISSUE_PANEL_MODULE) return <IssuePanel issueKey={context.issueKey} />;
  return <GlobalPage />;
}
