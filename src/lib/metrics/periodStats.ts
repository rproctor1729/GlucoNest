import { calculateDetailedTIR } from '../../utils/tirCalculator';
import type { ResolvedPeriod } from './periods';

// Statistics for a selected period, with explicit rules for when a number may be shown.
// Continuous sensor data gets time-based metrics only when coverage is adequate.
// Intermittent manual readings get "share of recorded readings" instead, which never
// implies continuous coverage. Nothing here interprets a result or advises treatment.

export const MIN_COVERAGE_PERCENT = 70;
export const MIN_COVERAGE_MINUTES_TODAY = 120;
export const MIN_COVERAGE_MINUTES_MULTI_DAY = 24 * 60;
export const MIN_DAYS_FOR_GMI = 14;
export const CONTINUOUS_MAX_MEDIAN_GAP_MINUTES = 20;
export const CONTINUOUS_MIN_READINGS = 12;

export interface StatsReading {
  value: number;
  timestamp: string;
  isDemo?: boolean;
  source?: 'nightscout' | 'csv' | 'manual';
}

export type StatsKind = 'none' | 'intermittent' | 'continuous';

export interface PeriodStats {
  kind: StatsKind;
  period: ResolvedPeriod;
  readingCount: number;
  /** Continuous data only: share of the period covered by usable intervals. */
  coveragePercent: number | null;
  coverageMinutes: number;
  /** True when the numbers meet the coverage rules for interpretation. */
  interpretable: boolean;
  target: { low: number; high: number };
  /** Time-based percentages. Continuous and interpretable only. */
  timeInRange: { inRange: number; below: number; above: number } | null;
  /** Percent of recorded readings. Intermittent only. */
  recordedShare: { inRange: number; below: number; above: number } | null;
  mean: number | null;
  min: number | null;
  max: number | null;
  cv: number | null;
  gmi: number | null;
  /** Plain-language reasons a metric is not shown. */
  withheld: string[];
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function selectPeriodReadings<T extends StatsReading>(
  readings: readonly T[],
  period: ResolvedPeriod,
  includeSample = false
): T[] {
  const seen = new Set<number>();
  return readings
    .filter((reading) => {
      if (!includeSample && reading.isDemo) return false;
      if (!Number.isFinite(reading.value) || reading.value < 20 || reading.value > 600) return false;
      const time = Date.parse(reading.timestamp);
      if (!Number.isFinite(time) || time < period.start || time > period.end) return false;
      if (seen.has(time)) return false;
      seen.add(time);
      return true;
    })
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
}

export function computePeriodStats(
  readings: readonly StatsReading[],
  period: ResolvedPeriod,
  target: { low: number; high: number },
  options: { includeSample?: boolean } = {}
): PeriodStats {
  const selected = selectPeriodReadings(readings, period, options.includeSample);
  const base: PeriodStats = {
    kind: 'none', period, readingCount: selected.length, coveragePercent: null, coverageMinutes: 0,
    interpretable: false, target, timeInRange: null, recordedShare: null,
    mean: null, min: null, max: null, cv: null, gmi: null, withheld: [],
  };
  if (selected.length === 0) {
    return { ...base, withheld: ['No glucose readings in this period.'] };
  }

  const times = selected.map((reading) => Date.parse(reading.timestamp));
  const gaps = times.slice(1).map((time, index) => (time - times[index]) / 60000);
  // Cadence alone cannot establish sensor provenance. Unknown, manual and CSV
  // sources are treated as intermittent, even if they were entered five minutes apart.
  const sensorOnly = selected.every(reading => reading.source === 'nightscout' ||
    (options.includeSample && reading.isDemo));
  const continuous = sensorOnly && selected.length >= CONTINUOUS_MIN_READINGS && median(gaps) <= CONTINUOUS_MAX_MEDIAN_GAP_MINUTES;
  const values = selected.map((reading) => reading.value);

  if (!continuous) {
    const below = values.filter((v) => v < target.low).length;
    const above = values.filter((v) => v > target.high).length;
    const exact = [below, values.length - below - above, above].map(count => count / values.length * 100);
    const rounded = exact.map(Math.floor);
    const order = exact.map((pct, index) => ({ index, remainder: pct - rounded[index] }))
      .sort((a, b) => b.remainder - a.remainder);
    const remaining = 100 - rounded.reduce((sum, pct) => sum + pct, 0);
    for (const { index } of order.slice(0, remaining)) rounded[index] += 1;
    const [belowPct, inRangePct, abovePct] = rounded;
    return {
      ...base,
      kind: 'intermittent',
      recordedShare: { below: belowPct, above: abovePct, inRange: inRangePct },
      mean: Math.round(values.reduce((sum, v) => sum + v, 0) / values.length),
      min: Math.min(...values),
      max: Math.max(...values),
      withheld: [
        `Based on ${values.length} recorded reading${values.length === 1 ? '' : 's'}, not continuous monitoring. Time in range, GMI and variability need continuous sensor data, so they are not shown.`,
      ],
    };
  }

  const tir = calculateDetailedTIR(selected, target.low, target.high);
  const elapsedMinutes = Math.max(1, (period.end - period.start) / 60000);
  const coveragePercent = Math.min(100, Math.round((tir.coverageMinutes / elapsedMinutes) * 100));
  const isToday = period.id === 'today';
  const minMinutes = isToday ? MIN_COVERAGE_MINUTES_TODAY : MIN_COVERAGE_MINUTES_MULTI_DAY;
  const interpretable = coveragePercent >= MIN_COVERAGE_PERCENT && tir.coverageMinutes >= minMinutes;
  const withheld: string[] = [];

  if (!interpretable) {
    withheld.push(
      `Only ${coveragePercent}% of this period has readings. Time in range and variability need at least ${MIN_COVERAGE_PERCENT}% coverage, so they are not shown.`
    );
  }
  const cvShown = interpretable && !isToday && tir.hasSufficientVariabilityData;
  const gmiShown = interpretable && period.days >= MIN_DAYS_FOR_GMI && tir.hasSufficientGmiData;
  if (interpretable && isToday) withheld.push('Variability and GMI are shown for longer periods, not for a single day.');
  if (interpretable && !isToday && !gmiShown) {
    withheld.push(`GMI needs at least ${MIN_DAYS_FOR_GMI} days of data with ${MIN_COVERAGE_PERCENT}% coverage.`);
  }

  return {
    ...base,
    kind: 'continuous',
    coveragePercent,
    coverageMinutes: tir.coverageMinutes,
    interpretable,
    timeInRange: interpretable
      ? { inRange: tir.inRangePercent, below: tir.timeBelowRangePercent, above: tir.timeAboveRangePercent }
      : null,
    mean: tir.hasSufficientVariabilityData ? tir.meanGlucose : null,
    min: tir.minReading,
    max: tir.maxReading,
    cv: cvShown ? tir.coefficientOfVariation : null,
    gmi: gmiShown ? tir.gmiPercent : null,
    withheld,
  };
}
