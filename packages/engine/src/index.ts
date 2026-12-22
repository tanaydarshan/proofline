// Public surface of the engine. Bharath owns this package.
// Contract types and the engine modules are exported from here as they land.

export const ENGINE_VERSION = '0.1.0';

export * from './verdict.js';
export { canonicalJson, evaluationKey } from './key.js';
export { parseJiraTimestamp } from './time.js';
export { normalise, gateEvents } from './normalise.js';
export { selectVersion } from './select.js';
export { scopeVerdict, type ScopeVerdict } from './scope.js';
export { classifyApproval, type ApprovalTiming } from './classify.js';
export { lookupAnchor, type AnchorLookup } from './anchor.js';
export { evaluateRule, type RuleContext, type RuleOutcome } from './rule.js';
export { evaluateIssue, rollUp } from './issue.js';
export { evaluateRequiredStep } from './step.js';
export { preflight, preflightAll } from './preflight.js';
export type * from './events.js';
export type * from './approvals.js';
export type * from './retrieval.js';
export type * from './policy.js';
export type * from './evaluation.js';
