// Pure helpers that describe how current and how complete Nightscout data is.
// Nothing here changes readings; it only labels them so stale data is never
// presented as the current glucose.

export type FreshnessLevel = 'current' | 'delayed' | 'stale' | 'unavailable';

export interface Freshness {
  level: FreshnessLevel;
  ageMinutes: number | null;
  /** Short plain-language text, never relying on colour alone. */
  label: string;
}

/** CGM values normally arrive every 5 minutes. */
export const CURRENT_MAX_MINUTES = 10;
export const DELAYED_MAX_MINUTES = 30;

export function describeFreshness(latestTimestamp: string | null | undefined, now: number): Freshness {
  const time = latestTimestamp ? Date.parse(latestTimestamp) : NaN;
  if (!Number.isFinite(time)) {
    return { level: 'unavailable', ageMinutes: null, label: 'No reading time available' };
  }
  if (time > now) {
    return { level: 'unavailable', ageMinutes: null, label: 'Reading time is in the future. Check device clocks.' };
  }
  const ageMinutes = Math.floor((now - time) / 60000);
  if (ageMinutes <= CURRENT_MAX_MINUTES) {
    return { level: 'current', ageMinutes, label: ageMinutes < 1 ? 'Updated just now' : `Updated ${ageMinutes} min ago` };
  }
  if (ageMinutes <= DELAYED_MAX_MINUTES) {
    return { level: 'delayed', ageMinutes, label: `Delayed: last reading ${ageMinutes} min ago` };
  }
  return { level: 'stale', ageMinutes, label: `Old reading: ${formatAge(ageMinutes)} ago. Not your current glucose` };
}

export function formatAge(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ${minutes % 60} min`;
  return `${Math.floor(hours / 24)} days`;
}

export interface Coverage {
  count: number;
  first: string | null;
  last: string | null;
  /** Hours between the oldest and newest reading. */
  spanHours: number;
}

export function describeCoverage(readings: readonly { timestamp: string }[]): Coverage {
  const times = readings.map((r) => Date.parse(r.timestamp)).filter(Number.isFinite);
  if (times.length === 0) return { count: 0, first: null, last: null, spanHours: 0 };
  const first = Math.min(...times);
  const last = Math.max(...times);
  return {
    count: times.length,
    first: new Date(first).toISOString(),
    last: new Date(last).toISOString(),
    spanHours: Math.round(((last - first) / 3600000) * 10) / 10,
  };
}

export interface DiagnosticsLike {
  malformed: number; missingTimestamp: number; invalidValue: number;
  futureDated: number; duplicates: number; reordered: boolean;
}

/** Plain-language notes for anything that was set aside. Empty when the data was clean. */
export function describeDiagnostics(d: DiagnosticsLike): string[] {
  const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;
  const notes: string[] = [];
  if (d.invalidValue) notes.push(`${plural(d.invalidValue, 'reading')} with an invalid glucose value ${d.invalidValue === 1 ? 'was' : 'were'} ignored.`);
  if (d.missingTimestamp) notes.push(`${plural(d.missingTimestamp, 'reading')} without a usable time ${d.missingTimestamp === 1 ? 'was' : 'were'} ignored.`);
  if (d.futureDated) notes.push(`${plural(d.futureDated, 'reading')} dated in the future ${d.futureDated === 1 ? 'was' : 'were'} ignored. Check the date and time on the device that uploads to Nightscout.`);
  if (d.duplicates) notes.push(`${plural(d.duplicates, 'duplicate reading')} ${d.duplicates === 1 ? 'was' : 'were'} merged.`);
  if (d.malformed) notes.push(`${plural(d.malformed, 'unreadable entry')} ${d.malformed === 1 ? 'was' : 'were'} skipped.`);
  if (d.reordered) notes.push('Nightscout returned readings out of time order; they were sorted by time.');
  return notes;
}
