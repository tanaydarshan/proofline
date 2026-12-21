import { describe, expect, it } from 'vitest';
import { parseJiraTimestamp } from './time.js';

const TEN_THIRTY_UTC = Date.UTC(2026, 11, 22, 10, 30, 0, 0);

describe('parseJiraTimestamp', () => {
  it('reads Z, +HH:MM and +HHMM as the same instant', () => {
    expect(parseJiraTimestamp('2026-12-22T10:30:00.000Z')).toBe(TEN_THIRTY_UTC);
    expect(parseJiraTimestamp('2026-12-22T16:00:00.000+05:30')).toBe(TEN_THIRTY_UTC);
    expect(parseJiraTimestamp('2026-12-22T16:00:00.000+0530')).toBe(TEN_THIRTY_UTC);
    expect(parseJiraTimestamp('2026-12-22T02:30:00.000-0800')).toBe(TEN_THIRTY_UTC);
  });

  it('keeps milliseconds and accepts a missing fraction', () => {
    expect(parseJiraTimestamp('2026-12-22T10:30:00.007Z')).toBe(TEN_THIRTY_UTC + 7);
    expect(parseJiraTimestamp('2026-12-22T10:30:00.5Z')).toBe(TEN_THIRTY_UTC + 500);
    expect(parseJiraTimestamp('2026-12-22T10:30:00Z')).toBe(TEN_THIRTY_UTC);
  });

  it('accepts a leap day only in a leap year', () => {
    expect(parseJiraTimestamp('2028-02-29T00:00:00Z')).toBe(Date.UTC(2028, 1, 29));
    expect(parseJiraTimestamp('2026-02-29T00:00:00Z')).toBeNull();
  });

  it.each([
    '2026-13-01T00:00:00Z',
    '2026-04-31T00:00:00Z',
    '2026-12-22T24:00:00Z',
    '2026-12-22T10:60:00Z',
    '2026-12-22T10:30:60Z',
    '2026-12-22T10:30:00+2400',
    '2026-12-22T10:30:00+0560',
    '2026-12-22T10:30:00',
    '2026-12-22',
    '22/12/2026 10:30',
    '',
  ])('returns null for %j', (raw) => {
    expect(parseJiraTimestamp(raw)).toBeNull();
  });

  it('returns null for a missing value', () => {
    expect(parseJiraTimestamp(null)).toBeNull();
    expect(parseJiraTimestamp(undefined)).toBeNull();
  });
});
