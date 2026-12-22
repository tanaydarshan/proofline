// Test doubles for RovoDeps. Used only by *.test.ts files.
import type { IssueRead, KeySearch, RovoDeps } from './jira';

export const SITE = 'https://acme.atlassian.net';
export const IDS = { appId: 'app-123', environmentId: 'env-456' };

export function fakeDeps(overrides: Partial<RovoDeps> = {}): RovoDeps {
  return {
    readIssueAsUser: async (): Promise<IssueRead> => ({ status: 200, statusName: 'Implementing' }),
    countIssuesAsUser: async (): Promise<KeySearch> => ({ status: 200, count: 23, complete: true }),
    fetchServerInfoBaseUrl: async () => SITE,
    appIds: () => IDS,
    now: () => 1_000_000,
    probes: { issueStatus: async () => 200, approvalsStatus: async () => 200 },
    pipeline: { needsApprovals: async () => true, run: async () => null },
    readStoredResult: async () => null,
    ...overrides
  };
}

export function throwsAsUserUnavailable(): never {
  throw new Error('asUser is not available in this context');
}
