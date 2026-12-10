'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { convertGlucose, formatUnitLabel } from '@/utils/glucoseUtils';
import {
  PERIOD_OPTIONS,
  resolvePeriod,
  validateCustomRange,
  type CustomRangeInput,
  type PeriodId,
} from '@/lib/metrics/periods';
import { computePeriodStats } from '@/lib/metrics/periodStats';
import TimeInRangeRing from './TimeInRangeRing';

const dateInput = 'h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white';

function localDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Selectable-period glucose statistics. A number appears only when the data supports it,
// and every withheld metric says why. Descriptive only; no advice is given.
export default function PeriodStatsPanel() {
  const { readings, targetRange, glucoseUnit, dataSource } = useApp();
  const [periodId, setPeriodId] = useState<PeriodId>('7d');
  const [now, setNow] = useState(() => Date.now());
  const [custom, setCustom] = useState<CustomRangeInput>(() => ({
    startDate: localDate(Date.now() - 6 * 86400000),
    endDate: localDate(Date.now()),
  }));

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isSample = dataSource === 'demo';
  const customError = periodId === 'custom' ? validateCustomRange(custom, now) : null;
  const period = useMemo(() => resolvePeriod(periodId, now, custom), [periodId, now, custom]);
  const stats = useMemo(
    () => (period ? computePeriodStats(readings, period, targetRange, { includeSample: isSample }) : null),
    [period, readings, targetRange, isSample]
  );

  const unit = formatUnitLabel(glucoseUnit);
  const glucose = (value: number | null) => (value === null ? '—' : `${convertGlucose(value, glucoseUnit)} ${unit}`);
  const percent = (value: number | undefined) => (value === undefined ? '—' : `${value}%`);
  const lowText = convertGlucose(targetRange.low, glucoseUnit);
  const highText = convertGlucose(targetRange.high, glucoseUnit);

  const timeRows = stats?.timeInRange
    ? [
        { label: 'Time in range', value: percent(stats.timeInRange.inRange), hint: `${lowText}–${highText} ${unit}` },
        { label: 'Time below range', value: percent(stats.timeInRange.below), hint: `under ${lowText} ${unit}` },
        { label: 'Time above range', value: percent(stats.timeInRange.above), hint: `over ${highText} ${unit}` },
      ]
    : stats?.recordedShare
      ? [
          { label: 'Readings in range', value: percent(stats.recordedShare.inRange), hint: `${lowText}–${highText} ${unit}` },
          { label: 'Readings below range', value: percent(stats.recordedShare.below), hint: `under ${lowText} ${unit}` },
          { label: 'Readings above range', value: percent(stats.recordedShare.above), hint: `over ${highText} ${unit}` },
        ]
      : [];

  const coverageText = !stats ? '—'
    : stats.kind === 'continuous' ? `${stats.coveragePercent}% of the period`
    : stats.kind === 'intermittent' ? `${stats.readingCount} recorded reading${stats.readingCount === 1 ? '' : 's'}, not continuous`
    : 'No readings';

  const otherRows = stats ? [
    { label: stats.kind === 'intermittent' ? 'Average of recorded readings' : 'Mean glucose', value: glucose(stats.mean) },
    { label: 'Variability (CV)', value: stats.cv === null ? '—' : `${stats.cv}%` },
    { label: 'GMI (estimated)', value: stats.gmi === null ? '—' : `${stats.gmi}%` },
    { label: 'Data coverage', value: coverageText },
  ] : [];

  return (
    <section className="nest-card p-5 sm:p-6 space-y-4" aria-labelledby="period-stats-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Glucose statistics</p>
          <h2 id="period-stats-title" className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            {period ? period.label : 'Choose a valid range'}
          </h2>
          {isSample && <p className="mt-1 text-xs font-semibold text-amber-800 dark:text-amber-300">Sample data. Not your own readings.</p>}
        </div>
        <div role="group" aria-label="Statistics period" className="flex flex-wrap gap-1 rounded-xl bg-slate-100 dark:bg-slate-900 p-1 text-xs">
          {PERIOD_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={periodId === option.id}
              onClick={() => setPeriodId(option.id)}
              className={`min-h-[40px] rounded-lg px-3 font-medium ${
                periodId === option.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {periodId === 'custom' && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
            From
            <input type="date" className={`${dateInput} mt-1 block`} value={custom.startDate} max={localDate(now)}
              onChange={(e) => setCustom((c) => ({ ...c, startDate: e.target.value }))} />
          </label>
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
            To
            <input type="date" className={`${dateInput} mt-1 block`} value={custom.endDate} max={localDate(now)}
              onChange={(e) => setCustom((c) => ({ ...c, endDate: e.target.value }))} />
          </label>
          {customError && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{customError}</p>}
        </div>
      )}

      {stats && stats.kind === 'none' && (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          No glucose readings in this period yet. Add readings in Quick Log or connect a data source, and statistics will appear here.
        </p>
      )}

      {stats && stats.kind !== 'none' && (
        <>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            {stats.kind === 'continuous' && (
              <TimeInRangeRing percent={stats.timeInRange ? stats.timeInRange.inRange : null} size={120} />
            )}
            <dl className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-3">
              {timeRows.map((row) => (
                <div key={row.label} className="rounded-xl border border-slate-200/70 bg-white/70 p-3 dark:border-white/5 dark:bg-white/[0.03]">
                  <dt className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">{row.label}</dt>
                  <dd className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900 dark:text-white">{row.value}</dd>
                  <dd className="text-[11px] text-slate-500 dark:text-slate-400">{row.hint}</dd>
                </div>
              ))}
              {timeRows.length === 0 && (
                <div className="sm:col-span-3 rounded-xl border border-slate-200/70 p-3 text-sm text-slate-600 dark:border-white/5 dark:text-slate-300">
                  Time-based percentages are not shown for this period.
                </div>
              )}
            </dl>
          </div>

          <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {otherRows.map((row) => (
              <div key={row.label} className="rounded-xl border border-slate-200/70 p-3 dark:border-white/5">
                <dt className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">{row.label}</dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{row.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}

      {stats && stats.withheld.length > 0 && stats.kind !== 'none' && (
        <ul className="list-disc space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-400">
          {stats.withheld.map((note) => <li key={note}>{note}</li>)}
        </ul>
      )}
      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Descriptive statistics for self-tracking. They are not medical advice. GMI is an estimate and is not the same as a laboratory HbA1c.
      </p>
    </section>
  );
}
