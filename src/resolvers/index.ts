import Resolver from '@forge/resolver';
import { userProbeCalls } from '../auth/jira';
import { investigate, pendingPipeline } from './investigate';

const resolver = new Resolver();

// Health check for the UI shell. Returns no user or Jira data.
resolver.define('ping', () => ({ ok: true }));

// Investigate (Laiba). Swap pendingPipeline for Hari's investigateOnDemand when it lands.
resolver.define('investigate', ({ payload, context }) =>
  investigate(payload?.issueKey, context, { probes: userProbeCalls, pipeline: pendingPipeline })
);

// Register each resolver from its own file, one line each, to keep merges simple:
//   resolver.define('investigateSample', investigateSample); // Bharath
//   resolver.define('preflight', preflight);            // Bharath, Laiba
//   resolver.define('listChangeKeys', listChangeKeys);  // Hari (audit screen)
//   resolver.define('listPolicies', listPolicies);      // Tanay
//   resolver.define('publishPolicy', publishPolicy);    // Tanay
//   resolver.define('recommendPolicies', recommendPolicies); // Tanay
//   resolver.define('siteMetadata', siteMetadata);      // Tanay

export const handler = resolver.getDefinitions();
