'use client';

import React, { useMemo } from 'react';
import { useApp } from '@/context/AppContext';
import { INCOMPLETE_LOG_NOTE, summarizeTodayLog } from '@/lib/metrics/todayLog';

// What you have logged today. Counts entries only; incomplete logs are never presented
// as total daily intake or insulin use.
export default function TodayCard() {
  const { readings, meals, insulinLogs, activityLogs, dataSource } = useApp();
  const isSample = dataSource === 'demo';

  const summary = useMemo(
    () => summarizeTodayLog({ readings, meals, insulinLogs, activityLogs }, new Date(), false),
    [readings, meals, insulinLogs, activityLogs]
  );

  const stats = [
    { label: 'Meals logged', value: String(summary.mealCount) },
    { label: 'Estimated carbs logged', value: `${summary.carbsEstimateGrams} g` },
    { label: 'Insulin entries', value: String(summary.insulinEntryCount) },
    { label: 'Activity', value: `${summary.activityMinutes} min` },
    { label: 'Manual glucose checks', value: String(summary.manualGlucoseChecks) },
  ];

  return (
    <section aria-labelledby="today-title" className="nest-card p-5 sm:p-6 space-y-4">
      <div>
        <p className="eyebrow">Logged today</p>
        <h2 id="today-title" className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          {summary.hasAnyLogs ? 'Your entries so far' : 'Nothing logged yet today'}
        </h2>
        {isSample && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Your own logs only. Sample data is not counted.</p>}
      </div>
      <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-slate-200/70 bg-white/70 p-3 dark:border-white/5 dark:bg-white/[0.03]">
            <dt className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">{stat.label}</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{stat.value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">{INCOMPLETE_LOG_NOTE}</p>
    </section>
  );
}
