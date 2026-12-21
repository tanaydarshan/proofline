import Resolver from '@forge/resolver';

const resolver = new Resolver();

// Health check for the UI shell. Returns no user or Jira data.
resolver.define('ping', () => ({ ok: true }));

// Register each resolver from its own file, one line each, to keep merges simple:
//   resolver.define('investigate', investigate);        // Laiba, Hari
//   resolver.define('investigateSample', investigateSample); // Bharath
//   resolver.define('preflight', preflight);            // Bharath, Laiba
//   resolver.define('listChangeKeys', listChangeKeys);  // Hari (audit screen)
//   resolver.define('listPolicies', listPolicies);      // Tanay
//   resolver.define('publishPolicy', publishPolicy);    // Tanay
//   resolver.define('recommendPolicies', recommendPolicies); // Tanay
//   resolver.define('siteMetadata', siteMetadata);      // Tanay

export const handler = resolver.getDefinitions();
