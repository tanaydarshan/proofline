import { httpsOrigin } from './links';

export type SiteUrlSource = 'context' | 'jira-url' | 'server-info' | 'none';

export interface SiteUrl {
  url: string | null;
  source: SiteUrlSource;
}

type Bag = Record<string, unknown>;

function bag(value: unknown): Bag {
  return value !== null && typeof value === 'object' ? (value as Bag) : {};
}

/**
 * Finds the site URL for links. Tries, in order: a siteUrl in the invocation context,
 * the URL of the Jira page Rovo was opened from, then Jira's server info.
 * Which one works on a real site is part of probe D1; the source is logged.
 */
export async function resolveSiteUrl(
  payloadContext: unknown,
  invocationContext: unknown,
  fetchServerInfoBaseUrl: () => Promise<string | null>
): Promise<SiteUrl> {
  const fromContext = httpsOrigin(bag(payloadContext).siteUrl) ?? httpsOrigin(bag(invocationContext).siteUrl);
  if (fromContext) return { url: fromContext, source: 'context' };

  const fromJiraPage = httpsOrigin(bag(bag(payloadContext).jira).url);
  if (fromJiraPage) return { url: fromJiraPage, source: 'jira-url' };

  const fromServerInfo = httpsOrigin(await fetchServerInfoBaseUrl());
  if (fromServerInfo) return { url: fromServerInfo, source: 'server-info' };

  return { url: null, source: 'none' };
}
