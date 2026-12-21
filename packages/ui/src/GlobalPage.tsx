import { useEffect, useState } from 'react';
import { view } from '@forge/bridge';
import { callBackend } from './backend';
import { parseRoute, pathFor, SCREENS, type Route, type Screen } from './routes';
import { InvestigatePage } from './investigate/InvestigatePage';
import { AuditPage } from './audit/AuditPage';
import { PoliciesPage } from './policies/PoliciesPage';

type History = Awaited<ReturnType<typeof view.createHistory>>;
type Backend = 'checking' | 'ok' | 'down';

export function GlobalPage() {
  const [route, setRoute] = useState<Route>({ screen: 'investigate' });
  const [history, setHistory] = useState<History | null>(null);
  const [backend, setBackend] = useState<Backend>('checking');

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    view
      .createHistory()
      .then((created) => {
        setHistory(created);
        setRoute(parseRoute(created.location.pathname, created.location.search));
        unlisten = created.listen((location) => setRoute(parseRoute(location.pathname, location.search)));
      })
      .catch((error: unknown) => {
        // Without URL routing the tabs still work; deep links from Rovo open Investigate.
        console.warn('ProofLine: URL routing unavailable', error);
      });
    return () => unlisten?.();
  }, []);

  useEffect(() => {
    callBackend<{ ok?: boolean }>('ping')
      .then((result) => setBackend(result?.ok ? 'ok' : 'down'))
      .catch((error: unknown) => {
        console.error('ProofLine: backend ping failed', error);
        setBackend('down');
      });
  }, []);

  const open = (screen: Screen) => {
    if (history) history.push(pathFor(screen));
    else setRoute({ screen });
  };

  return (
    <div className="pl-page">
      <header className="pl-header">
        <h1 className="pl-title">ProofLine</h1>
        <p className="pl-subtitle">Proof that every change followed its approval policy.</p>
      </header>

      <nav className="pl-tabs" aria-label="ProofLine screens">
        {SCREENS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className="pl-tab"
            aria-current={route.screen === id ? 'page' : undefined}
            onClick={() => open(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      <main className="pl-main">
        {route.screen === 'investigate' && <InvestigatePage initialIssueKey={route.issueKey} />}
        {route.screen === 'audit' && <AuditPage initialProjectKey={route.projectKey} initialDays={route.days} />}
        {route.screen === 'policies' && <PoliciesPage />}
      </main>

      {backend === 'down' && (
        <p className="pl-message pl-message--error" role="alert">
          ProofLine's backend did not answer. Reload the page to try again.
        </p>
      )}
    </div>
  );
}
