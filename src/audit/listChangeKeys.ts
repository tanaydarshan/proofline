// listChangeKeys (plan U4): the work items in one project that the signed-in user can see, updated in the
// period. Listed with the user's own JQL search, so a hidden request is never listed. The Audit screen then
// checks each key through the investigate resolver, which runs the access probes again for each one.

import { accountTypeOf, DENY_MESSAGES } from '../auth/authorize';
import { normaliseDays, normaliseProjectKey } from '../rovo/inputs';

export interface KeyPage {
  status: number;
  keys: string[];
  nextPageToken?: string;
  last: boolean;
}

/** One page of POST /rest/api/3/search/jql as the signed-in user. */
export type SearchKeys = (jql: string, nextPageToken: string | undefined) => Promise<KeyPage>;

export type ListAnswer =
  | { kind: 'KEYS'; projectKey: string; days: number; keys: string[]; complete: boolean }
  | { kind: 'ERROR'; message: string };

/** The screen checks each key in its own resolver call, so this bounds the work, not the time per call. */
export const MAX_AUDIT_KEYS = 200;
export const LIST_BUDGET_MS = 15_000;

export function auditJql(projectKey: string, days: number): string {
  return `project = "${projectKey}" AND updated >= -${days}d ORDER BY created ASC`;
}

export async function listChangeKeys(
  payload: unknown,
  context: unknown,
  search: SearchKeys,
  now: () => number
): Promise<ListAnswer> {
  if (accountTypeOf(context) !== 'licensed') return { kind: 'ERROR', message: DENY_MESSAGES.NOT_LICENSED };
  const input = (payload ?? {}) as Record<string, unknown>;
  const projectKey = normaliseProjectKey(input.projectKey);
  if (!projectKey) return { kind: 'ERROR', message: 'Enter a project key such as CHG.' };
  const days = normaliseDays(input.days);
  const deadline = now() + LIST_BUDGET_MS;

  const keys: string[] = [];
  let token: string | undefined;
  for (;;) {
    const page = await search(auditJql(projectKey, days), token);
    if (page.status === 400 || page.status === 403 || page.status === 404) {
      return { kind: 'ERROR', message: `You can't view project ${projectKey} in Jira, or it does not exist.` };
    }
    if (page.status === 401) {
      return { kind: 'ERROR', message: 'ProofLine needs your permission to read Jira as you. Reload the page and allow access.' };
    }
    if (page.status !== 200) return { kind: 'ERROR', message: "Couldn't search Jira just now. Try again in a minute." };
    keys.push(...page.keys);
    token = page.nextPageToken;
    if (page.last || !token) return { kind: 'KEYS', projectKey, days, keys: keys.slice(0, MAX_AUDIT_KEYS), complete: keys.length <= MAX_AUDIT_KEYS };
    if (keys.length >= MAX_AUDIT_KEYS || now() >= deadline) {
      return { kind: 'KEYS', projectKey, days, keys: keys.slice(0, MAX_AUDIT_KEYS), complete: false };
    }
  }
}
