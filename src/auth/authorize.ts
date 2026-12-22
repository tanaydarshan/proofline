// Authorization (blueprint 9.1 and 9.2, plan U3). Owner: Laiba. Drafted overnight for her review.
// ProofLine shows a result only if Jira lets the signed-in person see the request, and its approvals
// when a rule needs them. Access is decided only here, before any evidence is read.

export const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d{1,9}$/;

export type DenyReason = 'NOT_LICENSED' | 'BAD_KEY' | 'ISSUE_HIDDEN' | 'APPROVALS_HIDDEN' | 'UNVERIFIED';

/** The fail-closed matrix (blueprint 9.2). No data is ever returned with these. */
export const DENY_MESSAGES: Record<DenyReason, string> = {
  NOT_LICENSED: 'ProofLine is available to licensed Jira users.',
  BAD_KEY: 'Enter a work item key such as CHG-123.',
  ISSUE_HIDDEN: "You can't view this request in Jira.",
  APPROVALS_HIDDEN: "You can't view approvals on this request, or it is not a service request.",
  UNVERIFIED: "Couldn't verify access. Try again."
};

export type Access = { granted: true } | { granted: false; reason: DenyReason; message: string };

/** Each probe returns Jira's HTTP status, called as the signed-in user. It may throw. */
export interface ProbeCalls {
  /** GET /rest/api/3/issue/{key}?fields=summary */
  issueStatus(issueKey: string): Promise<number>;
  /** GET /rest/servicedeskapi/request/{key}/approval?limit=1 */
  approvalsStatus(issueKey: string): Promise<number>;
}

export interface ProbeOptions {
  /**
   * Plan U3: the approvals probe runs only when an in-scope rule needs approvals.
   * Default true, so a caller that does not know yet fails closed.
   */
  needsApprovals?: boolean;
}

function deny(reason: DenyReason): Access {
  return { granted: false, reason, message: DENY_MESSAGES[reason] };
}

/** 401, 403 and 404 mean "this person cannot see it". 429, 5xx and anything else mean "could not tell". */
function classify(status: number, hidden: DenyReason): Access | null {
  if (status === 200) return null;
  if (status === 401 || status === 403 || status === 404) return deny(hidden);
  return deny('UNVERIFIED');
}

async function probe(call: () => Promise<number>, hidden: DenyReason): Promise<Access | null> {
  try {
    return classify(await call(), hidden);
  } catch (error) {
    console.warn(`ProofLine: access probe failed (${error instanceof Error ? error.name : 'non-error'})`);
    return deny('UNVERIFIED');
  }
}

/** The one rule: both probes return 200 (only the issue probe when no rule needs approvals). */
export async function probeVisibility(issueKey: string, calls: ProbeCalls, options: ProbeOptions = {}): Promise<Access> {
  if (!ISSUE_KEY.test(issueKey)) return deny('BAD_KEY');
  const issue = await probe(() => calls.issueStatus(issueKey), 'ISSUE_HIDDEN');
  if (issue) return issue;
  if (options.needsApprovals !== false) {
    const approvals = await probe(() => calls.approvalsStatus(issueKey), 'APPROVALS_HIDDEN');
    if (approvals) return approvals;
  }
  return { granted: true };
}

/** The resolver context's accountType. Read only to learn whether a licensed identity exists. */
export function accountTypeOf(context: unknown): string | null {
  if (context === null || typeof context !== 'object') return null;
  const value = (context as Record<string, unknown>).accountType;
  return typeof value === 'string' ? value : null;
}

/** True when a Rovo invocation names the person asking (context.principal). Never returns the id itself. */
export function hasAskingUser(context: unknown): boolean {
  if (context === null || typeof context !== 'object') return false;
  const principal = (context as Record<string, unknown>).principal;
  if (principal === null || typeof principal !== 'object') return false;
  const accountId = (principal as Record<string, unknown>).accountId;
  return typeof accountId === 'string' && accountId.length > 0;
}

/**
 * Rovo actions: the same probes, as the person asking. Probes D1 and D2 passed on 22 Dec 2026: the action
 * receives the asking user (context.principal) and asUser() works inside it. Without an asking user nothing
 * can be verified, so it fails closed.
 */
export async function authorizeRovo(
  context: unknown,
  issueKey: string,
  calls: ProbeCalls,
  options: ProbeOptions = {}
): Promise<Access> {
  if (!hasAskingUser(context)) return deny('UNVERIFIED');
  return probeVisibility(issueKey, calls, options);
}

/** Custom UI: a licensed user, a well-formed key, then the probes. */
export async function authorizeUi(
  context: unknown,
  issueKey: unknown,
  calls: ProbeCalls,
  options: ProbeOptions = {}
): Promise<Access> {
  if (accountTypeOf(context) !== 'licensed') return deny('NOT_LICENSED');
  if (typeof issueKey !== 'string') return deny('BAD_KEY');
  return probeVisibility(issueKey.trim().toUpperCase(), calls, options);
}
