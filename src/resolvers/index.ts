import Resolver from '@forge/resolver';
import { userProbeCalls } from '../auth/jira';
import { investigate } from './investigate';
import { forgePipeline } from '../pipeline/forge';
import { listChangeKeys } from '../audit/listChangeKeys';
import { searchKeysAsUser } from '../audit/jira';
import { listPolicies, projectWorkTypes, publishPolicy, recommendPolicies, siteMetadata } from '../policy/resolvers';
import { investigateSample, listSamples } from '../sample/investigateSample';

const resolver = new Resolver();

// Health check for the UI shell. Returns no user or Jira data.
resolver.define('ping', () => ({ ok: true }));

// Investigate: the access probes as the signed-in user, then investigateOnDemand (src/pipeline).
// The issue panel and the Audit screen use it too, so every check runs the same probes.
resolver.define('investigate', ({ payload, context }) =>
  investigate(payload?.issueKey, context, { probes: userProbeCalls, pipeline: forgePipeline })
);

// Audit screen: the keys the signed-in user can see in one project and period.
resolver.define('listChangeKeys', ({ payload, context }) =>
  listChangeKeys(payload, context, searchKeysAsUser, () => Date.now())
);

// Sample mode: the real engine on bundled demo requests. Reads nothing from this site, stores nothing.
resolver.define('listSamples', () => ({ samples: listSamples() }));
resolver.define('investigateSample', ({ payload }) => investigateSample(payload?.issueKey));

// Policy service (Tanay).
resolver.define('listPolicies', listPolicies);
resolver.define('publishPolicy', publishPolicy);
resolver.define('recommendPolicies', recommendPolicies);
resolver.define('siteMetadata', siteMetadata);
resolver.define('projectWorkTypes', projectWorkTypes);

export const handler = resolver.getDefinitions();
