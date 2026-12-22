// A hand-written answer, used only as the result view's test fixture. Shaped like CHG-2 on the demo site:
// work started while the CAB approval was still pending, moved by a person. The screen's "Try with sample
// data" runs the real engine on bundled demo requests instead (src/sample).

import type { InvestigationView } from './view';

const GATE_MS = Date.UTC(2026, 11, 21, 21, 9, 42);
const APPROVED_MS = Date.UTC(2026, 11, 21, 21, 40, 5);

export const SAMPLE_RESULT: InvestigationView = {
  mode: 'RECORD',
  issueId: '10051',
  issueKey: 'CHG-2',
  generatedAtMs: Date.UTC(2026, 11, 22, 9, 0, 0),
  headline: 'NON_COMPLIANT',
  retrieval: {
    issueId: '10051',
    identity: 'APP',
    startedAtMs: Date.UTC(2026, 11, 22, 9, 0, 0),
    finishedAtMs: Date.UTC(2026, 11, 22, 9, 0, 1),
    updatedAtStartRaw: '2026-12-21T16:40:05.000-0500',
    updatedAtEndRaw: '2026-12-21T16:40:05.000-0500',
    stable: true,
    issue: { source: 'ISSUE', completeness: 'COMPLETE', pagesRead: 1, items: 1, failures: [] },
    approvals: { source: 'APPROVALS', completeness: 'COMPLETE', pagesRead: 1, items: 1, failures: [] },
    changelog: { source: 'CHANGELOG', completeness: 'COMPLETE', pagesRead: 1, items: 9, failures: [] }
  },
  evaluations: [
    {
      key: 'sample-key-1',
      issueId: '10051',
      issueKey: 'CHG-2',
      policyId: 'change-approval-chg',
      policyVersion: 1,
      ruleId: 'cab-before-implement',
      gateEventId: '10230:0',
      policy: {
        hash: '38ea8d1a26c8',
        name: 'Change approval (CHG)',
        ruleDisplay: 'Authorize approval before Implementing',
        effectiveFromMs: Date.UTC(2026, 0, 1),
        publishedAtMs: Date.UTC(2026, 11, 22, 3, 0, 0)
      },
      gateAtMs: GATE_MS,
      gateActorType: 'PERSON',
      verdict: 'NON_COMPLIANT',
      reason: 'GATE_BEFORE_APPROVAL',
      reasonText: 'Work started before the approval was complete.',
      final: true,
      evidence: [
        { kind: 'CHANGELOG', id: '10230', atMs: GATE_MS, note: 'Entered the guarded status' },
        { kind: 'APPROVAL', id: '31', atMs: APPROVED_MS, note: 'Authorize: approved' }
      ],
      toleranceMs: 2000,
      reevaluateAtMs: null,
      retrievedAtMs: Date.UTC(2026, 11, 22, 9, 0, 1),
      engineVersion: '0.1.0',
      retrieval: { stable: true, issue: 'COMPLETE', approvals: 'COMPLETE', changelog: 'COMPLETE' }
    }
  ],
  notApplicable: [
    {
      policyId: 'change-approval-chg',
      ruleId: 'cab-before-implement',
      gateEventId: null,
      gateAtMs: null,
      reason: 'NO_POLICY_VERSION_AT_GATE_TIME',
      reasonText: 'No policy was in force at that time.'
    }
  ]
};
