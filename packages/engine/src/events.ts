// Raw Jira input and the canonical timeline. All times are UTC epoch milliseconds.

export type EpochMs = number;

/** Who made a change, from the changelog author's accountType. No names or ids. */
export type ActorType = 'PERSON' | 'APP' | 'UNKNOWN';

/** One changelog item exactly as Jira returned it. */
export interface RawChangelogItem {
  historyId: string;
  itemIndex: number;
  createdRaw: string | null;
  field: string;
  fromId: string | null;
  toId: string | null;
  fromLabel: string | null;
  toLabel: string | null;
  authorAccountType: string | null;
}

/** Current values. Used only when the changelog has no item for that field. */
export interface IssueFields {
  issueId: string;
  issueKey: string;
  createdRaw: string | null;
  updatedRaw: string | null;
  statusId: string | null;
  projectId: string | null;
  issueTypeId: string | null;
}

interface EventBase {
  id: string;
  atMs: EpochMs | null;
  seq: number;
  actorType: ActorType;
}

export type CanonicalEvent = EventBase &
  (
    | { kind: 'ISSUE_CREATED' }
    | {
        kind: 'STATUS_ENTERED';
        toStatusId: string;
        fromStatusId: string | null;
        /** PREFLIGHT marks the synthetic "if it started now" event. */
        origin: 'INITIAL' | 'TRANSITION' | 'PREFLIGHT';
      }
    | { kind: 'PROJECT_CHANGED'; fromProjectId: string | null; toProjectId: string | null }
    | { kind: 'ISSUETYPE_CHANGED'; fromIssueTypeId: string | null; toIssueTypeId: string | null }
  );

export type UnknownWhy = 'CHANGELOG_INCOMPLETE' | 'MISSING_FROM' | 'MISSING_CREATED';

export type Known<T> = { known: true; value: T } | { known: false; why: UnknownWhy };

export interface Timeline {
  issueId: string;
  issueKey: string;
  createdAtMs: EpochMs | null;
  initial: { status: Known<string>; projectId: Known<string>; issueTypeId: Known<string> };
  /** Sorted by time ascending (unknown times last), then seq. */
  events: CanonicalEvent[];
  changelogComplete: boolean;
}
