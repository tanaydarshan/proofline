// Retrieval (blueprint 8.1): read one request's evidence completely, or say it did not. Owner: Hari; built by
// Tanay on 22 Dec. Reads use the app's identity. Only when the app is blocked (401, 403 or 404) does a read
// repeat as the signed-in user, who has just passed the access probes. Nothing here logs ids or names.

import type {
  ApprovalCycle,
  Completeness,
  Decision,
  EpochMs,
  FailureKind,
  IssueFields,
  PageFailure,
  RawChangelogItem,
  RetrievalReport,
  SourceName,
  SourceRetrieval
} from '@proofline/engine';

export type Identity = 'APP' | 'USER';

export interface JiraResponse {
  status: number;
  /** Parsed JSON when the status is 2xx, otherwise null. */
  body: unknown;
}

/** One method per endpoint, so each URL is built with Forge's route template (src/retrieval/jira.ts). */
export interface JiraReader {
  /** GET /rest/api/3/issue/{key}?fields=created,updated,status,project,issuetype */
  issue(issueKey: string, as: Identity): Promise<JiraResponse>;
  /** GET /rest/api/3/issue/{key}?fields=updated */
  updated(issueKey: string, as: Identity): Promise<JiraResponse>;
  /** GET /rest/api/3/issue/{issueId}/changelog?startAt=&maxResults=100 */
  changelog(issueId: string, startAt: number, as: Identity): Promise<JiraResponse>;
  /** GET /rest/servicedeskapi/request/{issueId}/approval?start=&limit=50 */
  approvals(issueId: string, start: number, as: Identity): Promise<JiraResponse>;
}

export interface ReadOptions {
  now(): EpochMs;
  /** After this, unread pages are reported as BUDGET failures: PARTIAL, never a guess. */
  deadlineMs: EpochMs;
  /** Approvals are read only when an approval rule could apply (plan U3). */
  needApprovals(issue: IssueFields, changelog: RawChangelogItem[]): boolean;
}

export interface Evidence {
  issue: IssueFields;
  /** Jira's status category key ("new", "indeterminate", "done"), for pre-flight. */
  statusCategory: string | null;
  changelog: RawChangelogItem[];
  approvals: ApprovalCycle[];
  report: RetrievalReport;
}

export const CHANGELOG_PAGE = 100;
export const MAX_CHANGELOG_PAGES = 20;
export const APPROVALS_PAGE = 50;
export const MAX_APPROVAL_PAGES = 20;

type Bag = Record<string, unknown>;

const bag = (value: unknown): Bag | null => (value !== null && typeof value === 'object' ? (value as Bag) : null);
const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const id = (value: unknown): string | null => {
  if (typeof value === 'string' && value !== '') return value;
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : null;
};
const millis = (value: unknown): number | null => {
  const epoch = bag(value)?.epochMillis;
  return typeof epoch === 'number' && Number.isFinite(epoch) ? epoch : null;
};

const blocked = (status: number) => status === 401 || status === 403 || status === 404;

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : 'non-error';
}

/** Tries the app, then the user if the app is blocked. Records each failure, never throws. */
class Caller {
  identity: Identity = 'APP';
  usedUser = false;

  async call(
    source: SourceName,
    page: number,
    failures: PageFailure[],
    request: (as: Identity) => Promise<JiraResponse>
  ): Promise<JiraResponse | null> {
    for (;;) {
      let response: JiraResponse;
      try {
        response = await request(this.identity);
      } catch (error) {
        console.warn(`ProofLine: Jira read failed (${source}, ${errorName(error)})`);
        failures.push({ source, page, status: null, kind: 'NETWORK' });
        return null;
      }
      if (response.status >= 200 && response.status < 300) return response;
      if (this.identity === 'APP' && blocked(response.status)) {
        failures.push({ source, page, status: response.status, kind: 'APP_ACCESS_BLOCKED' });
        this.identity = 'USER';
        this.usedUser = true;
        continue;
      }
      failures.push({ source, page, status: response.status, kind: 'HTTP' });
      return null;
    }
  }
}

function source(
  name: SourceName,
  completeness: Completeness,
  pagesRead: number,
  items: number,
  failures: PageFailure[]
): SourceRetrieval {
  return { source: name, completeness, pagesRead, items, failures };
}

/** COMPLETE only if the last page was read and nothing failed after falling back. */
function completenessOf(lastRead: boolean, pagesRead: number, failures: PageFailure[]): Completeness {
  const hard = failures.some((failure) => failure.kind !== 'APP_ACCESS_BLOCKED');
  if (lastRead && !hard) return 'COMPLETE';
  return pagesRead > 0 ? 'PARTIAL' : 'FAILED';
}

export function parseIssue(body: unknown): { issue: IssueFields; statusCategory: string | null } | null {
  const root = bag(body);
  const fields = bag(root?.fields);
  const issueId = id(root?.id);
  const issueKey = text(root?.key);
  if (!root || !fields || !issueId || !issueKey) return null;
  const status = bag(fields.status);
  return {
    issue: {
      issueId,
      issueKey,
      createdRaw: text(fields.created),
      updatedRaw: text(fields.updated),
      statusId: id(status?.id),
      projectId: id(bag(fields.project)?.id),
      issueTypeId: id(bag(fields.issuetype)?.id)
    },
    statusCategory: text(bag(status?.statusCategory)?.key)
  };
}

/** One page of changelog histories, flattened to items. null if the shape is not what Jira documents. */
export function parseChangelogPage(body: unknown): { items: RawChangelogItem[]; histories: number; last: boolean; total: number | null } | null {
  const root = bag(body);
  if (!root || !Array.isArray(root.values)) return null;
  const items: RawChangelogItem[] = [];
  for (const history of root.values) {
    const entry = bag(history);
    const historyId = id(entry?.id);
    if (!entry || !historyId || !Array.isArray(entry.items)) return null;
    const authorAccountType = text(bag(entry.author)?.accountType);
    entry.items.forEach((raw, itemIndex) => {
      const item = bag(raw);
      if (!item) return;
      items.push({
        historyId,
        itemIndex,
        createdRaw: text(entry.created),
        field: text(item.fieldId) ?? text(item.field) ?? '',
        fromId: text(item.from),
        toId: text(item.to),
        fromLabel: text(item.fromString),
        toLabel: text(item.toString),
        authorAccountType
      });
    });
  }
  const total = typeof root.total === 'number' ? root.total : null;
  const startAt = typeof root.startAt === 'number' ? root.startAt : 0;
  const last = root.isLast === true || (root.isLast === undefined && total !== null && startAt + root.values.length >= total);
  return { items, histories: root.values.length, last, total };
}

const DECISIONS: Record<string, Decision> = { approved: 'APPROVED', declined: 'DECLINED', pending: 'PENDING' };

/** One page of JSM approvals. Who approved is not kept: only each decision. */
export function parseApprovalsPage(body: unknown): { cycles: ApprovalCycle[]; last: boolean } | null {
  const root = bag(body);
  if (!root || !Array.isArray(root.values)) return null;
  const cycles: ApprovalCycle[] = [];
  for (const raw of root.values) {
    const value = bag(raw);
    const approvalId = id(value?.id);
    const name = text(value?.name);
    if (!value || !approvalId || name === null) return null;
    const approvers = Array.isArray(value.approvers) ? value.approvers : [];
    cycles.push({
      approvalId,
      name,
      decision: DECISIONS[text(value.finalDecision) ?? ''] ?? 'UNKNOWN',
      createdMs: millis(value.createdDate),
      completedMs: millis(value.completedDate),
      approvers: approvers.map((approver) => ({
        accountId: null,
        decision: DECISIONS[text(bag(approver)?.approverDecision) ?? ''] ?? 'UNKNOWN'
      })),
      evidenceId: `approval:${approvalId}`
    });
  }
  return { cycles, last: root.isLastPage === true };
}

function budgetFailure(name: SourceName, page: number): PageFailure {
  const kind: FailureKind = 'BUDGET';
  return { source: name, page, status: null, kind };
}

async function readChangelog(issueId: string, reader: JiraReader, caller: Caller, options: ReadOptions) {
  const failures: PageFailure[] = [];
  const items: RawChangelogItem[] = [];
  let pagesRead = 0;
  let startAt = 0;
  let last = false;
  for (let page = 0; page < MAX_CHANGELOG_PAGES && !last; page += 1) {
    if (options.now() >= options.deadlineMs) {
      failures.push(budgetFailure('CHANGELOG', page));
      break;
    }
    const response = await caller.call('CHANGELOG', page, failures, (as) => reader.changelog(issueId, startAt, as));
    if (!response) break;
    const parsed = parseChangelogPage(response.body);
    if (!parsed) {
      failures.push({ source: 'CHANGELOG', page, status: response.status, kind: 'SCHEMA' });
      break;
    }
    items.push(...parsed.items);
    pagesRead += 1;
    startAt += parsed.histories;
    last = parsed.last || parsed.histories === 0;
  }
  if (!last && !failures.some((failure) => failure.kind !== 'APP_ACCESS_BLOCKED')) {
    failures.push(budgetFailure('CHANGELOG', pagesRead));
  }
  return { items, report: source('CHANGELOG', completenessOf(last, pagesRead, failures), pagesRead, items.length, failures) };
}

async function readApprovals(issueId: string, reader: JiraReader, caller: Caller, options: ReadOptions) {
  const failures: PageFailure[] = [];
  const cycles: ApprovalCycle[] = [];
  let pagesRead = 0;
  let start = 0;
  let last = false;
  for (let page = 0; page < MAX_APPROVAL_PAGES && !last; page += 1) {
    if (options.now() >= options.deadlineMs) {
      failures.push(budgetFailure('APPROVALS', page));
      break;
    }
    const response = await caller.call('APPROVALS', page, failures, (as) => reader.approvals(issueId, start, as));
    if (!response) break;
    const parsed = parseApprovalsPage(response.body);
    if (!parsed) {
      failures.push({ source: 'APPROVALS', page, status: response.status, kind: 'SCHEMA' });
      break;
    }
    cycles.push(...parsed.cycles);
    pagesRead += 1;
    start += parsed.cycles.length;
    last = parsed.last || parsed.cycles.length === 0;
  }
  if (!last && !failures.some((failure) => failure.kind !== 'APP_ACCESS_BLOCKED')) {
    failures.push(budgetFailure('APPROVALS', pagesRead));
  }
  return { cycles, report: source('APPROVALS', completenessOf(last, pagesRead, failures), pagesRead, cycles.length, failures) };
}

/** Reads everything the engine needs for one request. null if the request itself could not be read. */
export async function readEvidence(issueKey: string, reader: JiraReader, options: ReadOptions): Promise<Evidence | null> {
  const startedAtMs = options.now();

  const issueCaller = new Caller();
  const issueFailures: PageFailure[] = [];
  const issueResponse = await issueCaller.call('ISSUE', 0, issueFailures, (as) => reader.issue(issueKey, as));
  const parsed = issueResponse ? parseIssue(issueResponse.body) : null;
  if (!parsed) return null;
  const { issue, statusCategory } = parsed;

  // Each source starts as the app again: being blocked on one does not mean being blocked on all.
  const changelogCaller = new Caller();
  const changelog = await readChangelog(issue.issueId, reader, changelogCaller, options);

  const approvalsCaller = new Caller();
  const approvals = options.needApprovals(issue, changelog.items)
    ? await readApprovals(issue.issueId, reader, approvalsCaller, options)
    : { cycles: [], report: source('APPROVALS', 'COMPLETE', 0, 0, []) };

  // Stability: "updated" again, with the identity that read the issue.
  let updatedAtEndRaw: string | null = null;
  try {
    const again = await reader.updated(issueKey, issueCaller.identity);
    if (again.status >= 200 && again.status < 300) updatedAtEndRaw = text(bag(bag(again.body)?.fields)?.updated);
  } catch (error) {
    console.warn(`ProofLine: stability re-read failed (${errorName(error)})`);
  }

  const usedUser = issueCaller.usedUser || changelogCaller.usedUser || approvalsCaller.usedUser;
  return {
    issue,
    statusCategory,
    changelog: changelog.items,
    approvals: approvals.cycles,
    report: {
      issueId: issue.issueId,
      identity: usedUser ? 'USER' : 'APP',
      startedAtMs,
      finishedAtMs: options.now(),
      updatedAtStartRaw: issue.updatedRaw,
      updatedAtEndRaw,
      stable: issue.updatedRaw !== null && updatedAtEndRaw !== null && issue.updatedRaw === updatedAtEndRaw,
      issue: source('ISSUE', 'COMPLETE', 1, 1, issueFailures),
      approvals: approvals.report,
      changelog: changelog.report
    }
  };
}
