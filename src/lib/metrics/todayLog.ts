import type { ActivityLogEntry, GlucoseReading, InsulinLogEntry, MealLogEntry } from '../../types';
import { isSameLocalDay } from '../../utils/today';

// What the user has logged today. These are counts of entries, not a statement of
// everything eaten, taken or done: logs can be incomplete.

export interface TodayLogSummary {
  mealCount: number;
  carbsEstimateGrams: number;
  insulinEntryCount: number;
  activityMinutes: number;
  manualGlucoseChecks: number;
  hasAnyLogs: boolean;
}

export const INCOMPLETE_LOG_NOTE =
  'These totals only include what you have logged. They may not reflect everything you ate, did or took today.';

export function summarizeTodayLog(
  sources: {
    readings: readonly GlucoseReading[];
    meals: readonly MealLogEntry[];
    insulinLogs: readonly InsulinLogEntry[];
    activityLogs: readonly ActivityLogEntry[];
  },
  now: Date = new Date(),
  includeSample = false
): TodayLogSummary {
  const today = (record: { timestamp: string; isDemo?: boolean }) =>
    (includeSample || !record.isDemo) &&
    Date.parse(record.timestamp) <= now.getTime() &&
    isSameLocalDay(record.timestamp, now);

  const meals = sources.meals.filter(today);
  const insulin = sources.insulinLogs.filter(today);
  const activity = sources.activityLogs.filter(today);
  const checks = sources.readings.filter((reading) => reading.source === 'manual' && today(reading));

  return {
    mealCount: meals.length,
    carbsEstimateGrams: Math.round(meals.reduce((sum, meal) => sum + (Number.isFinite(meal.totalCarbs) ? meal.totalCarbs : 0), 0)),
    insulinEntryCount: insulin.length,
    activityMinutes: Math.round(activity.reduce((sum, a) => sum + (Number.isFinite(a.durationMinutes) ? a.durationMinutes : 0), 0)),
    manualGlucoseChecks: checks.length,
    hasAnyLogs: meals.length + insulin.length + activity.length + checks.length > 0,
  };
}
