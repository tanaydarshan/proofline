// Rovo action `find-change-exceptions`: many work items in one project.
// Tier today: counts what the asking user can see and links to the Audit screen.
// Next tier (plan U6): read stored results, check up to 5 unchecked items, list the exceptions.
import { normaliseDays, normaliseProjectKey } from './inputs';
import { appPageLink } from './links';
import { describeError, logProbe, probeRecord } from './probe';
import { forgeDeps, type RovoDeps } from './jira';
import { resolveSiteUrl } from './site';

export type ExceptionsStatus = 'INVALID_INPUT' | 'NOT_VISIBLE' | 'NEEDS_ACCESS' | 'COUNTED' | 'LINK_ONLY' | 'JIRA_UNAVAILABLE';

export interface ExceptionsResult {
  status: ExceptionsStatus;
  message: string;
  projectKey?: string;
  days?: number;
  visibleWorkItems?: number;
  countComplete?: boolean;
  links?: { audit?: string };
}

/** Time the action may spend searching, well inside the function limit. */
export const SEARCH_BUDGET_MS = 15_000;

type Bag = Record<string, unknown>;

export function exceptionsJql(projectKey: string, days: number): string {
  return `project = "${projectKey}" AND updated >= -${days}d ORDER BY updated DESC`;
}

export async function findChangeExceptions(payload: unknown, context: unknown, deps: RovoDeps): Promise<ExceptionsResult> {
  const input = (payload ?? {}) as Bag;
  const probe = probeRecord('find-change-exceptions', payload, context);
  try {
    const projectKey = normaliseProjectKey(input.projectKey);
    if (!projectKey) {
      return {
        status: 'INVALID_INPUT',
        message: 'That is not a Jira project key. Ask again with a key like CHG.'
      };
    }
    const days = normaliseDays(input.days);

    let search: { status: number; count: number; complete: boolean } | null = null;
    try {
      search = await deps.countIssuesAsUser(exceptionsJql(projectKey, days), deps.now() + SEARCH_BUDGET_MS);
      probe.asUserStatus = search.status;
    } catch (error) {
      probe.asUserError = describeError(error);
    }

    // Jira answers 400 to JQL naming a project that does not exist or that this user cannot see.
    if (search && (search.status === 400 || search.status === 403 || search.status === 404)) {
      return {
        status: 'NOT_VISIBLE',
        message: `You can't view project ${projectKey} in Jira, or it does not exist.`,
        projectKey
      };
    }

    const site = await resolveSiteUrl(input.context, context, deps.fetchServerInfoBaseUrl);
    probe.siteUrlSource = site.source;
    const ids = deps.appIds();
    const audit =
      site.url && ids ? appPageLink(site.url, ids, '/audit', { project: projectKey, days: String(days) }) : undefined;
    const links = audit ? { audit } : undefined;
    const auditPointer = audit
      ? `open ProofLine's Audit screen: ${audit}`
      : 'open ProofLine from the Apps menu in Jira and go to the Audit screen.';
    const period = days === 1 ? 'the last day' : `the last ${days} days`;

    if (search && search.status === 401) {
      return {
        status: 'NEEDS_ACCESS',
        message:
          'ProofLine needs your permission to read Jira as you. Open ProofLine once from the Apps menu in Jira, allow access, then ask again.',
        projectKey,
        days,
        links
      };
    }

    if (search && search.status === 200) {
      const amount = search.complete ? `${search.count}` : `at least ${search.count}`;
      const noun = search.count === 1 && search.complete ? 'work item' : 'work items';
      return {
        status: 'COUNTED',
        message: `You can see ${amount} ${noun} in ${projectKey} updated in ${period}. To check them all and list the exceptions, ${auditPointer}`,
        projectKey,
        days,
        visibleWorkItems: search.count,
        countComplete: search.complete,
        links
      };
    }

    if (search) {
      return {
        status: 'JIRA_UNAVAILABLE',
        message: `ProofLine could not search Jira just now. Try again in a minute, or ${auditPointer}`,
        projectKey,
        days,
        links
      };
    }

    return {
      status: 'LINK_ONLY',
      message: `To check the work items in ${projectKey} updated in ${period} and list the exceptions, ${auditPointer}`,
      projectKey,
      days,
      links
    };
  } finally {
    logProbe(probe);
  }
}

export const rovoExceptions = (payload: unknown, context: unknown): Promise<ExceptionsResult> =>
  findChangeExceptions(payload, context, forgeDeps());
