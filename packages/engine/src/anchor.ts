// Did the request enter an earlier status before the gate? Three answers (blueprint 6.4).

import type { CanonicalEvent, EpochMs, Timeline } from './events.js';

export type AnchorLookup =
  | { kind: 'FOUND'; atMs: EpochMs; eventId: string }
  | { kind: 'NEVER' }
  | { kind: 'UNOBSERVABLE' };

/**
 * FOUND is the latest entry before the gate. Two changes in the same millisecond keep the order Jira
 * recorded them. NEVER needs a complete history.
 */
export function lookupAnchor(timeline: Timeline, gate: CanonicalEvent, statusIds: string[]): AnchorLookup {
  if (!timeline.changelogComplete || gate.atMs === null) return { kind: 'UNOBSERVABLE' };

  let latest: { atMs: EpochMs; eventId: string } | null = null;
  for (const event of timeline.events) {
    if (event.kind !== 'STATUS_ENTERED' || event.id === gate.id || !statusIds.includes(event.toStatusId)) continue;
    if (event.atMs === null) return { kind: 'UNOBSERVABLE' };
    const before = event.atMs < gate.atMs || (event.atMs === gate.atMs && event.seq < gate.seq);
    if (before && (!latest || event.atMs >= latest.atMs)) {
      latest = { atMs: event.atMs, eventId: event.id };
    }
  }
  if (latest) return { kind: 'FOUND', ...latest };
  return timeline.initial.status.known ? { kind: 'NEVER' } : { kind: 'UNOBSERVABLE' };
}
