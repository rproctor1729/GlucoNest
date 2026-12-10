import type {
  ActivityLogEntry,
  GlucoseReading,
  InsulinLogEntry,
  MealLogEntry,
  NoteLogEntry,
} from '../../types';

// The My Diabetes Timeline is a VIEW over records that already exist. Nothing here is
// stored or copied: events are rebuilt from the source collections whenever they change,
// and each event only points back at its record (kind + sourceId).

export type TimelineKind =
  | 'glucose'
  | 'meal'
  | 'hypo-treatment'
  | 'insulin'
  | 'activity'
  | 'note'
  | 'sensor-change';

export const TIMELINE_KINDS: ReadonlyArray<{ kind: TimelineKind; label: string; symbol: string }> = [
  { kind: 'glucose', label: 'Glucose', symbol: 'G' },
  { kind: 'meal', label: 'Meals', symbol: 'M' },
  { kind: 'hypo-treatment', label: 'Low treatments', symbol: 'L' },
  { kind: 'insulin', label: 'Insulin', symbol: 'I' },
  { kind: 'activity', label: 'Activity', symbol: 'A' },
  { kind: 'note', label: 'Notes', symbol: 'N' },
  { kind: 'sensor-change', label: 'Sensor changes', symbol: 'S' },
];

export interface TimelineDetail { label: string; value: string }

export interface TimelineEvent {
  /** Meal, insulin and activity ids match the glucose chart markers (`meal-<id>` and so on). */
  id: string;
  kind: TimelineKind;
  timestamp: string;
  time: number;
  title: string;
  summary: string;
  details: TimelineDetail[];
  /** Id of the underlying record in its own collection. */
  sourceId: string;
  isSample: boolean;
  /** 'quick-log': edit in the Quick Log form. 'inline': edit in the timeline. null: not editable. */
  edit: 'quick-log' | 'inline' | null;
  canDelete: boolean;
  /** Glucose events only. Values stay in mg/dL; the screen converts to the chosen unit. */
  glucose?: { count: number; min: number; max: number; first: number; last: number; grouped: boolean };
}

export interface TimelineSources {
  /** Glucose readings to show: the user's own, and connected sensor data when present. */
  readings: readonly GlucoseReading[];
  meals: readonly MealLogEntry[];
  insulinLogs: readonly InsulinLogEntry[];
  activityLogs: readonly ActivityLogEntry[];
  notes: readonly NoteLogEntry[];
}

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const truncate = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

const ACTIVITY_TITLES: Record<ActivityLogEntry['type'], string> = {
  walk: 'Walking activity',
  run: 'Running activity',
  gym: 'Gym workout',
  cycling: 'Cycling activity',
  yoga: 'Yoga',
  sports: 'Sports activity',
  other: 'Activity',
};

export const NOTE_CATEGORY_LABELS: Record<NoteLogEntry['category'], string> = {
  general: 'General',
  sleep: 'Sleep',
  stress: 'Stress',
  illness: 'Illness',
  travel: 'Travel',
  'site-change': 'Sensor or site change',
};

export function buildTimeline(sources: TimelineSources, includeSample = false): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const visible = (record: { isDemo?: boolean }) => includeSample || !record.isDemo;
  const valid = (iso: string) => Number.isFinite(Date.parse(iso));

  // Glucose: the user's own entries stay individual. Sensor (continuous) readings are
  // summarised per hour so a CGM day stays readable; the hour can be expanded.
  const sensorByHour = new Map<number, GlucoseReading[]>();
  for (const reading of sources.readings) {
    if (!visible(reading) || !valid(reading.timestamp) || !Number.isFinite(reading.value)) continue;
    const time = Date.parse(reading.timestamp);
    if (reading.source === 'manual') {
      events.push({
        id: `glucose-${reading.id ?? reading.timestamp}`,
        kind: 'glucose', timestamp: reading.timestamp, time,
        title: 'Glucose reading recorded',
        summary: '',
        details: reading.notes ? [{ label: 'Note', value: reading.notes }] : [],
        sourceId: reading.id ?? reading.timestamp,
        isSample: Boolean(reading.isDemo),
        edit: null,
        canDelete: !reading.isDemo,
        glucose: { count: 1, min: reading.value, max: reading.value, first: reading.value, last: reading.value, grouped: false },
      });
    } else {
      // Local clock hour, so half-hour time zones (for example UTC+5:30) group correctly.
      const hour = new Date(time).setMinutes(0, 0, 0);
      sensorByHour.set(hour, [...(sensorByHour.get(hour) ?? []), reading]);
    }
  }
  for (const [hour, group] of sensorByHour) {
    const ordered = [...group].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
    const values = ordered.map((r) => r.value);
    const sample = ordered.every((r) => r.isDemo);
    events.push({
      id: `glucose-hour-${hour}`,
      kind: 'glucose', timestamp: ordered[0].timestamp, time: Date.parse(ordered[0].timestamp),
      title: ordered.length === 1 ? 'Sensor reading recorded' : `${ordered.length} sensor readings`,
      summary: '',
      details: [],
      sourceId: `hour-${hour}`,
      isSample: sample,
      edit: null,
      canDelete: false,
      glucose: {
        count: ordered.length, min: Math.min(...values), max: Math.max(...values),
        first: values[0], last: values[values.length - 1], grouped: ordered.length > 1,
      },
    });
  }

  for (const meal of sources.meals) {
    if (!visible(meal) || !valid(meal.timestamp)) continue;
    const low = meal.mealType === 'hypo-treatment';
    const itemNames = meal.items.map((item) => item.name).filter(Boolean);
    events.push({
      id: `meal-${meal.id}`,
      kind: low ? 'hypo-treatment' : 'meal', timestamp: meal.timestamp, time: Date.parse(meal.timestamp),
      title: low ? `Low treatment: ${meal.name}` : `${cap(meal.mealType.replace('-', ' '))}: ${meal.name}`,
      summary: `Estimated carbohydrate: ${meal.totalCarbs} g`,
      details: [
        { label: 'Estimated carbohydrate', value: `${meal.totalCarbs} g (your estimate)` },
        ...(itemNames.length > 1 ? [{ label: 'Items', value: itemNames.join(', ') }] : []),
        ...(meal.notes ? [{ label: 'Note', value: meal.notes }] : []),
      ],
      sourceId: meal.id,
      isSample: Boolean(meal.isDemo),
      edit: meal.isDemo ? null : 'quick-log',
      canDelete: !meal.isDemo,
    });
  }

  for (const insulin of sources.insulinLogs) {
    if (!visible(insulin) || !valid(insulin.timestamp)) continue;
    events.push({
      id: `insulin-${insulin.id}`,
      kind: 'insulin', timestamp: insulin.timestamp, time: Date.parse(insulin.timestamp),
      title: 'Insulin entry recorded',
      summary: `${cap(insulin.type)} insulin`,
      details: [
        { label: 'Type', value: cap(insulin.type) },
        { label: 'Recorded by you', value: `${insulin.units} unit${insulin.units === 1 ? '' : 's'}` },
        ...(insulin.brandName ? [{ label: 'Product', value: insulin.brandName }] : []),
        ...(insulin.notes ? [{ label: 'Note', value: insulin.notes }] : []),
      ],
      sourceId: insulin.id,
      isSample: Boolean(insulin.isDemo),
      edit: insulin.isDemo ? null : 'quick-log',
      canDelete: !insulin.isDemo,
    });
  }

  for (const activity of sources.activityLogs) {
    if (!visible(activity) || !valid(activity.timestamp)) continue;
    events.push({
      id: `activity-${activity.id}`,
      kind: 'activity', timestamp: activity.timestamp, time: Date.parse(activity.timestamp),
      title: ACTIVITY_TITLES[activity.type] ?? 'Activity',
      summary: `${activity.durationMinutes} min, ${activity.intensity}`,
      details: [
        { label: 'Duration', value: `${activity.durationMinutes} minutes` },
        { label: 'Intensity', value: cap(activity.intensity) },
        ...(activity.notes ? [{ label: 'Note', value: activity.notes }] : []),
      ],
      sourceId: activity.id,
      isSample: Boolean(activity.isDemo),
      edit: null,
      canDelete: !activity.isDemo,
    });
  }

  for (const note of sources.notes) {
    if (!visible(note) || !valid(note.timestamp)) continue;
    const sensor = note.category === 'site-change';
    events.push({
      id: `note-${note.id}`,
      kind: sensor ? 'sensor-change' : 'note', timestamp: note.timestamp, time: Date.parse(note.timestamp),
      title: sensor ? 'Sensor or site change' : `Note: ${truncate(note.content, 60)}`,
      summary: sensor ? truncate(note.content, 80) : NOTE_CATEGORY_LABELS[note.category],
      details: [
        { label: 'Category', value: NOTE_CATEGORY_LABELS[note.category] },
        { label: 'Note', value: note.content },
      ],
      sourceId: note.id,
      isSample: Boolean(note.isDemo),
      edit: note.isDemo ? null : 'inline',
      canDelete: !note.isDemo,
    });
  }

  return events.sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
}

/** YYYY-MM-DD in the device's local time. */
export function localDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function parseDateKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}

/** Calendar arithmetic, so daylight-saving changes never skip or repeat a day. */
export function shiftDateKey(key: string, deltaDays: number): string {
  const date = parseDateKey(key);
  if (!date) return key;
  return localDateKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + deltaDays).getTime());
}

export function eventsForDay(events: readonly TimelineEvent[], dateKey: string): TimelineEvent[] {
  return events.filter((event) => localDateKey(event.time) === dateKey);
}

export function filterByKinds(events: readonly TimelineEvent[], hidden: ReadonlySet<TimelineKind>): TimelineEvent[] {
  return events.filter((event) => !hidden.has(event.kind));
}

/** Count of events on each local date, used to hint which days have records. */
export function eventCountsByDate(events: readonly TimelineEvent[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const event of events) {
    const key = localDateKey(event.time);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** The most recent date on or before `today` that has any events, or null. */
export function latestDateWithEvents(events: readonly TimelineEvent[], todayKey: string): string | null {
  let best: string | null = null;
  for (const key of eventCountsByDate(events).keys()) {
    if (key <= todayKey && (best === null || key > best)) best = key;
  }
  return best;
}

/** Combine a chosen date with a "HH:MM" time into an ISO timestamp, or null when invalid. */
export function timestampFromDateAndTime(dateKey: string, hhmm: string): string | null {
  const date = parseDateKey(dateKey);
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!date || !match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes).toISOString();
}
