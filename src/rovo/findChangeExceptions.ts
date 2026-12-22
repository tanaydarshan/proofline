// Rovo action `find-change-exceptions`: many work items in one project (plan U6).
// It lists the work items the asking user can see with their own JQL search, reads ProofLine's stored results
// first, checks at most 5 unchecked ones within the time budget (probes as the asking user first), and lists
// the exceptions with their reasons. If it runs out of time it says so and points to the Audit screen.
import { reasonText } from '@proofline/engine';
import { authorizeRovo } from '../auth/authorize';
import { merge, type StoredResult } from '../storage/results';
import { normaliseDays, normaliseProjectKey } from './inputs';
import { appPageLink } from './links';
import { describeError, logProbe, probeRecord } from './probe';
import { forgeDeps, type KeySearch, type RovoDeps, type VisibleIssue } from './jira';
import { resolveSiteUrl } from './site';

export type ExceptionsStatus =
  | 'INVALID_INPUT'
  | 'NOT_VISIBLE'
  | 'NEEDS_ACCESS'
  | 'EXCEPTIONS'
  | 'COUNTED'
  | 'LINK_ONLY'
  | 'JIRA_UNAVAILABLE';

export interface ExceptionItem {
  issueKey: string;
  reason: string;
  movedByApp: boolean;
}

export interface ExceptionsResult {
  status: ExceptionsStatus;
  message: string;
  projectKey?: string;
  days?: number;
  visibleWorkItems?: number;
  countComplete?: boolean;
  /** Work items with a result, out of visibleWorkItems. */
  checked?: number;
  counts?: { nonCompliant: number; compliant: number; inconclusive: number; notJudged: number };
  /** Up to MAX_LISTED, newest first. */
  exceptions?: ExceptionItem[];
  links?: { audit?: string };
}

/** At most this many unchecked work items are checked live, inside CHECK_BUDGET_MS (plan U6). */
export const MAX_LIVE_CHECKS = 5;
export const CHECK_BUDGET_MS = 12_000;
export const MAX_READ = 200;
export const MAX_LISTED = 10;

const asError = (error: unknown) => (error instanceof Error ? error.name : 'non-error');

/** A stored result counts if it was made after the work item last changed. */
function current(stored: StoredResult | null, issue: VisibleIssue): stored is StoredResult {
  return stored !== null && (issue.updatedMs === null || stored.checkedAtMs >= issue.updatedMs);
}

async function readStored(deps: RovoDeps, issues: VisibleIssue[]): Promise<(StoredResult | null)[]> {
  const found: (StoredResult | null)[] = [];
  for (let start = 0; start < issues.length; start += 20) {
    const batch = issues.slice(start, start + 20).map((issue) =>
      deps.readStoredResult(issue.id).catch((error: unknown) => {
        console.warn(`[proofline] stored result unreadable (${asError(error)})`);
        return null;
      })
    );
    found.push(...(await Promise.all(batch)));
  }
  return found;
}

/** One live check, exactly as the Investigate screen does it: probes as the asking user, then the pipeline. */
async function checkLive(deps: RovoDeps, context: unknown, issueKey: string): Promise<StoredResult | 'NOTHING' | null> {
  try {
    const needsApprovals = await deps.pipeline.needsApprovals(issueKey);
    const access = await authorizeRovo(context, issueKey, deps.probes, { needsApprovals });
    if (!access.granted) return null;
    const result = await deps.pipeline.run(issueKey);
    if (!result) return null;
    return result.mode === 'RECORD' ? merge(null, result) : 'NOTHING';
  } catch (error) {
    console.warn(`[proofline] live check failed (${asError(error)})`);
    return null;
  }
}

function exceptionOf(issueKey: string, stored: StoredResult): ExceptionItem {
  const row = stored.rows.find((candidate) => candidate.verdict === 'NON_COMPLIANT');
  return {
    issueKey,
    reason: row ? reasonText(row.reason) : 'Did not follow its policy.',
    movedByApp: row?.gateActorType === 'APP'
  };
}

export function exceptionsMessage(
  projectKey: string,
  period: string,
  total: string,
  checked: number,
  visible: number,
  counts: NonNullable<ExceptionsResult['counts']>,
  exceptions: ExceptionItem[],
  auditPointer: string
): string {
  const parts = [
    `In ${projectKey}, you can see ${total} work item${visible === 1 ? '' : 's'} updated in ${period}.`,
    `ProofLine has results for ${checked}: ${counts.nonCompliant} not compliant, ${counts.compliant} compliant, ${counts.inconclusive} inconclusive, and ${counts.notJudged} not covered by a policy or not started.`
  ];
  if (exceptions.length > 0) {
    const listed = exceptions
      .map((item) => `${item.issueKey}: ${item.reason}${item.movedByApp ? ' (moved by an app, automation or agent)' : ''}`)
      .join(' ');
    const more = counts.nonCompliant > exceptions.length ? ` And ${counts.nonCompliant - exceptions.length} more.` : '';
    parts.push(`Not compliant: ${listed}${more}`);
  } else {
    parts.push('None of them went live before approval.');
  }
  parts.push(
    checked < visible
      ? `Checked ${checked} of ${visible}. To check the rest, ${auditPointer}`
      : `For the evidence behind each result, ${auditPointer}`
  );
  return parts.join(' ');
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

    let search: KeySearch | null = null;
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

    if (search && search.status === 200 && search.issues && search.issues.length > 0) {
      const visible = search.issues.slice(0, MAX_READ);
      const stored = await readStored(deps, visible);
      const results = new Map<string, StoredResult | 'NOTHING'>();
      visible.forEach((issue, index) => {
        const found = stored[index] ?? null;
        if (current(found, issue)) results.set(issue.key, found);
      });

      const unchecked = visible.filter((issue) => !results.has(issue.key)).slice(0, MAX_LIVE_CHECKS);
      const deadline = deps.now() + CHECK_BUDGET_MS;
      let liveChecks = 0;
      for (const issue of unchecked) {
        if (deps.now() >= deadline) break;
        const live = await checkLive(deps, context, issue.key);
        liveChecks += 1;
        if (live) results.set(issue.key, live);
      }
      probe.liveChecks = liveChecks;

      const counts = { nonCompliant: 0, compliant: 0, inconclusive: 0, notJudged: 0 };
      const exceptions: ExceptionItem[] = [];
      for (const issue of visible) {
        const result = results.get(issue.key);
        if (!result) continue;
        const headline = result === 'NOTHING' ? 'NOT_APPLICABLE' : result.headline;
        if (headline === 'NON_COMPLIANT' && result !== 'NOTHING') {
          counts.nonCompliant += 1;
          if (exceptions.length < MAX_LISTED) exceptions.push(exceptionOf(issue.key, result));
        } else if (headline === 'COMPLIANT') counts.compliant += 1;
        else if (headline === 'INCONCLUSIVE') counts.inconclusive += 1;
        else counts.notJudged += 1;
      }
      const amount = search.complete ? `${search.count}` : `at least ${search.count}`;
      return {
        status: 'EXCEPTIONS',
        message: exceptionsMessage(projectKey, period, amount, results.size, search.count, counts, exceptions, auditPointer),
        projectKey,
        days,
        visibleWorkItems: search.count,
        countComplete: search.complete,
        checked: results.size,
        counts,
        exceptions,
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
