// Was the request covered at the gate? Project and type are rebuilt as they were then (blueprint 6.3).

import type { CanonicalEvent, Known, Timeline } from './events.js';
import type { Scope } from './policy.js';

export type ScopeVerdict = 'IN' | 'OUT' | 'UNKNOWN';

type Field = 'projectId' | 'issueTypeId';

/** undefined: this event did not change the field. */
function newValue(event: CanonicalEvent, field: Field): string | null | undefined {
  if (field === 'projectId') return event.kind === 'PROJECT_CHANGED' ? event.toProjectId : undefined;
  return event.kind === 'ISSUETYPE_CHANGED' ? event.toIssueTypeId : undefined;
}

/** null when the value at the gate cannot be proved. */
function valueAt(timeline: Timeline, gate: CanonicalEvent, field: Field): string | null {
  if (!timeline.changelogComplete) return null;

  const initial: Known<string> = timeline.initial[field];
  let value = initial.known ? initial.value : null;
  for (const event of timeline.events) {
    const changed = newValue(event, field);
    if (changed === undefined) continue;
    if (event.atMs === null || gate.atMs === null) return null;
    if (event.atMs <= gate.atMs) value = changed;
  }
  return value;
}

export function scopeVerdict(timeline: Timeline, gate: CanonicalEvent, scope: Scope): ScopeVerdict {
  const project = valueAt(timeline, gate, 'projectId');
  const anyType = scope.issueTypeIds.length === 0;
  const type = anyType ? null : valueAt(timeline, gate, 'issueTypeId');

  if (project !== null && !scope.projectIds.includes(project)) return 'OUT';
  if (type !== null && !scope.issueTypeIds.includes(type)) return 'OUT';
  return project === null || (!anyType && type === null) ? 'UNKNOWN' : 'IN';
}
