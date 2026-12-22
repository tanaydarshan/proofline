// The live pipeline with Forge wired in. Used by the investigate resolver and the Rovo actions.

import { kvsPolicyStore, readObservedSkewMs } from '../policy/kvsPolicyStore';
import { forgeReader, projectIdForKey } from '../retrieval/jira';
import { kvsResultStore } from '../storage/kvsResultStore';
import { makePipeline } from './investigateOnDemand';

export const forgePipeline = makePipeline({
  reader: forgeReader,
  listPolicyVersions: () => kvsPolicyStore.listAllVersions(),
  observedSkewMs: readObservedSkewMs,
  projectIdForKey,
  results: kvsResultStore,
  now: () => Date.now()
});
