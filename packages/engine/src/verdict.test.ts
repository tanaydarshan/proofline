import { describe, expect, it } from 'vitest';
import {
  Reason,
  REASON_CODES,
  VERDICTS,
  isFinalVerdict,
  preflightText,
  reasonText,
  verdictOf,
  type ReasonCode,
  type Verdict,
} from './verdict.js';

// Blueprint 5.1 (25 codes), the three required-step codes from plan U3 and the eight pre-flight codes from plan U2 and U3.
const EXPECTED: Record<Verdict, ReasonCode[]> = {
  COMPLIANT: [
    Reason.APPROVED_BEFORE_GATE,
    Reason.APPROVED_WITHIN_WINDOW,
    Reason.REQUIRED_STEP_BEFORE_GATE,
    Reason.PREFLIGHT_APPROVED,
    Reason.PREFLIGHT_STEP_DONE,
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
    Reason.PREFLIGHT_APPROVAL_PENDING,
    Reason.PREFLIGHT_APPROVAL_DECLINED,
    Reason.PREFLIGHT_APPROVAL_NOT_FOUND,
    Reason.PREFLIGHT_STEP_MISSING,
    Reason.PREFLIGHT_STEP_NOT_TAKEN,
    Reason.PREFLIGHT_APPROVED_BEFORE_STEP,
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
    expect(expected).toHaveLength(36);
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

  it('never lets a pre-flight code mean NON_COMPLIANT', () => {
    const preflight = REASON_CODES.filter((code) => code.startsWith('PREFLIGHT_'));
    expect(preflight).toHaveLength(8);
    for (const code of preflight) expect(verdictOf(code)).not.toBe('NON_COMPLIANT');
  });
});

describe('preflightText', () => {
  const utc = (ms: number) => new Date(ms).toISOString().slice(11, 16);
  const facts = { approvalName: 'CAB approval', approvalCompletedAtMs: Date.UTC(2026, 11, 22, 10, 30) };

  it.each([
    [Reason.PREFLIGHT_APPROVED, 'Ready to start: CAB approval complete at 10:30'],
    [Reason.PREFLIGHT_APPROVAL_PENDING, 'Not ready yet: CAB approval is pending'],
    [Reason.PREFLIGHT_APPROVAL_NOT_FOUND, 'Not ready yet: no CAB approval found'],
    [Reason.PREFLIGHT_APPROVAL_DECLINED, 'Not ready yet: CAB approval was declined'],
    [Reason.PREFLIGHT_STEP_NOT_TAKEN, 'Not ready yet: the step before CAB approval has not happened'],
    [Reason.PREFLIGHT_APPROVED_BEFORE_STEP, 'Not ready yet: CAB approval was given before an earlier step it must follow'],
  ])('says %s in the plan wording', (reason, sentence) => {
    expect(preflightText(reason, facts, utc)).toBe(sentence);
  });

  it('says it cannot tell when the read does not settle it, never that it is non-compliant', () => {
    expect(preflightText(Reason.APPROVAL_RETRIEVAL_INCOMPLETE, facts, utc)).toBe(
      "Can't tell yet: Only some of the approvals could be read.",
    );
  });

  it('says the step wording without needing an approval name', () => {
    expect(preflightText(Reason.PREFLIGHT_STEP_DONE, null, utc)).toBe('Ready to start: the required earlier step is done');
    expect(preflightText(Reason.PREFLIGHT_STEP_MISSING, undefined, utc)).toBe(
      'Not ready yet: the required earlier step has not happened',
    );
  });

  it('copes with a missing completion time', () => {
    expect(preflightText(Reason.PREFLIGHT_APPROVED, { ...facts, approvalCompletedAtMs: null }, utc)).toBe(
      'Ready to start: CAB approval complete',
    );
  });
});

