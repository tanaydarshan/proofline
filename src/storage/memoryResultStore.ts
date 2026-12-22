// In-memory ResultStore. Used only by *.test.ts files.
import type { ResultStore, StoredResult } from './results';

export class MemoryResultStore implements ResultStore {
  readonly rows = new Map<string, StoredResult>();
  async get(issueId: string) {
    return structuredClone(this.rows.get(issueId) ?? null);
  }
  async put(result: StoredResult) {
    this.rows.set(result.issueId, structuredClone(result));
  }
}
