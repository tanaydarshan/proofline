// The Forge side of retrieval: one route per endpoint (blueprint 8.1). Only status codes and parsed bodies
// leave this file, and nothing is logged here.

import api, { route, type Route } from '@forge/api';
import { APPROVALS_PAGE, CHANGELOG_PAGE, type Identity, type JiraReader, type JiraResponse } from './read';

async function get(as: Identity, path: Route): Promise<JiraResponse> {
  const requester = as === 'APP' ? api.asApp() : api.asUser();
  const response = await requester.requestJira(path, { headers: { Accept: 'application/json' } });
  const body: unknown = response.ok ? await response.json() : null;
  return { status: response.status, body };
}

export const forgeReader: JiraReader = {
  issue: (issueKey, as) => get(as, route`/rest/api/3/issue/${issueKey}?fields=created,updated,status,project,issuetype`),
  updated: (issueKey, as) => get(as, route`/rest/api/3/issue/${issueKey}?fields=updated`),
  changelog: (issueId, startAt, as) =>
    get(as, route`/rest/api/3/issue/${issueId}/changelog?startAt=${startAt}&maxResults=${CHANGELOG_PAGE}`),
  approvals: (issueId, start, as) =>
    get(as, route`/rest/servicedeskapi/request/${issueId}/approval?start=${start}&limit=${APPROVALS_PAGE}`)
};

/** A project's id from its key, as the app. Site metadata only, never a request's evidence. */
export async function projectIdForKey(projectKey: string): Promise<string | null> {
  const response = await api.asApp().requestJira(route`/rest/api/3/project/${projectKey}`, {
    headers: { Accept: 'application/json' }
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { id?: unknown };
  return typeof body.id === 'string' ? body.id : null;
}
