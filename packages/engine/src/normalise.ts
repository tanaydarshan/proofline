// Rebuilds a request's timeline from its changelog (blueprint 6.1).

import type {
  ActorType,
  CanonicalEvent,
  IssueFields,
  Known,
  RawChangelogItem,
  Timeline,
} from './events.js';
import type { PolicyRule } from './policy.js';
import { parseJiraTimestamp } from './time.js';

type StatusEntered = Extract<CanonicalEvent, { kind: 'STATUS_ENTERED' }>;

const TRACKED = new Set(['status', 'project', 'issuetype']);

interface TimedItem {
  item: RawChangelogItem;
  atMs: number | null;
}

/** Unknown times sort last. History ids increase over time, so they break ties. */
function byTime(a: TimedItem, b: TimedItem): number {
  return (
    (a.atMs ?? Number.MAX_SAFE_INTEGER) - (b.atMs ?? Number.MAX_SAFE_INTEGER) ||
    Number(a.item.historyId) - Number(b.item.historyId) ||
    a.item.itemIndex - b.item.itemIndex
  );
}

function actorTypeOf(accountType: string | null): ActorType {
  if (accountType === 'app') return 'APP';
  if (accountType === 'atlassian' || accountType === 'customer') return 'PERSON';
  return 'UNKNOWN';
}

function initialValue(items: TimedItem[], field: string, current: string | null, complete: boolean): Known<string> {
  if (!complete) return { known: false, why: 'CHANGELOG_INCOMPLETE' };

  const changes = items.filter(({ item }) => item.field === field);
  const first = changes[0];
  if (!first) {
    return current ? { known: true, value: current } : { known: false, why: 'MISSING_FROM' };
  }
  // Without every time, the item that came first cannot be identified.
  if (changes.some(({ atMs }) => atMs === null)) return { known: false, why: 'MISSING_CREATED' };
  return first.item.fromId ? { known: true, value: first.item.fromId } : { known: false, why: 'MISSING_FROM' };
}

function changeEvent(issueId: string, { item, atMs }: TimedItem, seq: number): CanonicalEvent | null {
  const base = {
    id: `${issueId}:cl:${item.historyId}:${item.itemIndex}`,
    atMs,
    seq,
    actorType: actorTypeOf(item.authorAccountType),
  };
  if (item.field === 'status') {
    if (!item.toId) return null;
    return { ...base, kind: 'STATUS_ENTERED', toStatusId: item.toId, fromStatusId: item.fromId, origin: 'TRANSITION' };
  }
  if (item.field === 'project') {
    return { ...base, kind: 'PROJECT_CHANGED', fromProjectId: item.fromId, toProjectId: item.toId };
  }
  return { ...base, kind: 'ISSUETYPE_CHANGED', fromIssueTypeId: item.fromId, toIssueTypeId: item.toId };
}

export function normalise(issue: IssueFields, changelog: RawChangelogItem[], changelogComplete: boolean): Timeline {
  const items = changelog
    .filter((item) => TRACKED.has(item.field))
    .map((item) => ({ item, atMs: parseJiraTimestamp(item.createdRaw) }))
    .sort(byTime);

  // A status change without a status id could hide a gate, so the history is not complete.
  const complete = changelogComplete && !items.some(({ item }) => item.field === 'status' && !item.toId);

  const createdAtMs = parseJiraTimestamp(issue.createdRaw);
  const initial = {
    status: initialValue(items, 'status', issue.statusId, complete),
    projectId: initialValue(items, 'project', issue.projectId, complete),
    issueTypeId: initialValue(items, 'issuetype', issue.issueTypeId, complete),
  };

  const events: CanonicalEvent[] = [
    { kind: 'ISSUE_CREATED', id: `${issue.issueId}:created`, atMs: createdAtMs, seq: 0, actorType: 'UNKNOWN' },
  ];
  if (initial.status.known) {
    events.push({
      kind: 'STATUS_ENTERED',
      id: `${issue.issueId}:initial-status`,
      atMs: createdAtMs,
      seq: 1,
      actorType: 'UNKNOWN',
      toStatusId: initial.status.value,
      fromStatusId: null,
      origin: 'INITIAL',
    });
  }

  const seen = new Set<string>();
  for (const timed of items) {
    const event = changeEvent(issue.issueId, timed, seen.size + 2);
    if (event && !seen.has(event.id)) {
      seen.add(event.id);
      events.push(event);
    }
  }
  events.sort(
    (a, b) => (a.atMs ?? Number.MAX_SAFE_INTEGER) - (b.atMs ?? Number.MAX_SAFE_INTEGER) || a.seq - b.seq,
  );

  return {
    issueId: issue.issueId,
    issueKey: issue.issueKey,
    createdAtMs,
    initial,
    events,
    changelogComplete: complete,
  };
}

/** The moments the request entered a status that the rule guards. */
export function gateEvents(
  timeline: Timeline,
  rule: Pick<PolicyRule, 'gateStatusIds' | 'includeInitialStatus'>,
): StatusEntered[] {
  return timeline.events.filter(
    (event): event is StatusEntered =>
      event.kind === 'STATUS_ENTERED' &&
      rule.gateStatusIds.includes(event.toStatusId) &&
      (event.origin !== 'INITIAL' || rule.includeInitialStatus),
  );
}
