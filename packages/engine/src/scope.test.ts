import { describe, expect, it } from 'vitest';
import type { IssueFields, RawChangelogItem } from './events.js';
import { gateEvents, normalise } from './normalise.js';
import type { Scope } from './policy.js';
import { scopeVerdict } from './scope.js';

const at = (hour: number) => `2026-12-22T${String(hour).padStart(2, '0')}:00:00.000+0000`;
const scope: Scope = { projectIds: ['10010'], issueTypeIds: ['10041'] };

const issue: IssueFields = {
  issueId: '10001',
  issueKey: 'CHG-1',
  createdRaw: at(9),
  updatedRaw: at(9),
  statusId: '3',
  projectId: '10010',
  issueTypeId: '10041',
};

function item(field: string, fromId: string, toId: string, hour: number, historyId = String(hour)): RawChangelogItem {
  return {
    historyId,
    itemIndex: 0,
    createdRaw: at(hour),
    field,
    fromId,
    toId,
    fromLabel: null,
    toLabel: null,
    authorAccountType: 'atlassian',
  };
}

/** Scope at the request's only entry into status 3. */
function verdictAtGate(
  changelog: RawChangelogItem[],
  wanted: Scope = scope,
  complete = true,
  fields: Partial<IssueFields> = {},
) {
  const timeline = normalise({ ...issue, ...fields }, changelog, complete);
  const gate = gateEvents(timeline, { gateStatusIds: ['3'], includeInitialStatus: true })[0];
  if (!gate) throw new Error('fixture has no gate');
  return scopeVerdict(timeline, gate, wanted);
}

const enterGate = item('status', '1', '3', 11);

describe('scopeVerdict', () => {
  it('is IN when project and type match', () => {
    expect(verdictAtGate([enterGate])).toBe('IN');
  });

  it('treats an empty issue type list as any type', () => {
    expect(verdictAtGate([enterGate], { ...scope, issueTypeIds: [] }, true, { issueTypeId: '999' })).toBe('IN');
  });

  it('is OUT for another project or type', () => {
    expect(verdictAtGate([enterGate], { ...scope, projectIds: ['1'] })).toBe('OUT');
    expect(verdictAtGate([enterGate], { ...scope, issueTypeIds: ['1'] })).toBe('OUT');
  });

  it('uses the project and type held at the gate, not the current ones', () => {
    const movedLater = [enterGate, item('project', '10010', '20000', 12)];
    expect(verdictAtGate(movedLater, scope, true, { projectId: '20000' })).toBe('IN');

    const typedLater = [enterGate, item('issuetype', '10000', '10041', 12)];
    expect(verdictAtGate(typedLater)).toBe('OUT');
  });

  it('counts a change made in the same edit as the gate', () => {
    const moveAndEnter = [enterGate, { ...item('project', '20000', '10010', 11), itemIndex: 1 }];
    expect(verdictAtGate(moveAndEnter)).toBe('IN');
  });

  it('is UNKNOWN when the history is incomplete', () => {
    expect(verdictAtGate([enterGate], scope, false)).toBe('UNKNOWN');
  });

  it('is UNKNOWN when a value cannot be proved', () => {
    expect(verdictAtGate([enterGate], scope, true, { projectId: null })).toBe('UNKNOWN');
    const undated = { ...item('project', '20000', '10010', 10), createdRaw: null };
    expect(verdictAtGate([enterGate, undated])).toBe('UNKNOWN');
  });

  it('stays OUT when one value proves it, even if the other is unknown', () => {
    expect(verdictAtGate([enterGate], { ...scope, issueTypeIds: ['1'] }, true, { projectId: null })).toBe('OUT');
  });
});
