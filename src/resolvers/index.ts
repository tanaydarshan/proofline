import Resolver from '@forge/resolver';
import { userProbeCalls } from '../auth/jira';
import { investigate, pendingPipeline } from './investigate';
import { listPolicies, projectWorkTypes, publishPolicy, recommendPolicies, siteMetadata } from '../policy/resolvers';
import { investigateSample, listSamples } from '../sample/investigateSample';

const resolver = new Resolver();

// Health check for the UI shell. Returns no user or Jira data.
resolver.define('ping', () => ({ ok: true }));

// Investigate (Laiba). Swap pendingPipeline for Hari's investigateOnDemand when it lands.
resolver.define('investigate', ({ payload, context }) =>
  investigate(payload?.issueKey, context, { probes: userProbeCalls, pipeline: pendingPipeline })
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

// Register each resolver from its own file, one line each, to keep merges simple:
//   resolver.define('preflight', preflight);            // Bharath, Laiba
//   resolver.define('listChangeKeys', listChangeKeys);  // Hari (audit screen)

export const handler = resolver.getDefinitions();
