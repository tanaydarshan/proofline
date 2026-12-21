// How completely each source was read.

import type { EpochMs } from './events.js';

/** COMPLETE only when the last page was read and no page failed. */
export type Completeness = 'COMPLETE' | 'PARTIAL' | 'FAILED';

export type SourceName = 'ISSUE' | 'APPROVALS' | 'CHANGELOG';

/** APP_ACCESS_BLOCKED is a 401, 403 or 404 while acting as the app. */
export type FailureKind = 'HTTP' | 'NETWORK' | 'APP_ACCESS_BLOCKED' | 'SCHEMA' | 'BUDGET';

export interface PageFailure {
  source: SourceName;
  page: number;
  status: number | null;
  kind: FailureKind;
}

export interface SourceRetrieval {
  source: SourceName;
  completeness: Completeness;
  pagesRead: number;
  items: number;
  failures: PageFailure[];
}

export interface RetrievalReport {
  issueId: string;
  identity: 'APP' | 'USER';
  startedAtMs: EpochMs;
  finishedAtMs: EpochMs;
  updatedAtStartRaw: string | null;
  updatedAtEndRaw: string | null;
  /** False if "updated" changed or either value is missing. */
  stable: boolean;
  issue: SourceRetrieval;
  approvals: SourceRetrieval;
  changelog: SourceRetrieval;
}
