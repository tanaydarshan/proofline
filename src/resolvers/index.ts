import Resolver from '@forge/resolver';
import { listPolicies, projectWorkTypes, publishPolicy, recommendPolicies, siteMetadata } from '../policy/resolvers';

const resolver = new Resolver();

// Health check for the UI shell. Returns no user or Jira data.
resolver.define('ping', () => ({ ok: true }));

// Policy service (Tanay).
resolver.define('listPolicies', listPolicies);
resolver.define('publishPolicy', publishPolicy);
resolver.define('recommendPolicies', recommendPolicies);
resolver.define('siteMetadata', siteMetadata);
resolver.define('projectWorkTypes', projectWorkTypes);

// Register each resolver from its own file, one line each, to keep merges simple:
//   resolver.define('investigate', investigate);        // Laiba, Hari
//   resolver.define('investigateSample', investigateSample); // Bharath
//   resolver.define('preflight', preflight);            // Bharath, Laiba
//   resolver.define('listChangeKeys', listChangeKeys);  // Hari (audit screen)

export const handler = resolver.getDefinitions();
