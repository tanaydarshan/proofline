// Links the Rovo actions hand back. Keys are validated before they get here.

/** The https origin of a URL, or null if it is not an https URL. */
export function httpsOrigin(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch (error) {
    if (error instanceof TypeError) return null;
    throw error;
  }
  return url.protocol === 'https:' ? url.origin : null;
}

/** The work item in Jira. Its ProofLine panel shows the verdict and the evidence. */
export function issueLink(siteUrl: string, issueKey: string): string {
  return `${siteUrl}/browse/${encodeURIComponent(issueKey)}`;
}

export interface AppIds {
  appId: string;
  environmentId: string;
}

/** The ProofLine global page, optionally at a screen inside it, for example `/audit`. */
export function appPageLink(siteUrl: string, ids: AppIds, path = '', query: Record<string, string> = {}): string {
  const base = `${siteUrl}/jira/apps/${encodeURIComponent(ids.appId)}/${encodeURIComponent(ids.environmentId)}`;
  const search = new URLSearchParams(query).toString();
  return `${base}${path}${search ? `?${search}` : ''}`;
}
