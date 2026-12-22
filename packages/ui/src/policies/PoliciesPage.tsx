// Owner: Tanay. The Policies screen: list, recommended setup, and a small form with pickers
// (blueprint 7.3, plan design fixes 1 and 2, U3).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { callBackend } from '../backend';
import {
  WINDOW_CHOICES,
  describeIssue,
  draftFromForm,
  emptyForm,
  formFromDraft,
  formProblems,
  formatDay,
  requirementText,
  statusesFor,
  statusNames,
  type PolicyForm
} from './form';
import type { PolicyDraft, PolicySummary, ProjectRef, PublishAnswer, Recommendation, SiteWorkType } from './types';

/** Change approvals come first, so the most useful ones stay visible. */
const RECOMMENDATIONS_SHOWN = 6;

type Load<T> = { state: 'loading' } | { state: 'ready'; value: T } | { state: 'error'; message: string };

interface Notice {
  tone: 'success' | 'error' | 'warning';
  lines: string[];
}

function errorMessage(error: unknown): string {
  console.error('ProofLine policies:', error);
  return 'ProofLine could not reach its backend. Reload the page to try again.';
}

function noticeFor(answer: PublishAnswer, name: string): Notice {
  switch (answer.kind) {
    case 'PUBLISHED':
      return {
        tone: answer.warnings.length > 0 ? 'warning' : 'success',
        lines: [
          `Published ${name}, version ${answer.version.version}. It applies to changes from ${formatDay(answer.version.effectiveFromMs)}.`,
          ...answer.warnings.map(describeIssue)
        ]
      };
    case 'REJECTED':
      return { tone: 'error', lines: ['Not published. Fix these first:', ...answer.errors.map(describeIssue)] };
    case 'CONFLICT':
    case 'FORBIDDEN':
      return { tone: 'error', lines: [answer.message] };
  }
}

function projectLabel(projects: ProjectRef[], id: string): string {
  const project = projects.find((p) => p.id === id);
  return project ? `${project.key} (${project.name})` : `Project ${id}`;
}

export function PoliciesPage() {
  const [policies, setPolicies] = useState<Load<PolicySummary[]>>({ state: 'loading' });
  const [projects, setProjects] = useState<ProjectRef[]>([]);
  const [recommendations, setRecommendations] = useState<Load<{ items: Recommendation[]; complete: boolean }> | null>(null);
  const [form, setForm] = useState<PolicyForm | null>(null);
  const [workTypes, setWorkTypes] = useState<Load<SiteWorkType[]> | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [showAllRecommendations, setShowAllRecommendations] = useState(false);
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());

  const loadPolicies = useCallback(() => {
    callBackend<{ policies: PolicySummary[] }>('listPolicies')
      .then((result) => setPolicies({ state: 'ready', value: result.policies }))
      .catch((error: unknown) => setPolicies({ state: 'error', message: errorMessage(error) }));
  }, []);

  useEffect(() => {
    loadPolicies();
    callBackend<{ projects: ProjectRef[] }>('siteMetadata')
      .then((result) => setProjects(result.projects))
      .catch((error: unknown) => console.error('ProofLine policies: project list failed', error));
  }, [loadPolicies]);

  // Status names for the published list, read from each policy's projects as the signed-in user.
  // Until they arrive, or if a read fails, the list shows the status ids the server wrote.
  const policyProjectIds = policies.state === 'ready' ? [...new Set(policies.value.flatMap((p) => p.projectIds))].sort().join(',') : '';
  useEffect(() => {
    if (policyProjectIds === '') return;
    let current = true;
    for (const id of policyProjectIds.split(',')) {
      callBackend<{ workTypes: SiteWorkType[] } | { error: string }>('projectWorkTypes', { projectId: id })
        .then((result) => {
          if (!current) return;
          if ('error' in result) {
            console.error('ProofLine policies: status names not read for a project:', result.error);
            return;
          }
          setNames((known) => new Map([...known, ...statusNames(result.workTypes)]));
        })
        .catch((error: unknown) => console.error('ProofLine policies: status names not read for a project', error));
    }
    return () => {
      current = false;
    };
  }, [policyProjectIds]);

  // Work types and statuses for the project chosen in the form.
  const projectId = form?.projectId ?? '';
  useEffect(() => {
    if (projectId === '') {
      setWorkTypes(null);
      return;
    }
    setWorkTypes({ state: 'loading' });
    callBackend<{ workTypes: SiteWorkType[] } | { error: string }>('projectWorkTypes', { projectId })
      .then((result) =>
        setWorkTypes('error' in result ? { state: 'error', message: result.error } : { state: 'ready', value: result.workTypes })
      )
      .catch((error: unknown) => setWorkTypes({ state: 'error', message: errorMessage(error) }));
  }, [projectId]);

  const types = workTypes?.state === 'ready' ? workTypes.value.filter((type) => !type.subtask) : [];
  const statuses = useMemo(
    () => (workTypes?.state === 'ready' ? statusesFor(workTypes.value, form?.issueTypeId ?? '') : []),
    [workTypes, form?.issueTypeId]
  );

  const publish = async (draft: PolicyDraft) => {
    setBusy(true);
    setNotice(null);
    try {
      const answer = await callBackend<PublishAnswer>('publishPolicy', { draft: draft as unknown as Record<string, unknown> });
      setNotice(noticeFor(answer, draft.name));
      if (answer.kind === 'PUBLISHED') {
        setForm(null);
        loadPolicies();
        setRecommendations((current) =>
          current?.state === 'ready'
            ? {
                state: 'ready',
                value: {
                  ...current.value,
                  items: current.value.items.map((item) =>
                    item.draft.policyId === draft.policyId ? { ...item, alreadyPublished: true } : item
                  )
                }
              }
            : current
        );
      }
    } catch (error) {
      setNotice({ tone: 'error', lines: [errorMessage(error)] });
    } finally {
      setBusy(false);
    }
  };

  const findRecommendations = () => {
    setRecommendations({ state: 'loading' });
    callBackend<{ recommendations: Recommendation[]; complete: boolean }>('recommendPolicies')
      .then((result) => setRecommendations({ state: 'ready', value: { items: result.recommendations, complete: result.complete } }))
      .catch((error: unknown) => setRecommendations({ state: 'error', message: errorMessage(error) }));
  };

  const editDraft = (draft: PolicyDraft, lockPolicyId: boolean) => {
    const next = formFromDraft(draft, lockPolicyId);
    if (next) {
      setForm(next);
      setNotice(null);
    } else {
      setNotice({ tone: 'warning', lines: ['This policy has more than one rule, so it cannot be edited in this form yet.'] });
    }
  };

  const update = (patch: Partial<PolicyForm>) => setForm((current) => (current ? { ...current, ...patch } : current));
  const problems = form ? formProblems(form) : [];

  return (
    <section aria-labelledby="pl-policies-title" className="pl-policies">
      <h2 id="pl-policies-title">Policies</h2>
      <p className="pl-muted">
        A policy says which approval or earlier step each change needs before it enters a gated status, and from which
        date it applies. Every edit publishes a new version; each change is judged by the version in force when its work
        started.
      </p>

      <div className="pl-toolbar">
        <button type="button" className="pl-button pl-button--primary" onClick={findRecommendations} disabled={recommendations?.state === 'loading'}>
          Set up recommended policies
        </button>
        <button
          type="button"
          className="pl-button"
          onClick={() => {
            setForm(emptyForm());
            setNotice(null);
          }}
        >
          New policy
        </button>
      </div>

      {notice && (
        <div className={`pl-notice pl-notice--${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
          {notice.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}

      {recommendations && (
        <section className="pl-card" aria-labelledby="pl-recommended-title">
          <h3 id="pl-recommended-title">Recommended for this site</h3>
          {recommendations.state === 'loading' && <p className="pl-muted">Looking at your projects, work types and statuses…</p>}
          {recommendations.state === 'error' && <p className="pl-message--error">{recommendations.message}</p>}
          {recommendations.state === 'ready' && (
            <>
              {recommendations.value.items.length === 0 && (
                <p className="pl-muted">
                  No change project with an approval step, and no review status before Done, was found in the projects you can see.
                  Use New policy instead.
                </p>
              )}
              {!recommendations.value.complete && (
                <p className="pl-muted">Some projects could not be read in time, so this list may be incomplete.</p>
              )}
              <ul className="pl-list">
                {recommendations.value.items.slice(0, showAllRecommendations ? undefined : RECOMMENDATIONS_SHOWN).map((item) => (
                  <li key={item.draft.policyId} className="pl-list-item">
                    <div>
                      <strong>{item.title}</strong> <span className="pl-muted">in {item.projectKey}</span>
                      <p className="pl-muted">{item.why}</p>
                    </div>
                    <div className="pl-actions">
                      <button
                        type="button"
                        className="pl-button pl-button--primary"
                        disabled={busy || item.alreadyPublished}
                        onClick={() => void publish(item.draft)}
                      >
                        {item.alreadyPublished ? 'Published' : 'Publish'}
                      </button>
                      <button type="button" className="pl-button" onClick={() => editDraft(item.draft, false)}>
                        Edit first
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              {!showAllRecommendations && recommendations.value.items.length > RECOMMENDATIONS_SHOWN && (
                <button type="button" className="pl-button" onClick={() => setShowAllRecommendations(true)}>
                  Show {recommendations.value.items.length - RECOMMENDATIONS_SHOWN} more
                </button>
              )}
            </>
          )}
        </section>
      )}

      {form && (
        <form
          className="pl-card pl-form"
          aria-labelledby="pl-form-title"
          onSubmit={(event) => {
            event.preventDefault();
            if (problems.length === 0) void publish(draftFromForm(form, statuses));
          }}
        >
          <h3 id="pl-form-title">{form.lockedPolicyId ? 'New version' : 'New policy'}</h3>

          <label className="pl-field">
            <span>Name</span>
            <input value={form.name} onChange={(event) => update({ name: event.target.value })} maxLength={100} />
          </label>

          <label className="pl-field">
            <span>Project</span>
            <select
              value={form.projectId}
              onChange={(event) => update({ projectId: event.target.value, issueTypeId: '', gateStatusId: '', priorStatusId: '' })}
            >
              <option value="">Choose a project</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.key}: {project.name}
                </option>
              ))}
            </select>
          </label>

          {workTypes?.state === 'loading' && <p className="pl-muted">Loading work types and statuses…</p>}
          {workTypes?.state === 'error' && <p className="pl-message--error">{workTypes.message}</p>}

          <label className="pl-field">
            <span>Work type</span>
            <select value={form.issueTypeId} onChange={(event) => update({ issueTypeId: event.target.value, gateStatusId: '', priorStatusId: '' })}>
              <option value="">Any work type</option>
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
          </label>

          <label className="pl-field">
            <span>Work starts when it enters</span>
            <select value={form.gateStatusId} onChange={(event) => update({ gateStatusId: event.target.value })}>
              <option value="">Choose a status</option>
              {statuses.map((status) => (
                <option key={status.id} value={status.id}>
                  {status.name}
                </option>
              ))}
            </select>
          </label>

          <fieldset className="pl-field">
            <legend>It needs</legend>
            <label className="pl-inline">
              <input
                type="radio"
                name="requirement"
                checked={form.requirement === 'APPROVAL'}
                onChange={() => update({ requirement: 'APPROVAL' })}
              />
              A JSM approval
            </label>
            <label className="pl-inline">
              <input
                type="radio"
                name="requirement"
                checked={form.requirement === 'PRIOR_STATUS'}
                onChange={() => update({ requirement: 'PRIOR_STATUS' })}
              />
              An earlier status (any Jira project)
            </label>
          </fieldset>

          {form.requirement === 'APPROVAL' ? (
            <>
              <label className="pl-field">
                <span>Approval name, exactly as Jira shows it on a request</span>
                <input
                  value={form.approvalName}
                  onChange={(event) => update({ approvalName: event.target.value })}
                  placeholder="For example Authorize"
                  maxLength={255}
                />
              </label>
              <label className="pl-field">
                <span>When</span>
                <select value={form.windowMinutes} onChange={(event) => update({ windowMinutes: event.target.value })}>
                  {WINDOW_CHOICES.map((choice) => (
                    <option key={choice.minutes} value={choice.minutes}>
                      {choice.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <label className="pl-field">
              <span>Earlier status it must pass through</span>
              <select value={form.priorStatusId} onChange={(event) => update({ priorStatusId: event.target.value })}>
                <option value="">Choose a status</option>
                {statuses.map((status) => (
                  <option key={status.id} value={status.id}>
                    {status.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="pl-inline">
            <input
              type="checkbox"
              checked={form.includeInitialStatus}
              onChange={(event) => update({ includeInitialStatus: event.target.checked })}
            />
            Also check work items created directly in that status
          </label>

          <label className="pl-field">
            <span>Applies to changes from</span>
            <input type="date" value={form.appliesFrom} onChange={(event) => update({ appliesFrom: event.target.value })} />
          </label>

          {problems.length > 0 && (
            <ul className="pl-muted pl-problems">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}

          <div className="pl-actions">
            <button type="submit" className="pl-button pl-button--primary" disabled={busy || problems.length > 0}>
              Publish
            </button>
            <button type="button" className="pl-button" onClick={() => setForm(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <section aria-labelledby="pl-published-title">
        <h3 id="pl-published-title">Published policies</h3>
        {policies.state === 'loading' && <p className="pl-muted">Loading policies…</p>}
        {policies.state === 'error' && <p className="pl-message--error">{policies.message}</p>}
        {policies.state === 'ready' && policies.value.length === 0 && (
          <p className="pl-muted">No policies yet. Start with Set up recommended policies.</p>
        )}
        {policies.state === 'ready' && policies.value.length > 0 && (
          <ul className="pl-list">
            {policies.value.map((policy) => (
              <li key={policy.policyId} className="pl-list-item">
                <div>
                  <strong>{policy.name}</strong>
                  {policy.status === 'RETIRED' && <span className="pl-badge">Retired</span>}
                  <p className="pl-muted">
                    Policy v{policy.latest.version}, applies from {formatDay(policy.latest.effectiveFromMs)}, published{' '}
                    {formatDay(policy.latest.publishedAtMs)}. {policy.projectIds.map((id) => projectLabel(projects, id)).join(', ')}.
                  </p>
                  <ul className="pl-rules">
                    {policy.rules.map((rule) => (
                      <li key={rule.ruleId}>
                        {rule.display}:{' '}
                        {requirementText(
                          policy.draft.rules.find((draftRule) => draftRule.ruleId === rule.ruleId),
                          rule.requirement,
                          names
                        )}
                      </li>
                    ))}
                  </ul>
                  <p className="pl-muted pl-hash" title={policy.latest.hash}>
                    Hash {policy.latest.hash.slice(0, 12)}
                    {policy.latest.intact ? '' : ' (stored text no longer matches this hash)'}
                  </p>
                </div>
                <div className="pl-actions">
                  <button type="button" className="pl-button" onClick={() => editDraft(policy.draft, true)}>
                    New version
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

