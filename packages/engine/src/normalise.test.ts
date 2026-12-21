import { describe, expect, it } from 'vitest';
import type { IssueFields, RawChangelogItem } from './events.js';
import { evaluationKey } from './key.js';
import { gateEvents, normalise } from './normalise.js';

const OPEN = '1';
const AWAITING = '2';
const GATE = '3';
const CREATED = '2026-12-22T09:00:00.000+0000';
const rule = { gateStatusIds: [GATE], includeInitialStatus: true };

function issue(fields: Partial<IssueFields> = {}): IssueFields {
  return {
    issueId: '10001',
    issueKey: 'CHG-1',
    createdRaw: CREATED,
    updatedRaw: CREATED,
    statusId: GATE,
    projectId: '10010',
    issueTypeId: '10041',
    ...fields,
  };
}

function item(fields: Partial<RawChangelogItem> = {}): RawChangelogItem {
  return {
    historyId: '500',
    itemIndex: 0,
    createdRaw: '2026-12-22T11:00:00.000+0000',
    field: 'status',
    fromId: OPEN,
    toId: GATE,
    fromLabel: null,
    toLabel: null,
    authorAccountType: 'atlassian',
    ...fields,
  };
}

describe('initial gate', () => {
  it('gives exactly one gate event at creation for a request created in the gate', () => {
    const timeline = normalise(issue(), [], true);
    const gates = gateEvents(timeline, rule);
    expect(gates).toHaveLength(1);
    expect(gates[0]).toMatchObject({
      id: '10001:initial-status',
      origin: 'INITIAL',
      atMs: Date.UTC(2026, 11, 22, 9),
    });
  });

  it('gives one gate for a request created in Open and moved to the gate', () => {
    const gates = gateEvents(normalise(issue(), [item()], true), rule);
    expect(gates.map((event) => event.id)).toEqual(['10001:cl:500:0']);
  });

  it('skips the initial gate when the rule does not count creation', () => {
    const timeline = normalise(issue(), [], true);
    expect(gateEvents(timeline, { ...rule, includeInitialStatus: false })).toEqual([]);
  });

  it('leaves the initial status unknown when the first status item has no from', () => {
    const timeline = normalise(issue(), [item({ fromId: null })], true);
    expect(timeline.initial.status).toEqual({ known: false, why: 'MISSING_FROM' });
    expect(timeline.events.some((event) => event.id === '10001:initial-status')).toBe(false);
  });

  it('gives identical events and keys on a repeat run', () => {
    const keys = () =>
      gateEvents(normalise(issue(), [item()], true), rule).map((event) =>
        evaluationKey({
          issueId: '10001',
          policyId: 'standard-change',
          policyVersion: 1,
          ruleId: 'cab-before-implement',
          gateEventId: event.id,
        }),
      );
    expect(keys()).toEqual(keys());
    expect(normalise(issue(), [item()], true)).toEqual(normalise(issue(), [item()], true));
  });

  it('gives an unknown gate time when created is missing', () => {
    const timeline = normalise(issue({ createdRaw: null }), [], true);
    expect(timeline.createdAtMs).toBeNull();
    expect(gateEvents(timeline, rule)[0]?.atMs).toBeNull();
  });
});

describe('initial values', () => {
  it('takes the from of the earliest item, whatever order the items arrive in', () => {
    const timeline = normalise(
      issue(),
      [
        item({ historyId: '501', fromId: AWAITING, toId: GATE }),
        item({ historyId: '500', createdRaw: '2026-12-22T10:00:00.000+0000', fromId: OPEN, toId: AWAITING }),
      ],
      true,
    );
    expect(timeline.initial.status).toEqual({ known: true, value: OPEN });
    expect(timeline.events.map((event) => event.id)).toEqual([
      '10001:created',
      '10001:initial-status',
      '10001:cl:500:0',
      '10001:cl:501:0',
    ]);
  });

  it('uses the current values for fields that never changed', () => {
    const timeline = normalise(issue(), [], true);
    expect(timeline.initial).toEqual({
      status: { known: true, value: GATE },
      projectId: { known: true, value: '10010' },
      issueTypeId: { known: true, value: '10041' },
    });
  });

  it('takes the earlier project and type from their change items', () => {
    const timeline = normalise(
      issue(),
      [
        item({ field: 'project', fromId: '10000', toId: '10010' }),
        item({ field: 'issuetype', itemIndex: 1, fromId: '10040', toId: '10041' }),
      ],
      true,
    );
    expect(timeline.initial.projectId).toEqual({ known: true, value: '10000' });
    expect(timeline.initial.issueTypeId).toEqual({ known: true, value: '10040' });
    expect(timeline.events.map((event) => event.kind)).toContain('PROJECT_CHANGED');
    expect(timeline.events.map((event) => event.kind)).toContain('ISSUETYPE_CHANGED');
  });

  it('knows no initial value when the changelog is incomplete', () => {
    const timeline = normalise(issue(), [item()], false);
    const unknown = { known: false, why: 'CHANGELOG_INCOMPLETE' };
    expect(timeline.initial).toEqual({ status: unknown, projectId: unknown, issueTypeId: unknown });
    expect(timeline.changelogComplete).toBe(false);
    expect(gateEvents(timeline, rule).map((event) => event.id)).toEqual(['10001:cl:500:0']);
  });

  it('does not guess the initial status when a status item has no readable time', () => {
    const timeline = normalise(issue(), [item({ createdRaw: 'yesterday' })], true);
    expect(timeline.initial.status.known).toBe(false);
  });

  it('marks the changelog incomplete when a status item has no status id', () => {
    const timeline = normalise(issue(), [item({ toId: null })], true);
    expect(timeline.changelogComplete).toBe(false);
  });
});

describe('events', () => {
  it.each([
    ['atlassian', 'PERSON'],
    ['customer', 'PERSON'],
    ['app', 'APP'],
    ['something-new', 'UNKNOWN'],
    [null, 'UNKNOWN'],
  ] as const)('reads account type %s as %s', (authorAccountType, actorType) => {
    const timeline = normalise(issue(), [item({ authorAccountType })], true);
    expect(timeline.events.find((event) => event.id === '10001:cl:500:0')?.actorType).toBe(actorType);
  });

  it('drops an item that a page overlap delivered twice', () => {
    const timeline = normalise(issue(), [item(), item()], true);
    expect(gateEvents(timeline, rule)).toHaveLength(1);
  });

  it('ignores fields that do not affect a verdict', () => {
    const timeline = normalise(issue(), [item({ field: 'summary' })], true);
    expect(timeline.events.map((event) => event.id)).toEqual(['10001:created', '10001:initial-status']);
  });
});
