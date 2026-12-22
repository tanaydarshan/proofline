// An in-memory Jira for tests: answers the four retrieval endpoints in Jira's documented shapes.
// Used only by *.test.ts files.

import type { Identity, JiraReader, JiraResponse } from './read';

export interface FakeHistory {
  id: string;
  created: string;
  accountType: string;
  items: { fieldId: string; from: string | null; to: string | null }[];
}

export interface FakeApproval {
  id: string;
  name: string;
  finalDecision: string;
  createdMs: number;
  completedMs: number | null;
}

export interface FakeIssue {
  id: string;
  key: string;
  created: string;
  updated: string;
  statusId: string;
  statusCategory: string;
  projectId: string;
  issueTypeId: string;
  histories: FakeHistory[];
  approvals: FakeApproval[];
}

export interface FakeOptions {
  /** Status codes returned to the app for each endpoint; the user always gets 200 unless userStatus says so. */
  appStatus?: Partial<Record<'issue' | 'changelog' | 'approvals', number>>;
  userStatus?: Partial<Record<'issue' | 'changelog' | 'approvals', number>>;
  changelogPageSize?: number;
  approvalsPageSize?: number;
  /** "updated" returned by the stability re-read. */
  updatedAfter?: string;
  /** Fails this changelog page (0-based) with this status. */
  failChangelogPage?: { page: number; status: number };
}

export class FakeJira implements JiraReader {
  readonly calls: string[] = [];

  constructor(
    private readonly issueData: FakeIssue,
    private readonly options: FakeOptions = {}
  ) {}

  private statusFor(endpoint: 'issue' | 'changelog' | 'approvals', as: Identity): number {
    const table = as === 'APP' ? this.options.appStatus : this.options.userStatus;
    return table?.[endpoint] ?? 200;
  }

  async issue(issueKey: string, as: Identity): Promise<JiraResponse> {
    this.calls.push(`issue:${as}`);
    const status = this.statusFor('issue', as);
    if (status !== 200 || issueKey !== this.issueData.key) return { status: status === 200 ? 404 : status, body: null };
    const issue = this.issueData;
    return {
      status,
      body: {
        id: issue.id,
        key: issue.key,
        fields: {
          created: issue.created,
          updated: issue.updated,
          status: { id: issue.statusId, statusCategory: { key: issue.statusCategory } },
          project: { id: issue.projectId },
          issuetype: { id: issue.issueTypeId }
        }
      }
    };
  }

  async updated(_issueKey: string, as: Identity): Promise<JiraResponse> {
    this.calls.push(`updated:${as}`);
    return { status: 200, body: { fields: { updated: this.options.updatedAfter ?? this.issueData.updated } } };
  }

  async changelog(issueId: string, startAt: number, as: Identity): Promise<JiraResponse> {
    this.calls.push(`changelog:${as}:${startAt}`);
    const status = this.statusFor('changelog', as);
    if (status !== 200 || issueId !== this.issueData.id) return { status: status === 200 ? 404 : status, body: null };
    const size = this.options.changelogPageSize ?? 100;
    const page = Math.floor(startAt / size);
    const fail = this.options.failChangelogPage;
    if (fail && fail.page === page) return { status: fail.status, body: null };
    const values = this.issueData.histories.slice(startAt, startAt + size).map((history) => ({
      id: history.id,
      created: history.created,
      author: { accountType: history.accountType },
      items: history.items.map((item) => ({ field: item.fieldId, fieldId: item.fieldId, from: item.from, to: item.to }))
    }));
    const total = this.issueData.histories.length;
    return { status, body: { startAt, maxResults: size, total, isLast: startAt + values.length >= total, values } };
  }

  async approvals(issueId: string, start: number, as: Identity): Promise<JiraResponse> {
    this.calls.push(`approvals:${as}:${start}`);
    const status = this.statusFor('approvals', as);
    if (status !== 200 || issueId !== this.issueData.id) return { status: status === 200 ? 404 : status, body: null };
    const size = this.options.approvalsPageSize ?? 50;
    const values = this.issueData.approvals.slice(start, start + size).map((approval) => ({
      id: approval.id,
      name: approval.name,
      finalDecision: approval.finalDecision,
      approvers: [{ approver: { accountId: 'person-1', displayName: 'A' }, approverDecision: approval.finalDecision }],
      createdDate: { epochMillis: approval.createdMs },
      ...(approval.completedMs === null ? {} : { completedDate: { epochMillis: approval.completedMs } })
    }));
    return { status, body: { start, limit: size, isLastPage: start + values.length >= this.issueData.approvals.length, values } };
  }
}

/** A bundled demo request (src/sample) as the fake Jira would serve it. */
export function fakeFromSample(sample: {
  issueKey: string;
  issueId: string;
  createdRaw: string;
  updatedRaw: string;
  statusId: string;
  issueTypeId: string;
  projectId: string;
  log: Array<[string, string, string, string, string, number]>;
  approvals: Array<[string, string, string, number, number | null]>;
}): FakeIssue {
  return {
    id: sample.issueId,
    key: sample.issueKey,
    created: sample.createdRaw,
    updated: sample.updatedRaw,
    statusId: sample.statusId,
    statusCategory: 'indeterminate',
    projectId: sample.projectId,
    issueTypeId: sample.issueTypeId,
    histories: sample.log.map(([id, created, from, to, accountType]) => ({
      id,
      created,
      accountType,
      items: [{ fieldId: 'status', from, to }]
    })),
    approvals: sample.approvals.map(([id, name, finalDecision, createdMs, completedMs]) => ({
      id,
      name,
      finalDecision,
      createdMs,
      completedMs
    }))
  };
}
