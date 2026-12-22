// The audit's key search as the signed-in user (POST /rest/api/3/search/jql; the older /search is being removed).

import api, { route } from '@forge/api';
import type { KeyPage } from './listChangeKeys';

export async function searchKeysAsUser(jql: string, nextPageToken: string | undefined): Promise<KeyPage> {
  const response = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ jql, fields: ['key'], maxResults: 100, nextPageToken })
  });
  if (!response.ok) return { status: response.status, keys: [], last: true };
  const body = (await response.json()) as { issues?: { key?: unknown }[]; nextPageToken?: string; isLast?: boolean };
  const keys = (body.issues ?? []).flatMap((issue) => (typeof issue.key === 'string' ? [issue.key] : []));
  return { status: response.status, keys, nextPageToken: body.nextPageToken, last: body.isLast === true || !body.nextPageToken };
}
