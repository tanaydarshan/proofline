// Jira timestamp parsing. Anything that cannot be read exactly is null, never a guess.

import type { EpochMs } from './events.js';

const TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(?:Z|([+-])(\d{2}):?(\d{2}))$/;

export function parseJiraTimestamp(raw: string | null | undefined): EpochMs | null {
  const match = TIMESTAMP.exec(raw ?? '');
  if (!match) return null;

  const [, year, month, day, hour, minute, second, fraction = '', sign, offsetHour = '0', offsetMinute = '0'] = match;
  if (Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return null;
  if (Number(offsetHour) > 23 || Number(offsetMinute) > 59) return null;

  const local = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
    Number(fraction.padEnd(3, '0')),
  );
  // Date.UTC rolls an impossible date over (31 April becomes 1 May), so compare it back.
  if (new Date(local).toISOString().slice(0, 10) !== `${year}-${month}-${day}`) return null;

  const offsetMs = (Number(offsetHour) * 60 + Number(offsetMinute)) * 60_000;
  return sign === '-' ? local + offsetMs : local - offsetMs;
}
