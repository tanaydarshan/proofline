// Validation for Rovo action inputs. Rovo fills these from free text, so never trust them:
// anything that reaches a URL or a JQL string must match these patterns first.

const PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,49}$/;
const ISSUE_KEY = /^[A-Z][A-Z0-9_]{1,49}-[1-9]\d{0,9}$/;

export const DEFAULT_DAYS = 7;
export const MAX_DAYS = 90;

export function normaliseIssueKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toUpperCase();
  return ISSUE_KEY.test(key) ? key : null;
}

export function normaliseProjectKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toUpperCase();
  return PROJECT_KEY.test(key) ? key : null;
}

/** Whole days to look back: default 7, clamped to 1..90. Accepts numbers and numeric strings. */
export function normaliseDays(raw: unknown): number {
  const value = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_DAYS;
  return Math.min(MAX_DAYS, Math.max(1, Math.round(value)));
}
