import type { ActivityLogEntry, InsulinLogEntry, MealLogEntry } from '../../types';

// Turns the user's own logs into chart markers. Records are only read, never copied.

export type ChartEventKind = 'meal' | 'insulin' | 'activity' | 'hypo-treatment';

export interface ChartEvent {
  id: string;
  kind: ChartEventKind;
  timestamp: string;
  time: number;
  /** Short symbol so markers are not distinguished by colour alone. */
  symbol: string;
  kindLabel: string;
  title: string;
  detail: string;
}

export const EVENT_KIND_INFO: Record<ChartEventKind, { symbol: string; label: string }> = {
  meal: { symbol: 'M', label: 'Meal' },
  insulin: { symbol: 'I', label: 'Insulin entry' },
  activity: { symbol: 'A', label: 'Activity' },
  'hypo-treatment': { symbol: 'L', label: 'Low treatment' },
};

interface EventSources {
  meals: readonly MealLogEntry[];
  insulinLogs: readonly InsulinLogEntry[];
  activityLogs: readonly ActivityLogEntry[];
}

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function buildChartEvents(
  sources: EventSources,
  startMs: number,
  endMs: number,
  includeSample = false
): ChartEvent[] {
  const inWindow = (iso: string, isDemo?: boolean) => {
    if (!includeSample && isDemo) return false;
    const time = Date.parse(iso);
    return Number.isFinite(time) && time >= startMs && time <= endMs;
  };
  const events: ChartEvent[] = [];

  for (const meal of sources.meals) {
    if (!inWindow(meal.timestamp, meal.isDemo)) continue;
    const kind: ChartEventKind = meal.mealType === 'hypo-treatment' ? 'hypo-treatment' : 'meal';
    events.push({
      id: `meal-${meal.id}`, kind, timestamp: meal.timestamp, time: Date.parse(meal.timestamp),
      symbol: EVENT_KIND_INFO[kind].symbol, kindLabel: EVENT_KIND_INFO[kind].label,
      title: meal.name || EVENT_KIND_INFO[kind].label,
      detail: `${cap(meal.mealType.replace('-', ' '))}. Estimated carbohydrate: ${meal.totalCarbs} g.${meal.notes ? ` Note: ${meal.notes}` : ''}`,
    });
  }
  for (const insulin of sources.insulinLogs) {
    if (!inWindow(insulin.timestamp, insulin.isDemo)) continue;
    events.push({
      id: `insulin-${insulin.id}`, kind: 'insulin', timestamp: insulin.timestamp, time: Date.parse(insulin.timestamp),
      symbol: EVENT_KIND_INFO.insulin.symbol, kindLabel: EVENT_KIND_INFO.insulin.label,
      title: `${cap(insulin.type)} insulin entry`,
      detail: `Recorded by you: ${insulin.units} unit${insulin.units === 1 ? '' : 's'}${insulin.brandName ? `, ${insulin.brandName}` : ''}.${insulin.notes ? ` Note: ${insulin.notes}` : ''}`,
    });
  }
  for (const activity of sources.activityLogs) {
    if (!inWindow(activity.timestamp, activity.isDemo)) continue;
    events.push({
      id: `activity-${activity.id}`, kind: 'activity', timestamp: activity.timestamp, time: Date.parse(activity.timestamp),
      symbol: EVENT_KIND_INFO.activity.symbol, kindLabel: EVENT_KIND_INFO.activity.label,
      title: cap(activity.type),
      detail: `${activity.durationMinutes} minutes, ${activity.intensity} intensity.${activity.notes ? ` Note: ${activity.notes}` : ''}`,
    });
  }
  return events.sort((a, b) => a.time - b.time);
}

/** Index of the reading closest in time to `time`, or -1 when there are none. */
export function nearestIndex(times: readonly number[], time: number): number {
  let best = -1;
  let bestDistance = Infinity;
  times.forEach((candidate, index) => {
    const distance = Math.abs(candidate - time);
    if (distance < bestDistance) { best = index; bestDistance = distance; }
  });
  return best;
}
