import { describe, expect, it } from 'vitest';
import {
  Reason,
  REASON_CODES,
  VERDICTS,
  isFinalVerdict,
  reasonText,
  verdictOf,
  type ReasonCode,
  type Verdict,
} from './verdict.js';

// Blueprint 5.1 (25 codes), the three required-step codes from plan U3 and the seven pre-flight codes (U2).
const EXPECTED: Record<Verdict, ReasonCode[]> = {
  COMPLIANT: [
    Reason.APPROVED_BEFORE_GATE,
    Reason.APPROVED_WITHIN_WINDOW,
    Reason.REQUIRED_STEP_BEFORE_GATE,
    Reason.READY_APPROVED,
    Reason.READY_WITHIN_WINDOW,
    Reason.READY_STEP_DONE,
  ],
  NON_COMPLIANT: [
    Reason.GATE_BEFORE_APPROVAL,
    Reason.APPROVAL_NOT_COMPLETED_AT_GATE,
    Reason.APPROVED_AFTER_WINDOW,
    Reason.WINDOW_EXPIRED_WITHOUT_APPROVAL,
    Reason.APPROVAL_PREDATES_ANCHOR,
    Reason.ANCHOR_NEVER_OCCURRED,
    Reason.REQUIRED_STEP_SKIPPED,
  ],
  INCONCLUSIVE: [
    Reason.APPROVAL_ABSENT_UNPROVEN,
    Reason.APPROVAL_UNREADABLE,
    Reason.APPROVAL_RETRIEVAL_INCOMPLETE,
    Reason.CHANGELOG_INCOMPLETE,
    Reason.ANCHOR_UNOBSERVABLE,
    Reason.ORDERING_AMBIGUOUS,
    Reason.TIMESTAMP_MISSING,
    Reason.GATE_TIME_UNKNOWN,
    Reason.INITIAL_STATUS_UNKNOWN,
    Reason.SCOPE_UNRESOLVABLE,
    Reason.WINDOW_OPEN,
    Reason.UNSCANNABLE,
    Reason.SCAN_PARTIAL,
    Reason.DATA_CHANGED_DURING_READ,
    Reason.REQUIRED_STEP_UNOBSERVABLE,
    Reason.NOT_READY_PENDING,
    Reason.NOT_READY_DECLINED,
    Reason.NOT_READY_NO_APPROVAL,
    Reason.NOT_READY_STEP_MISSING,
  ],
  NOT_APPLICABLE: [
    Reason.OUT_OF_SCOPE,
    Reason.NO_POLICY_VERSION_AT_GATE_TIME,
    Reason.NO_GATE_EVENT,
  ],
};

describe('reason code table', () => {
  it('maps every code to the blueprint verdict', () => {
    for (const verdict of VERDICTS) {
      for (const code of EXPECTED[verdict]) {
        expect(verdictOf(code), code).toBe(verdict);
      }
    }
  });

  it('is closed: exactly the expected codes, each once', () => {
    const expected = VERDICTS.flatMap((verdict) => EXPECTED[verdict]);
    expect(expected).toHaveLength(35);
    expect([...REASON_CODES].sort()).toEqual([...expected].sort());
  });

  it('names each constant after its own code', () => {
    for (const [name, code] of Object.entries(Reason)) {
      expect(code).toBe(name);
    }
  });

  it('gives every code its own plain-language text without the banned word', () => {
    const texts = REASON_CODES.map(reasonText);
    for (const text of texts) {
      expect(text.length).toBeGreaterThan(10);
      expect(text).not.toMatch(/bypass|_/i);
    }
    expect(new Set(texts).size).toBe(texts.length);
  });

  it('treats only COMPLIANT and NON_COMPLIANT as final', () => {
    expect(VERDICTS.filter(isFinalVerdict)).toEqual(['COMPLIANT', 'NON_COMPLIANT']);
  });
});
