// Publish-time checks for a policy draft (blueprint 7.1 and 7.2, plan U3 and design fix 1).
// Pure: no Forge, no clock, no network. Every message names the field and the check.

import type { AnchorSpec, PolicyDraft, PolicyRule, PolicyStatus, Scope } from '@proofline/engine';

/** P5 and P6 need the stored versions, so they live in publish.ts. */
export type CheckId = 'P1' | 'P2' | 'P3' | 'P4' | 'P7' | 'P8' | 'U3';

export interface PolicyIssue {
  check: CheckId | 'P5' | 'P6';
  /** JSON path of the field, for example $.rules[0].windowMs */
  path: string;
  message: string;
}

export type ValidationResult =
  | { ok: true; draft: PolicyDraft; warnings: PolicyIssue[] }
  | { ok: false; errors: PolicyIssue[]; warnings: PolicyIssue[] };

export interface ValidateOptions {
  /** config:engine observedSkewMs. Blueprint default 2,000 ms. */
  observedSkewMs?: number;
}

export const DEFAULT_OBSERVED_SKEW_MS = 2_000;
export const MIN_WINDOW_MS = 60_000;
export const MAX_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_TOLERANCE_MS = 300_000;
/** 1 Jan 2000. Anything earlier is almost certainly seconds instead of milliseconds. */
export const EARLIEST_EFFECTIVE_FROM_MS = Date.UTC(2000, 0, 1);

const ID_PATTERN = /^[a-z][a-z0-9-]{2,40}$/;
const NUMERIC_ID = /^[0-9]{1,18}$/;
const MAX_NAME_LENGTH = 100;
const MAX_DISPLAY_LENGTH = 120;
const MAX_APPROVAL_NAME_LENGTH = 255;

const DRAFT_KEYS = ['policyId', 'name', 'status', 'clockToleranceMs', 'scope', 'rules', 'effectiveFromMs'];
const SERVER_KEYS = ['version', 'hash', 'publishedAtMs'];
const SCOPE_KEYS = ['projectIds', 'issueTypeIds'];
const RULE_KEYS = [
  'ruleId',
  'display',
  'gateStatusIds',
  'includeInitialStatus',
  'approvalName',
  'windowMs',
  'anchor',
  'requiredPriorStatusIds'
];
const ANCHOR_KEYS = ['kind', 'statusIds'];

type Bag = Record<string, unknown>;

function isBag(value: unknown): value is Bag {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function has(bag: Bag, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(bag, key) && bag[key] !== undefined;
}

/** Collects issues while the draft is read field by field. */
class Checker {
  readonly errors: PolicyIssue[] = [];
  readonly warnings: PolicyIssue[] = [];

  error(check: PolicyIssue['check'], path: string, message: string): void {
    this.errors.push({ check, path, message });
  }

  warn(check: PolicyIssue['check'], path: string, message: string): void {
    this.warnings.push({ check, path, message });
  }

  /** P1: no fields other than the allowed ones. */
  onlyKeys(bag: Bag, allowed: string[], path: string): void {
    for (const key of Object.keys(bag)) {
      if (allowed.includes(key)) continue;
      if (path === '$' && SERVER_KEYS.includes(key)) {
        this.error('P1', `${path}.${key}`, `${key} is set by ProofLine when the policy is published. Remove it.`);
      } else {
        this.error('P1', `${path}.${key}`, `${key} is not a policy field.`);
      }
    }
  }

  text(bag: Bag, key: string, path: string, maxLength: number): string | null {
    const value = bag[key];
    if (typeof value !== 'string' || value.trim() === '') {
      this.error('P1', `${path}.${key}`, `${key} is required and must be text.`);
      return null;
    }
    const trimmed = value.trim();
    if (trimmed.length > maxLength) {
      this.error('P1', `${path}.${key}`, `${key} must be at most ${maxLength} characters.`);
      return null;
    }
    return trimmed;
  }

  identifier(bag: Bag, key: string, path: string): string | null {
    const value = bag[key];
    if (typeof value !== 'string' || !ID_PATTERN.test(value)) {
      this.error(
        'P1',
        `${path}.${key}`,
        `${key} must start with a lower-case letter and use 3 to 41 lower-case letters, digits or hyphens.`
      );
      return null;
    }
    return value;
  }

  integer(bag: Bag, key: string, path: string, min: number, max: number, meaning: string): number | null {
    const value = bag[key];
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
      this.error('P1', `${path}.${key}`, `${key} must be a whole number of ${meaning} from ${min} to ${max}.`);
      return null;
    }
    return value;
  }

  /** Numeric Jira ids, never names. */
  ids(bag: Bag, key: string, path: string, allowEmpty: boolean, what: string): string[] | null {
    const value = bag[key];
    if (!Array.isArray(value)) {
      this.error('P1', `${path}.${key}`, `${key} must be a list of ${what} ids.`);
      return null;
    }
    if (!allowEmpty && value.length === 0) {
      this.error('P1', `${path}.${key}`, `${key} needs at least one ${what}.`);
      return null;
    }
    let ok = true;
    value.forEach((item, index) => {
      if (typeof item !== 'string' || !NUMERIC_ID.test(item)) {
        this.error('P1', `${path}.${key}[${index}]`, `Use the numeric ${what} id, not its name.`);
        ok = false;
      }
    });
    if (!ok) return null;
    const ids = value as string[];
    if (new Set(ids).size !== ids.length) {
      this.error('P1', `${path}.${key}`, `${key} lists the same ${what} twice.`);
      return null;
    }
    return ids;
  }
}

function readStatus(checker: Checker, draft: Bag): PolicyStatus | null {
  const value = draft.status;
  if (value === 'ACTIVE' || value === 'RETIRED') return value;
  checker.error('P1', '$.status', 'status must be ACTIVE or RETIRED.');
  return null;
}

function readScope(checker: Checker, draft: Bag): Scope | null {
  const value = draft.scope;
  if (!isBag(value)) {
    checker.error('P1', '$.scope', 'scope is required: the projects and work types the policy covers.');
    return null;
  }
  checker.onlyKeys(value, SCOPE_KEYS, '$.scope');
  const projectIds = checker.ids(value, 'projectIds', '$.scope', false, 'project');
  const issueTypeIds = checker.ids(value, 'issueTypeIds', '$.scope', true, 'work type');
  return projectIds && issueTypeIds ? { projectIds, issueTypeIds } : null;
}

function readAnchor(checker: Checker, value: unknown, path: string): AnchorSpec | null {
  if (!isBag(value)) {
    checker.error('P1', path, 'anchor must be { kind: "STATUS_ENTERED", statusIds: [...] }.');
    return null;
  }
  checker.onlyKeys(value, ANCHOR_KEYS, path);
  if (value.kind !== 'STATUS_ENTERED') {
    checker.error('P1', `${path}.kind`, 'anchor.kind must be STATUS_ENTERED.');
    return null;
  }
  const statusIds = checker.ids(value, 'statusIds', path, false, 'status');
  return statusIds ? { kind: 'STATUS_ENTERED', statusIds } : null;
}

function readWindow(checker: Checker, rule: Bag, path: string): number | null | undefined {
  if (!has(rule, 'windowMs')) {
    checker.error('P1', `${path}.windowMs`, 'windowMs is required for an approval rule: null, or the allowed time after the gate.');
    return undefined;
  }
  const value = rule.windowMs;
  if (value === null) return null;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < MIN_WINDOW_MS || value > MAX_WINDOW_MS) {
    checker.error('P1', `${path}.windowMs`, 'windowMs must be null or a whole number of milliseconds from 1 minute to 30 days.');
    return undefined;
  }
  return value;
}

function readRule(checker: Checker, value: unknown, path: string): PolicyRule | null {
  if (!isBag(value)) {
    checker.error('P1', path, 'Each rule must be an object.');
    return null;
  }
  checker.onlyKeys(value, RULE_KEYS, path);
  const ruleId = checker.identifier(value, 'ruleId', path);
  const display = checker.text(value, 'display', path, MAX_DISPLAY_LENGTH);
  const gateStatusIds = checker.ids(value, 'gateStatusIds', path, false, 'status');
  const includeInitialStatus = value.includeInitialStatus;
  if (typeof includeInitialStatus !== 'boolean') {
    checker.error('P1', `${path}.includeInitialStatus`, 'includeInitialStatus must be true or false.');
  }

  // U3: exactly one requirement, either a JSM approval or an earlier status.
  const wantsApproval = has(value, 'approvalName');
  const wantsPriorStatus = has(value, 'requiredPriorStatusIds');
  if (wantsApproval === wantsPriorStatus) {
    checker.error(
      'U3',
      path,
      wantsApproval
        ? 'A rule needs either approvalName or requiredPriorStatusIds, not both.'
        : 'A rule needs either approvalName (a JSM approval) or requiredPriorStatusIds (an earlier status).'
    );
    return null;
  }
  if (ruleId === null || display === null || gateStatusIds === null || typeof includeInitialStatus !== 'boolean') {
    return null;
  }
  const base = { ruleId, display, gateStatusIds, includeInitialStatus };

  if (wantsPriorStatus) {
    for (const key of ['windowMs', 'anchor']) {
      if (has(value, key)) checker.error('U3', `${path}.${key}`, `${key} only applies to approval rules.`);
    }
    const requiredPriorStatusIds = checker.ids(value, 'requiredPriorStatusIds', path, false, 'status');
    if (!requiredPriorStatusIds) return null;
    return { ...base, requiredPriorStatusIds };
  }

  const approvalName = checker.text(value, 'approvalName', path, MAX_APPROVAL_NAME_LENGTH);
  const windowMs = readWindow(checker, value, path);
  const anchor = has(value, 'anchor') ? readAnchor(checker, value.anchor, `${path}.anchor`) : undefined;
  if (approvalName === null || windowMs === undefined || anchor === null) return null;
  return anchor ? { ...base, approvalName, windowMs, anchor } : { ...base, approvalName, windowMs };
}

function readRules(checker: Checker, draft: Bag): PolicyRule[] | null {
  const value = draft.rules;
  if (!Array.isArray(value)) {
    checker.error('P1', '$.rules', 'rules must be a list.');
    return null;
  }
  const rules = value.map((rule, index) => readRule(checker, rule, `$.rules[${index}]`));
  return rules.every((rule): rule is PolicyRule => rule !== null) ? rules : null;
}

function overlap(a: string[], b: string[]): string[] {
  return a.filter((id) => b.includes(id));
}

/** The requirement a rule asks for, as a key: two rules with the same gate and key conflict. */
function requirementKey(rule: PolicyRule): string {
  if (rule.requiredPriorStatusIds) return `prior:${[...rule.requiredPriorStatusIds].sort().join(',')}`;
  return `approval:${rule.approvalName}`;
}

function crossChecks(checker: Checker, status: PolicyStatus, rules: PolicyRule[], effectiveToleranceMs: number): void {
  // P7: a retired version has no rules; an active one needs at least one.
  if (status === 'RETIRED' && rules.length > 0) {
    checker.error('P7', '$.rules', 'A retired policy has no rules. Remove them or set status to ACTIVE.');
  }
  if (status === 'ACTIVE' && rules.length === 0) {
    checker.error('P7', '$.rules', 'An active policy needs at least one rule.');
  }

  const seenRuleIds = new Map<string, number>();
  const seenPairs = new Map<string, number>();
  rules.forEach((rule, index) => {
    const path = `$.rules[${index}]`;

    // P2: ruleId values are unique within the draft.
    const firstRule = seenRuleIds.get(rule.ruleId);
    if (firstRule !== undefined) {
      checker.error('P2', `${path}.ruleId`, `ruleId "${rule.ruleId}" is already used by rule ${firstRule + 1}.`);
    } else {
      seenRuleIds.set(rule.ruleId, index);
    }

    // P3: the earlier step cannot be one of the rule's own gates.
    const earlier = rule.requiredPriorStatusIds ?? rule.anchor?.statusIds ?? [];
    const field = rule.requiredPriorStatusIds ? 'requiredPriorStatusIds' : 'anchor.statusIds';
    const clash = overlap(earlier, rule.gateStatusIds);
    if (clash.length > 0) {
      checker.error('P3', `${path}.${field}`, `Status ${clash.join(', ')} is also a gate of this rule, so it cannot be the earlier step.`);
    }

    // P4: no two rules guard the same gate with the same requirement.
    const requirement = requirementKey(rule);
    for (const gate of rule.gateStatusIds) {
      const pair = `${gate}|${requirement}`;
      const firstPair = seenPairs.get(pair);
      if (firstPair !== undefined && firstPair !== index) {
        checker.error('P4', `${path}.gateStatusIds`, `Rule ${firstPair + 1} already asks for the same thing at status ${gate}.`);
      } else {
        seenPairs.set(pair, index);
      }
    }

    // P8 (warning): a window this short makes every in-window approval ambiguous.
    const windowMs = rule.windowMs ?? null;
    if (windowMs !== null && windowMs <= 2 * effectiveToleranceMs) {
      checker.warn(
        'P8',
        `${path}.windowMs`,
        `A window of ${windowMs} ms is no more than twice the clock tolerance (${effectiveToleranceMs} ms), so approvals inside it will read as too close to call.`
      );
    }
  });
}

/** Checks P1 to P4, P7, P8 (as a warning) and U3. P5 and P6 run at publish time. */
export function validateDraft(input: unknown, options: ValidateOptions = {}): ValidationResult {
  const checker = new Checker();
  if (!isBag(input)) {
    checker.error('P1', '$', 'A policy draft must be an object.');
    return { ok: false, errors: checker.errors, warnings: checker.warnings };
  }
  checker.onlyKeys(input, DRAFT_KEYS, '$');

  const policyId = checker.identifier(input, 'policyId', '$');
  const name = checker.text(input, 'name', '$', MAX_NAME_LENGTH);
  const status = readStatus(checker, input);
  const clockToleranceMs = checker.integer(input, 'clockToleranceMs', '$', 0, MAX_TOLERANCE_MS, 'milliseconds');
  const effectiveFromMs = checker.integer(
    input,
    'effectiveFromMs',
    '$',
    EARLIEST_EFFECTIVE_FROM_MS,
    Number.MAX_SAFE_INTEGER,
    'milliseconds since 1970'
  );
  const scope = readScope(checker, input);
  const rules = readRules(checker, input);

  if (status !== null && rules !== null) {
    const skew = options.observedSkewMs ?? DEFAULT_OBSERVED_SKEW_MS;
    crossChecks(checker, status, rules, Math.max(clockToleranceMs ?? 0, skew));
  }

  if (
    checker.errors.length > 0 ||
    policyId === null ||
    name === null ||
    status === null ||
    clockToleranceMs === null ||
    effectiveFromMs === null ||
    scope === null ||
    rules === null
  ) {
    return { ok: false, errors: checker.errors, warnings: checker.warnings };
  }
  const draft: PolicyDraft = { policyId, name, status, clockToleranceMs, scope, rules, effectiveFromMs };
  return { ok: true, draft, warnings: checker.warnings };
}
