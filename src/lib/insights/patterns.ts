import { resolvePeriod } from '../metrics/periods';
import { computePeriodStats, selectPeriodReadings, type StatsReading } from '../metrics/periodStats';
import { INSIGHTS_DISCLAIMER, type Insight, type InsightsResult } from './types';

export const INSIGHT_WINDOW_DAYS = 14;
export const MIN_DAYS_WITH_READINGS = 5;
export const MIN_BLOCK_DAYS = 5;
export const MIN_PATTERN_DAYS = 3;
export const BLOCK_HOURS = 3;
export const CV_THRESHOLD = 36;

export interface InsightOptions {
  now: number;
  target: { low: number; high: number };
  /** Formats a mg/dL value in the person's unit, for example "3.9 mmol/L". */
  format?: (mgdl: number) => string;
}

const BLOCKS = 24 / BLOCK_HOURS;

function dateKey(time: number): string {
  const d = new Date(time);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function hourLabel(hour: number): string {
  const h = hour % 24;
  if (h === 0) return 'midnight';
  if (h === 12) return 'noon';
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`;
}

export function blockLabel(startBlock: number, endBlock: number): string {
  return `${hourLabel(startBlock * BLOCK_HOURS)} to ${hourLabel((endBlock + 1) * BLOCK_HOURS)}`;
}

interface BlockStats { days: Set<string>; lowDays: Set<string>; highDays: Set<string>; }

/** Group adjacent flagged block indexes into runs. */
function runs(flagged: number[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const block of [...flagged].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && block === last[1] + 1) last[1] = block;
    else out.push([block, block]);
  }
  return out;
}

export function detectInsights(readings: readonly StatsReading[], options: InsightOptions): InsightsResult {
  const fmt = options.format ?? ((v: number) => String(Math.round(v)));
  const { low, high } = options.target;
  const period = resolvePeriod('14d', options.now)!;
  const selected = selectPeriodReadings(readings, period, false);
  const allDays = new Set(selected.map((r) => dateKey(Date.parse(r.timestamp))));
  const empty = (reason: string): InsightsResult => ({
    status: 'insufficient', reason, insights: [], windowDays: INSIGHT_WINDOW_DAYS,
    daysWithReadings: allDays.size, readingCount: selected.length, disclaimer: INSIGHTS_DISCLAIMER,
  });

  if (selected.length === 0) return empty('No recorded readings in the last 14 days.');
  if (allDays.size < MIN_DAYS_WITH_READINGS) {
    return empty(`Patterns need readings on at least ${MIN_DAYS_WITH_READINGS} different days in the last ${INSIGHT_WINDOW_DAYS}. You have ${allDays.size}.`);
  }

  const blocks: BlockStats[] = Array.from({ length: BLOCKS }, () => ({ days: new Set(), lowDays: new Set(), highDays: new Set() }));
  for (const reading of selected) {
    const time = Date.parse(reading.timestamp);
    const block = Math.floor(new Date(time).getHours() / BLOCK_HOURS);
    const key = dateKey(time);
    blocks[block].days.add(key);
    if (reading.value < low) blocks[block].lowDays.add(key);
    if (reading.value > high) blocks[block].highDays.add(key);
  }

  const insights: Insight[] = [];
  const addRuns = (kind: 'recurring-low' | 'recurring-high', flagged: number[]) => {
    for (const [start, end] of runs(flagged)) {
      const days = new Set<string>();
      for (let b = start; b <= end; b++) {
        const set = kind === 'recurring-low' ? blocks[b].lowDays : blocks[b].highDays;
        set.forEach((d) => days.add(d));
      }
      const windowDays = new Set<string>();
      for (let b = start; b <= end; b++) blocks[b].days.forEach((d) => windowDays.add(d));
      const label = blockLabel(start, end);
      const below = kind === 'recurring-low';
      const threshold = below ? `below ${fmt(low)}` : `above ${fmt(high)}`;
      const share = days.size / windowDays.size;
      insights.push({
        id: `${kind}-${start}-${end}`,
        kind,
        title: below ? `Readings below your range, ${label}` : `Readings above your range, ${label}`,
        observation: `On ${days.size} of ${windowDays.size} days with readings between ${label}, at least one reading was ${threshold}.`,
        evidence: {
          facts: [
            `Your range: ${fmt(low)} to ${fmt(high)}.`,
            `${days.size} of ${windowDays.size} days with readings in this time window had a reading ${threshold}.`,
            `Based on the last ${INSIGHT_WINDOW_DAYS} days.`,
          ],
          dates: [...days].sort(),
        },
        strength: share >= 0.5 && days.size >= 4 ? 'consistent' : 'emerging',
      });
    }
  };

  const lowBlocks: number[] = [];
  const highBlocks: number[] = [];
  blocks.forEach((b, i) => {
    if (b.days.size < MIN_BLOCK_DAYS) return;
    if (b.lowDays.size >= MIN_PATTERN_DAYS && b.lowDays.size / b.days.size >= 0.25) lowBlocks.push(i);
    if (b.highDays.size >= 4 && b.highDays.size / b.days.size >= 0.5) highBlocks.push(i);
  });
  addRuns('recurring-low', lowBlocks);
  addRuns('recurring-high', highBlocks);

  const stats = computePeriodStats(selected, period, options.target);
  if (stats.kind === 'continuous' && stats.interpretable && stats.cv !== null && stats.cv > CV_THRESHOLD) {
    insights.push({
      id: 'variability',
      kind: 'variability',
      title: 'Readings varied widely',
      observation: `Glucose variability (CV) was ${stats.cv}% over the last ${INSIGHT_WINDOW_DAYS} days. A CV above ${CV_THRESHOLD}% is commonly used as the point where variability is described as high.`,
      evidence: {
        facts: [`CV ${stats.cv}% with ${stats.coveragePercent}% of the period covered by readings.`, `Mean ${fmt(stats.mean ?? 0)}.`],
        dates: [],
      },
      strength: 'consistent',
    });
  }

  if (stats.kind === 'continuous' && stats.coveragePercent !== null && stats.coveragePercent < 70) {
    insights.push({
      id: 'data-gaps',
      kind: 'data-gaps',
      title: 'Gaps in your readings',
      observation: `Readings cover ${stats.coveragePercent}% of the last ${INSIGHT_WINDOW_DAYS} days. Patterns above may miss what happened during the gaps.`,
      evidence: { facts: [`${stats.coveragePercent}% coverage; at least 70% is needed for time-in-range figures.`], dates: [] },
      strength: 'consistent',
    });
  }

  return {
    status: 'ok',
    reason: insights.length ? null : 'No repeated patterns stood out in the last 14 days.',
    insights, windowDays: INSIGHT_WINDOW_DAYS, daysWithReadings: allDays.size, readingCount: selected.length,
    disclaimer: INSIGHTS_DISCLAIMER,
  };
}
