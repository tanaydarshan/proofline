// ResultStore on @forge/kvs. Storage errors are rethrown, never swallowed (blueprint 8.2).

import { kvs } from '@forge/kvs';
import { resultKey, type ResultStore, type StoredResult } from './results';

export const kvsResultStore: ResultStore = {
  async get(issueId) {
    return (await kvs.get<StoredResult>(resultKey(issueId))) ?? null;
  },
  async put(result) {
    await kvs.set(resultKey(result.issueId), result);
  }
};
