// The only file in src/policy that calls Jira. Every read runs as the signed-in user, so the
// pickers and the recommendations show only projects that user can browse (scope read:jira-work).

import api, { route } from '@forge/api';
import type { JsonResponse, SiteReads } from './siteMetadata';

const PAGE_SIZE = 50;

async function asJson(response: { status: number; ok: boolean; json(): Promise<unknown> }): Promise<JsonResponse> {
  if (!response.ok) return { status: response.status, body: null };
  return { status: response.status, body: await response.json() };
}

export const userSiteReads: SiteReads = {
  async searchProjects(startAt) {
    const response = await api
      .asUser()
      .requestJira(route`/rest/api/3/project/search?startAt=${startAt}&maxResults=${PAGE_SIZE}&orderBy=key`, {
        headers: { Accept: 'application/json' }
      });
    return asJson(response);
  },
  async projectStatuses(projectId) {
    const response = await api
      .asUser()
      .requestJira(route`/rest/api/3/project/${projectId}/statuses`, { headers: { Accept: 'application/json' } });
    return asJson(response);
  },
  now: () => Date.now()
};

/**
 * Only Jira administrators publish policies, because a policy decides every verdict.
 * Fails closed: any error or unexpected answer means "no".
 * Check on the first deploy that read:jira-work is enough for /mypermissions.
 */
export async function userIsJiraAdmin(): Promise<boolean> {
  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    console.warn(`ProofLine: permission check returned HTTP ${response.status}`);
    return false;
  }
  const body = (await response.json()) as { permissions?: { ADMINISTER?: { havePermission?: unknown } } };
  return body.permissions?.ADMINISTER?.havePermission === true;
}
