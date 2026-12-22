// The Audit screen (plan U4). Owner: Hari; built by Tanay on 22 Dec. Pick a project and a period, then check
// every change in it. The keys come from the viewer's own Jira search, and each key goes through the same
// investigate resolver as the Investigate screen, so every check runs the access probes as the viewer.

import { router, view } from '@forge/bridge';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { callBackend } from '../backend';
import { formatTime, type InvestigateAnswer } from '../investigate/view';
import { auditCsv, auditMarkdown, runPool, summarize, toRow, type AuditItem, type AuditRow } from './audit';

function shortTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

interface Props {
  /** Set when opened from a Rovo link such as /audit?project=CHG&days=7. */
  initialProjectKey?: string;
  initialDays?: number;
}

type ListAnswer =
  | { kind: 'KEYS'; projectKey: string; days: number; keys: string[]; complete: boolean }
  | { kind: 'ERROR'; message: string };

type Phase =
  | { phase: 'idle' }
  | { phase: 'listing' }
  | { phase: 'checking'; done: number; total: number }
  | { phase: 'done'; complete: boolean; checkedAtMs: number; projectKey: string; days: number }
  | { phase: 'error'; message: string };

/** Three at a time: each check is its own function run with its own time budget. */
const CONCURRENCY = 3;
const PERIODS = [1, 7, 30, 90];

async function checkOne(issueKey: string): Promise<AuditItem> {
  try {
    return { issueKey, answer: await callBackend<InvestigateAnswer>('investigate', { issueKey }) };
  } catch (error) {
    console.error('ProofLine: audit check failed', error);
    return { issueKey, answer: { kind: 'ERROR', message: 'ProofLine could not check this request.' } };
  }
}

function Summary({ rows }: { rows: AuditRow[] }) {
  const summary = useMemo(() => summarize(rows), [rows]);
  return (
    <section className="pl-card" aria-label="Summary">
      <h3>Summary</h3>
      <p>
        <strong>{summary.compliantPercent === null ? 'No recorded verdicts' : `${summary.compliantPercent}% compliant`}</strong>{' '}
        of {summary.compliant + summary.nonCompliant + summary.inconclusive} changes with a recorded verdict.
      </p>
      <ul className="pl-list">
        <li className="pl-list-item">Checked: {summary.checked}</li>
        <li className="pl-list-item">Not compliant (exceptions): {summary.nonCompliant}</li>
        <li className="pl-list-item">Exceptions moved by an app, automation or agent: {summary.exceptionsMovedByApp}</li>
        <li className="pl-list-item">Inconclusive: {summary.inconclusive}</li>
        {summary.inconclusiveByReason.map((group) => (
          <li key={group.reason} className="pl-list-item pl-muted">
            {group.count} × {group.reason}
          </li>
        ))}
        <li className="pl-list-item">Not started yet (pre-flight only): {summary.notStarted}</li>
        <li className="pl-list-item">Not covered by a policy: {summary.notApplicable}</li>
        {summary.notChecked > 0 && <li className="pl-list-item">Could not be checked: {summary.notChecked}</li>}
      </ul>
    </section>
  );
}

function AuditTable({ rows }: { rows: AuditRow[] }) {
  return (
    <div className="pl-table-wrap">
      <table className="pl-table">
        <thead>
          <tr>
            <th scope="col">Key</th>
            <th scope="col">Result</th>
            <th scope="col">Reason</th>
            <th scope="col">Work started</th>
            <th scope="col">Moved by</th>
            <th scope="col">Policy version</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.issueKey} className={row.verdict ? `pl-row--${row.verdict.toLowerCase()}` : undefined}>
              <td className="pl-nowrap">
                <a
                  href={`/browse/${encodeURIComponent(row.issueKey)}`}
                  onClick={(event) => {
                    event.preventDefault();
                    router
                      .open(`/browse/${encodeURIComponent(row.issueKey)}`)
                      .catch((error: unknown) => console.error('ProofLine: could not open the Jira page', error));
                  }}
                >
                  {row.issueKey}
                </a>
              </td>
              <td>{row.label}</td>
              <td className="pl-reason">{row.reason}</td>
              <td className="pl-nowrap" title={row.gateAtMs === null ? undefined : formatTime(row.gateAtMs)}>
                {row.gateAtMs === null ? '' : shortTime(row.gateAtMs)}
              </td>
              <td>{row.movedBy}</td>
              <td className="pl-small">{row.policy}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AuditPack({ rows, header }: { rows: AuditRow[]; header: Parameters<typeof auditCsv>[1] }) {
  const [format, setFormat] = useState<'markdown' | 'csv'>('markdown');
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');
  const text = useMemo(
    () => (format === 'csv' ? auditCsv(rows, header) : auditMarkdown(rows, summarize(rows), header)),
    [format, rows, header]
  );
  const copy = () => {
    navigator.clipboard
      .writeText(text)
      .then(() => setCopied('copied'))
      .catch((error: unknown) => {
        console.warn('ProofLine: clipboard unavailable', error);
        setCopied('failed');
      });
  };
  return (
    <section className="pl-card" aria-label="Audit pack">
      <h3>Audit pack</h3>
      <p className="pl-muted">
        The table with each result's evidence, the policy version and hash used, and the time checked. Times are UTC.
      </p>
      <div className="pl-actions">
        <button type="button" className="pl-button" aria-pressed={format === 'markdown'} onClick={() => setFormat('markdown')}>
          Markdown
        </button>
        <button type="button" className="pl-button" aria-pressed={format === 'csv'} onClick={() => setFormat('csv')}>
          CSV
        </button>
        <button type="button" className="pl-button pl-button--primary" onClick={copy}>
          Copy
        </button>
        {copied === 'copied' && <span className="pl-muted">Copied.</span>}
        {copied === 'failed' && <span className="pl-muted">Select the text below and copy it.</span>}
      </div>
      <textarea className="pl-pack" readOnly value={text} aria-label="Audit pack text" rows={12} />
    </section>
  );
}

export function AuditPage({ initialProjectKey, initialDays }: Props) {
  const [projectKey, setProjectKey] = useState(initialProjectKey ?? '');
  const [days, setDays] = useState(initialDays ?? 7);
  const [phase, setPhase] = useState<Phase>({ phase: 'idle' });
  const [items, setItems] = useState<(AuditItem | undefined)[]>([]);
  const [siteUrl, setSiteUrl] = useState<string | null>(null);

  useEffect(() => {
    view
      .getContext()
      .then((context) => setSiteUrl(typeof context.siteUrl === 'string' ? context.siteUrl : null))
      .catch((error: unknown) => console.warn('ProofLine: no site address for the audit pack links', error));
  }, []);

  const run = useCallback(async () => {
    const key = projectKey.trim().toUpperCase();
    if (key === '') return;
    setPhase({ phase: 'listing' });
    setItems([]);
    let list: ListAnswer;
    try {
      list = await callBackend<ListAnswer>('listChangeKeys', { projectKey: key, days });
    } catch (error) {
      console.error('ProofLine: could not list the changes', error);
      setPhase({ phase: 'error', message: 'ProofLine could not list the changes. Try again.' });
      return;
    }
    if (list.kind === 'ERROR') {
      setPhase({ phase: 'error', message: list.message });
      return;
    }
    const found: (AuditItem | undefined)[] = list.keys.map(() => undefined);
    let done = 0;
    setItems([...found]);
    setPhase({ phase: 'checking', done, total: list.keys.length });
    await runPool(list.keys, CONCURRENCY, checkOne, (index, item) => {
      found[index] = item;
      done += 1;
      setItems([...found]);
      setPhase({ phase: 'checking', done, total: list.keys.length });
    });
    setPhase({ phase: 'done', complete: list.complete, checkedAtMs: Date.now(), projectKey: list.projectKey, days: list.days });
  }, [projectKey, days]);

  // Opened from a Rovo link: run the audit once for the project it names.
  const [autoRun] = useState(Boolean(initialProjectKey));
  useEffect(() => {
    if (autoRun) void run();
  }, [autoRun]);

  const rows = useMemo(() => items.flatMap((item) => (item ? [toRow(item)] : [])), [items]);
  const busy = phase.phase === 'listing' || phase.phase === 'checking';
  const header = useMemo(
    () =>
      phase.phase === 'done'
        ? { projectKey: phase.projectKey, days: phase.days, checkedAtMs: phase.checkedAtMs, siteUrl }
        : null,
    [phase, siteUrl]
  );

  return (
    <section aria-labelledby="pl-audit-title">
      <h2 id="pl-audit-title">Audit a project</h2>
      <p className="pl-muted">
        Check every change in a project for a period: the compliance rate, each exception with its reason, and an audit pack
        with evidence links. Only work items you can see in Jira are checked.
      </p>

      <form
        className="pl-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          void run();
        }}
      >
        <label className="pl-inline">
          <span>Project key</span>
          <input
            className="pl-key-input"
            value={projectKey}
            onChange={(event) => setProjectKey(event.target.value)}
            placeholder="CHG"
            maxLength={50}
          />
        </label>
        <label className="pl-inline">
          <span>Updated in</span>
          <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
            {PERIODS.map((period) => (
              <option key={period} value={period}>
                {period === 1 ? 'the last day' : `the last ${period} days`}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="pl-button pl-button--primary" disabled={busy}>
          Check all changes
        </button>
      </form>

      {phase.phase === 'listing' && <p className="pl-muted">Listing the changes you can see…</p>}
      {phase.phase === 'checking' && (
        <div className="pl-progress-block">
          <progress className="pl-progress" value={phase.done} max={Math.max(phase.total, 1)} />
          <p className="pl-muted" aria-live="polite">
            Checked {phase.done} of {phase.total}
          </p>
        </div>
      )}
      {phase.phase === 'error' && (
        <p className="pl-message pl-message--error" role="alert">
          {phase.message}
        </p>
      )}
      {phase.phase === 'done' && rows.length === 0 && (
        <p className="pl-notice pl-notice--warning">No work items you can see were updated in this period.</p>
      )}
      {phase.phase === 'done' && !phase.complete && (
        <p className="pl-notice pl-notice--warning">
          This period has more work items than one audit checks. Choose a shorter period to check the rest.
        </p>
      )}

      {rows.length > 0 && (
        <>
          <Summary rows={rows} />
          <AuditTable rows={rows} />
          {header && <AuditPack rows={rows} header={header} />}
        </>
      )}
    </section>
  );
}
