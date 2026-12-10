// Reporting periods for the My Day statistics. All boundaries use the device's local time.

export type PeriodId = 'today' | '7d' | '14d' | '30d' | 'custom';

export interface CustomRangeInput {
  /** Local calendar dates as YYYY-MM-DD, both inclusive. */
  startDate: string;
  endDate: string;
}

export interface ResolvedPeriod {
  id: PeriodId;
  start: number;
  end: number;
  days: number;
  label: string;
}

export const PERIOD_OPTIONS: ReadonlyArray<{ id: PeriodId; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 days' },
  { id: '14d', label: 'Last 14 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'custom', label: 'Custom range' },
];

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_CUSTOM_DAYS = 366;

function parseLocalDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  // Reject rollovers such as 2026-02-31.
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

/** A readable reason the custom range cannot be used, or null when it is valid. */
export function validateCustomRange(range: CustomRangeInput | undefined, now: number): string | null {
  if (!range?.startDate || !range?.endDate) return 'Choose a start and an end date.';
  const start = parseLocalDate(range.startDate);
  const end = parseLocalDate(range.endDate);
  if (!start || !end) return 'Enter valid dates.';
  if (start.getTime() > now) return 'The start date cannot be in the future.';
  if (end.getTime() < start.getTime()) return 'The end date must be on or after the start date.';
  if ((end.getTime() - start.getTime()) / DAY_MS + 1 > MAX_CUSTOM_DAYS) return `Choose a range of ${MAX_CUSTOM_DAYS} days or fewer.`;
  return null;
}

export function resolvePeriod(id: PeriodId, now: number, custom?: CustomRangeInput): ResolvedPeriod | null {
  if (id === 'today') {
    const midnight = new Date(now);
    midnight.setHours(0, 0, 0, 0);
    return { id, start: midnight.getTime(), end: now, days: (now - midnight.getTime()) / DAY_MS, label: 'Today so far' };
  }
  if (id === 'custom') {
    if (validateCustomRange(custom, now)) return null;
    const start = parseLocalDate(custom!.startDate)!;
    const endDay = parseLocalDate(custom!.endDate)!;
    const end = Math.min(now, new Date(endDay.getFullYear(), endDay.getMonth(), endDay.getDate() + 1).getTime() - 1);
    return { id, start: start.getTime(), end, days: (end - start.getTime()) / DAY_MS, label: `${custom!.startDate} to ${custom!.endDate}` };
  }
  const days = id === '7d' ? 7 : id === '14d' ? 14 : 30;
  return { id, start: now - days * DAY_MS, end: now, days, label: `Last ${days} days` };
}
