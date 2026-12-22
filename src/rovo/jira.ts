// The only file in src/rovo that talks to Forge. Everything else takes these as plain functions,
// so the actions can be tested without Forge.
import api, { getAppContext, route } from '@forge/api';
import type { ProbeCalls } from '../auth/authorize';
import { userProbeCalls } from '../auth/jira';
import { forgePipeline } from '../pipeline/forge';
import type { InvestigatePipeline } from '../resolvers/investigate';
import { kvsResultStore } from '../storage/kvsResultStore';
import type { StoredResult } from '../storage/results';
import { parseJiraTimestamp } from '@proofline/engine';
import type { AppIds } from './links';

export interface IssueRead {
  status: number;
  statusName?: string;
}

export interface VisibleIssue {
  id: string;
  key: string;
  /** Jira's "updated", parsed. null if missing. */
  updatedMs: number | null;
}

export interface KeySearch {
  status: number;
  count: number;
  complete: boolean;
  /** The work items counted, when the search returned them. */
  issues?: VisibleIssue[];
}

export interface RovoDeps {
  /** Reads a work item as the asking user. Throws if asUser() is not available here. */
  readIssueAsUser(issueKey: string): Promise<IssueRead>;
  /** Counts work items matching the JQL, as the asking user, until the deadline. */
  countIssuesAsUser(jql: string, deadlineMs: number): Promise<KeySearch>;
  fetchServerInfoBaseUrl(): Promise<string | null>;
  appIds(): AppIds | null;
  now(): number;
  /** Laiba's access probes, made as the asking user (src/auth/jira.ts). */
  probes: ProbeCalls;
  /** The pipeline the Investigate screen uses (src/pipeline). */
  pipeline: InvestigatePipeline;
  /** ProofLine's stored result for a work item, if it was checked before. */
  readStoredResult(issueId: string): Promise<StoredResult | null>;
}

const PAGE_SIZE = 100;
const MAX_COUNTED = 1000;

async function readIssueAsUser(issueKey: string): Promise<IssueRead> {
  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=status`, { headers: { Accept: 'application/json' } });
  if (!response.ok) return { status: response.status };
  const body = (await response.json()) as { fields?: { status?: { name?: string } } };
  return { status: response.status, statusName: body.fields?.status?.name };
}

type SearchIssue = { id?: unknown; key?: unknown; fields?: { updated?: unknown } };

async function countIssuesAsUser(jql: string, deadlineMs: number): Promise<KeySearch> {
  const issues: VisibleIssue[] = [];
  let nextPageToken: string | undefined;
  for (;;) {
    const response = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ jql, fields: ['key', 'updated'], maxResults: PAGE_SIZE, nextPageToken })
    });
    if (!response.ok) return { status: response.status, count: issues.length, complete: false, issues };
    const body = (await response.json()) as { issues?: SearchIssue[]; nextPageToken?: string; isLast?: boolean };
    for (const issue of body.issues ?? []) {
      if (typeof issue.id !== 'string' || typeof issue.key !== 'string') continue;
      const updated = typeof issue.fields?.updated === 'string' ? parseJiraTimestamp(issue.fields.updated) : null;
      issues.push({ id: issue.id, key: issue.key, updatedMs: updated });
    }
    nextPageToken = body.nextPageToken;
    const last = body.isLast === true || !nextPageToken;
    if (last) return { status: response.status, count: issues.length, complete: true, issues };
    if (issues.length >= MAX_COUNTED || Date.now() >= deadlineMs) {
      return { status: response.status, count: issues.length, complete: false, issues };
    }
  }
}

async function fetchServerInfoBaseUrl(): Promise<string | null> {
  try {
    const response = await api.asApp().requestJira(route`/rest/api/3/serverInfo`, {
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { baseUrl?: unknown };
    return typeof body.baseUrl === 'string' ? body.baseUrl : null;
  } catch (error) {
    console.warn(`[proofline] serverInfo unavailable: ${error instanceof Error ? error.name : 'unknown error'}`);
    return null;
  }
}

function appIds(): AppIds | null {
  try {
    const context = getAppContext();
    return { appId: context.appAri.appId, environmentId: context.environmentAri.environmentId };
  } catch (error) {
    console.warn(`[proofline] app context unavailable: ${error instanceof Error ? error.name : 'unknown error'}`);
    return null;
  }
}

export function forgeDeps(): RovoDeps {
  return {
    readIssueAsUser,
    countIssuesAsUser,
    fetchServerInfoBaseUrl,
    appIds,
    now: () => Date.now(),
    probes: userProbeCalls,
    pipeline: forgePipeline,
    readStoredResult: (issueId) => kvsResultStore.get(issueId)
  };
}
