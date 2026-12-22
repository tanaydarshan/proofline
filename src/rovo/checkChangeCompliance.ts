// Rovo action `check-change-compliance`: one work item.
// Summary tier (plan U6): probes D1 and D2 passed on 22 Dec 2026, so after Laiba's probes pass as the asking
// user, the verdict (or pre-flight answer) and one "why" sentence come back with the link. When the pipeline
// has no result, or the probes cannot be passed, the answer stays a link and says nothing more.
import type { ReasonCode, Verdict } from '@proofline/engine';
import { authorizeRovo } from '../auth/authorize';
import { normaliseIssueKey } from './inputs';
import { appPageLink, issueLink } from './links';
import { describeError, logProbe, probeRecord } from './probe';
import { forgeDeps, type RovoDeps } from './jira';
import { resolveSiteUrl } from './site';
import { summarise, summaryMessage } from './summary';

export type CheckStatus =
  | 'INVALID_INPUT'
  | 'NOT_VISIBLE'
  | 'NEEDS_ACCESS'
  | 'LINK_ONLY'
  | 'VERDICT'
  | 'PREFLIGHT'
  | 'JIRA_UNAVAILABLE';

export interface CheckResult {
  status: CheckStatus;
  message: string;
  issueKey?: string;
  currentStatus?: string;
  /** VERDICT and PREFLIGHT only: "Not compliant", "Ready to start", ... */
  headline?: string;
  /** VERDICT only. Pre-flight never carries a verdict. */
  verdict?: Verdict;
  reason?: ReasonCode;
  why?: string;
  links?: { issue?: string; proofline?: string };
}

export const NOT_VISIBLE_MESSAGE = "You can't view this request in Jira.";

type Bag = Record<string, unknown>;

export async function checkChangeCompliance(payload: unknown, context: unknown, deps: RovoDeps): Promise<CheckResult> {
  const input = (payload ?? {}) as Bag;
  const probe = probeRecord('check-change-compliance', payload, context);
  try {
    const issueKey = normaliseIssueKey(input.issueKey);
    if (!issueKey) {
      return {
        status: 'INVALID_INPUT',
        message: 'That is not a Jira work item key. Ask again with a key like CHG-123.'
      };
    }

    // Visibility first: nothing about the work item is said before Jira confirms this user can see it.
    let visibility: { status: number; statusName?: string } | null = null;
    try {
      visibility = await deps.readIssueAsUser(issueKey);
      probe.asUserStatus = visibility.status;
    } catch (error) {
      probe.asUserError = describeError(error);
    }

    if (visibility && (visibility.status === 403 || visibility.status === 404)) {
      return { status: 'NOT_VISIBLE', message: NOT_VISIBLE_MESSAGE, issueKey };
    }

    const site = await resolveSiteUrl(input.context, context, deps.fetchServerInfoBaseUrl);
    probe.siteUrlSource = site.source;
    const ids = deps.appIds();
    const links = site.url
      ? {
          issue: issueLink(site.url, issueKey),
          proofline: ids ? appPageLink(site.url, ids, `/investigate/${encodeURIComponent(issueKey)}`) : undefined
        }
      : undefined;

    if (visibility && visibility.status === 401) {
      return {
        status: 'NEEDS_ACCESS',
        message:
          'ProofLine needs your permission to read Jira as you. Open ProofLine once from the Apps menu in Jira, allow access, then ask again.',
        issueKey,
        links: links?.proofline ? { proofline: links.proofline } : undefined
      };
    }

    if (visibility && visibility.status !== 200) {
      return {
        status: 'JIRA_UNAVAILABLE',
        message: 'ProofLine could not read this work item from Jira just now. Try again in a minute.',
        issueKey,
        links
      };
    }

    // Summary tier: only when Jira confirmed this user can see the work item, and only after the probes pass.
    if (visibility?.status === 200) {
      try {
        const needsApprovals = await deps.pipeline.needsApprovals(issueKey);
        const access = await authorizeRovo(context, issueKey, deps.probes, { needsApprovals });
        probe.access = access.granted ? 'GRANTED' : access.reason;
        if (!access.granted && access.reason === 'ISSUE_HIDDEN') {
          return { status: 'NOT_VISIBLE', message: NOT_VISIBLE_MESSAGE, issueKey };
        }
        const result = access.granted ? await deps.pipeline.run(issueKey) : null;
        if (result) {
          const summary = summarise(result);
          probe.tier = summary.status;
          return {
            status: summary.status,
            message: summaryMessage(issueKey, summary, links?.proofline),
            issueKey,
            currentStatus: visibility.statusName,
            headline: summary.headline,
            verdict: summary.verdict,
            reason: summary.reason ?? undefined,
            why: summary.why,
            links
          };
        }
      } catch (error) {
        console.warn(`[proofline] summary unavailable, answering with a link: ${error instanceof Error ? error.name : 'unknown error'}`);
      }
    }

    probe.tier = 'LINK_ONLY';
    const where = links?.issue ? `: ${links.issue}` : '.';
    return {
      status: 'LINK_ONLY',
      message: `ProofLine shows the verdict for ${issueKey}, with links to the Jira records behind it, in the ProofLine panel on the work item. Open ${issueKey} and expand the ProofLine panel${where}`,
      issueKey,
      currentStatus: visibility?.statusName,
      links
    };
  } finally {
    logProbe(probe);
  }
}

export const rovoAction = (payload: unknown, context: unknown): Promise<CheckResult> =>
  checkChangeCompliance(payload, context, forgeDeps());
