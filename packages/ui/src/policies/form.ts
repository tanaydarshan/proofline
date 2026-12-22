// The policy form as plain data, and its conversion to and from a draft. No React here, so it is tested directly.

import type { PolicyDraft, PolicyIssue, RuleDraft, SiteStatus, SiteWorkType } from './types';

export type Requirement = 'APPROVAL' | 'PRIOR_STATUS';

export interface PolicyForm {
  /** Fixed when starting a new version of an existing policy; otherwise derived from the name. */
  policyId: string;
  lockedPolicyId: boolean;
  name: string;
  projectId: string;
  /** Empty: any work type. */
  issueTypeId: string;
  gateStatusId: string;
  requirement: Requirement;
  approvalName: string;
  /** Empty: approval before the gate. Otherwise minutes allowed after it. */
  windowMinutes: string;
  priorStatusId: string;
  includeInitialStatus: boolean;
  /** "Applies to changes from", YYYY-MM-DD in the user's time zone. */
  appliesFrom: string;
}

export const DEFAULT_APPLIES_FROM = '2026-01-01';
export const WINDOW_CHOICES: { minutes: string; label: string }[] = [
  { minutes: '', label: 'Before work starts' },
  { minutes: '2', label: 'Within 2 minutes after work starts (demo)' },
  { minutes: '60', label: 'Within 1 hour after work starts' },
  { minutes: '240', label: 'Within 4 hours after work starts' },
  { minutes: '1440', label: 'Within 24 hours after work starts' }
];

export function emptyForm(): PolicyForm {
  return {
    policyId: '',
    lockedPolicyId: false,
    name: '',
    projectId: '',
    issueTypeId: '',
    gateStatusId: '',
    requirement: 'APPROVAL',
    approvalName: '',
    windowMinutes: '',
    priorStatusId: '',
    includeInitialStatus: true,
    appliesFrom: DEFAULT_APPLIES_FROM
  };
}

/** A policy id that passes ^[a-z][a-z0-9-]{2,40}$, from a display name. */
export function policyIdFromName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+/, '')
    .replace(/-+$/, '')
    .slice(0, 41)
    .replace(/-+$/, '');
  return slug.length >= 3 ? slug : `policy-${slug}`.replace(/-+$/, '').padEnd(3, 'x');
}

/** Local midnight of a YYYY-MM-DD date, in milliseconds. Null if the text is not a real date. */
export function dateInputToMs(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date.getTime();
}

export function msToDateInput(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatDay(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The statuses to pick from: the chosen work type's, or every work type's when any type is allowed. */
export function statusesFor(workTypes: SiteWorkType[], issueTypeId: string): SiteStatus[] {
  const types = workTypes.filter((type) => !type.subtask && (issueTypeId === '' || type.id === issueTypeId));
  const byId = new Map<string, SiteStatus>();
  for (const type of types) for (const status of type.statuses) if (!byId.has(status.id)) byId.set(status.id, status);
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function statusName(statuses: SiteStatus[], id: string): string {
  return statuses.find((status) => status.id === id)?.name ?? `status ${id}`;
}

/** Status id to name, across every work type given. Status ids are site-wide in Jira. */
export function statusNames(workTypes: SiteWorkType[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const type of workTypes) for (const status of type.statuses) names.set(status.id, status.name);
  return names;
}

/**
 * A rule's requirement for the published list, with status names in place of ids. The server writes the
 * sentence with ids, because it does not read Jira to list policies. If any id has no known name, the
 * server's sentence is kept as it is.
 */
export function requirementText(rule: RuleDraft | undefined, serverText: string, names: ReadonlyMap<string, string>): string {
  if (!rule) return serverText;
  const named = (ids: string[]): string | null =>
    ids.length > 0 && ids.every((id) => names.has(id)) ? ids.map((id) => `"${names.get(id)}"`).join(' or ') : null;
  if ('requiredPriorStatusIds' in rule) {
    const list = named(rule.requiredPriorStatusIds);
    return list ? `Earlier status ${list} before the gate` : serverText;
  }
  if (rule.anchor) {
    const tail = `, after status ${rule.anchor.statusIds.join(' or ')}`;
    const list = named(rule.anchor.statusIds);
    if (list && serverText.endsWith(tail)) return `${serverText.slice(0, -tail.length)}, after status ${list}`;
  }
  return serverText;
}

/** Problems the form can see before sending; the server still runs every check. */
export function formProblems(form: PolicyForm): string[] {
  const problems: string[] = [];
  if (form.name.trim() === '') problems.push('Give the policy a name.');
  if (form.projectId === '') problems.push('Choose a project.');
  if (form.gateStatusId === '') problems.push('Choose the status where work starts.');
  if (form.requirement === 'APPROVAL' && form.approvalName.trim() === '') problems.push('Enter the approval name.');
  if (form.requirement === 'PRIOR_STATUS' && form.priorStatusId === '') problems.push('Choose the earlier status.');
  if (form.requirement === 'PRIOR_STATUS' && form.priorStatusId !== '' && form.priorStatusId === form.gateStatusId) {
    problems.push('The earlier status must differ from the status where work starts.');
  }
  if (dateInputToMs(form.appliesFrom) === null) problems.push('Choose the date the policy applies from.');
  return problems;
}

export function draftFromForm(form: PolicyForm, statuses: SiteStatus[]): PolicyDraft {
  const gateName = statusName(statuses, form.gateStatusId);
  const base = {
    gateStatusIds: [form.gateStatusId],
    includeInitialStatus: form.includeInitialStatus
  };
  const rule =
    form.requirement === 'APPROVAL'
      ? {
          ...base,
          ruleId: 'approval-before-gate',
          display: `${form.approvalName.trim()} approval before ${gateName}`,
          approvalName: form.approvalName.trim(),
          windowMs: form.windowMinutes === '' ? null : Number(form.windowMinutes) * 60_000
        }
      : {
          ...base,
          ruleId: 'step-before-gate',
          display: `${statusName(statuses, form.priorStatusId)} before ${gateName}`,
          requiredPriorStatusIds: [form.priorStatusId]
        };
  return {
    policyId: form.lockedPolicyId ? form.policyId : policyIdFromName(form.name),
    name: form.name.trim(),
    status: 'ACTIVE',
    clockToleranceMs: 1000,
    scope: { projectIds: [form.projectId], issueTypeIds: form.issueTypeId === '' ? [] : [form.issueTypeId] },
    rules: [rule],
    effectiveFromMs: dateInputToMs(form.appliesFrom) ?? 0
  };
}

/** Starts a form from a draft (a recommendation, or the latest version of a policy). Null if it has more than one rule. */
export function formFromDraft(draft: PolicyDraft, lockPolicyId: boolean): PolicyForm | null {
  const [rule] = draft.rules;
  if (!rule || draft.rules.length > 1 || draft.scope.projectIds.length !== 1 || draft.scope.issueTypeIds.length > 1) {
    return null;
  }
  const form: PolicyForm = {
    ...emptyForm(),
    policyId: draft.policyId,
    lockedPolicyId: lockPolicyId,
    name: draft.name,
    projectId: draft.scope.projectIds[0] ?? '',
    issueTypeId: draft.scope.issueTypeIds[0] ?? '',
    gateStatusId: rule.gateStatusIds[0] ?? '',
    includeInitialStatus: rule.includeInitialStatus,
    appliesFrom: msToDateInput(draft.effectiveFromMs)
  };
  if ('requiredPriorStatusIds' in rule) {
    return { ...form, requirement: 'PRIOR_STATUS', priorStatusId: rule.requiredPriorStatusIds[0] ?? '' };
  }
  const minutes = rule.windowMs === null ? '' : String(Math.round(rule.windowMs / 60_000));
  return { ...form, requirement: 'APPROVAL', approvalName: rule.approvalName, windowMinutes: minutes };
}

/** "P1 · name: ..." becomes a sentence a person can act on. */
export function describeIssue(issue: PolicyIssue): string {
  return `${issue.message} (check ${issue.check})`;
}
