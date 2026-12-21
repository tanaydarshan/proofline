// Did the request enter an earlier status before the gate? Three answers (blueprint 6.4).

import type { CanonicalEvent, EpochMs, Timeline } from './events.js';

export type AnchorLookup =
  | { kind: 'FOUND'; atMs: EpochMs; eventId: string }
  | { kind: 'NEVER' }
  | { kind: 'UNOBSERVABLE' };

/** FOUND is the latest entry at or before the gate. NEVER needs a complete history. */
export function lookupAnchor(timeline: Timeline, gate: CanonicalEvent, statusIds: string[]): AnchorLookup {
  if (!timeline.changelogComplete || gate.atMs === null) return { kind: 'UNOBSERVABLE' };

  let latest: { atMs: EpochMs; eventId: string } | null = null;
  for (const event of timeline.events) {
    if (event.kind !== 'STATUS_ENTERED' || event.id === gate.id || !statusIds.includes(event.toStatusId)) continue;
    if (event.atMs === null) return { kind: 'UNOBSERVABLE' };
    if (event.atMs <= gate.atMs && (!latest || event.atMs >= latest.atMs)) {
      latest = { atMs: event.atMs, eventId: event.id };
    }
  }
  if (latest) return { kind: 'FOUND', ...latest };
  return timeline.initial.status.known ? { kind: 'NEVER' } : { kind: 'UNOBSERVABLE' };
}
