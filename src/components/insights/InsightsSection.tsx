'use client';

import { useMemo } from 'react';
import { Activity, ArrowDown } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { convertGlucose, formatUnitLabel } from '@/utils/glucoseUtils';
import { computePeriodStats, selectPeriodReadings } from '@/lib/metrics/periodStats';
import { resolvePeriod } from '@/lib/metrics/periods';
import { foodObservations, describeObservation, FOOD_OBSERVATION_NOTE } from '@/lib/food/personalResponse';
import { detectInsights } from '@/lib/insights/patterns';

export default function InsightsSection() {
  const { readings, meals, glucoseUnit, dataSource, targetRange, setActiveSection } = useApp();
  const personalReadings = useMemo(() => dataSource === 'demo' ? [] : readings.filter(r => !r.isDemo && Date.parse(r.timestamp) <= Date.now()), [readings, dataSource]);
  const stats = useMemo(() => {
    const period = resolvePeriod('14d', Date.now())!;
    return computePeriodStats(selectPeriodReadings(personalReadings, period), period, targetRange);
  }, [personalReadings, targetRange]);
  const rangeShare = stats.timeInRange ?? stats.recordedShare;
  const observations = useMemo(() => foodObservations(meals, personalReadings), [meals, personalReadings]);
  const fmtUnit = (value: number) => `${convertGlucose(value, glucoseUnit)} ${formatUnitLabel(glucoseUnit)}`;
  const unit = formatUnitLabel(glucoseUnit);
  const fmt = (value: number) => convertGlucose(value, glucoseUnit);
  const patterns = useMemo(
    () => detectInsights(personalReadings, { now: Date.now(), target: targetRange, format: (v) => `${convertGlucose(v, glucoseUnit)} ${formatUnitLabel(glucoseUnit)}` }),
    [personalReadings, targetRange, glucoseUnit]
  );
  const metrics = [
    { label: 'Average glucose', value: stats.mean !== null ? `${fmt(stats.mean)} ${unit}` : '—', note: `${stats.readingCount} valid readings in the last 14 days.` },
    { label: stats.kind === 'intermittent' ? 'Recorded readings in range' : 'Time in your range', value: rangeShare ? `${rangeShare.inRange}%` : '—', note: `${fmt(targetRange.low)}–${fmt(targetRange.high)} ${unit}` },
    { label: 'Glucose variability', value: stats.cv !== null ? `${stats.cv}%` : '—', note: 'Coefficient of variation (CV).' },
  ];

  const scrollToSection = (id: string) => {
    if (id === 'doctor-report') { setActiveSection('report'); return; }
    const hash = '#devices#data-sources';
    if (window.location.hash !== hash) window.history.pushState(null, '', hash);
    window.dispatchEvent(new window.Event('hashchange'));
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="rounded-full bg-nest-100 px-3 py-1.5 text-[11px] font-semibold text-nest-800 dark:bg-nest-950 dark:text-nest-200">
          {dataSource === 'demo' ? 'Sample data' : dataSource === 'nightscout' ? 'Nightscout readings' : 'Your saved readings'}
        </span>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-nest-700 hover:bg-nest-50 dark:border-slate-700 dark:text-nest-200 dark:hover:bg-nest-950 transition-colors"
          onClick={() => scrollToSection('doctor-report')}
        >
          <span>Jump to doctor report</span>
          <ArrowDown size={14} aria-hidden="true" />
        </button>
      </div>

      {!personalReadings.length ? (
        <div className="nest-card p-7 space-y-4">
          <Activity size={25} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
          <h2 className="text-xl font-semibold">Your own data brings this space to life.</h2>
          <p className="max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Connect Nightscout or import personal readings below to see your time-in-range, averages, repeated meal observations, and clinical report.
          </p>
          <button
            type="button"
            className="button-primary inline-flex items-center gap-2"
            onClick={() => scrollToSection('data-sources')}
          >
            <span>Connect a data source below</span>
            <ArrowDown size={15} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3" aria-label="Glucose summary">
            {metrics.map(item => (
              <article key={item.label} className="nest-card p-5">
                <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-300">{item.label}</h3>
                <p className="mt-3 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100">{item.value}</p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{item.note}</p>
              </article>
            ))}
          </section>

          <section className="nest-card p-5 sm:p-6">
            <h2 className="text-lg font-semibold">{stats.kind === 'intermittent' ? 'Share of recorded readings' : 'Glucose range breakdown'} · last 14 days</h2>
            {rangeShare ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                  Below range: <strong>{rangeShare.below}%</strong>
                </p>
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                  Within range: <strong>{rangeShare.inRange}%</strong>
                </p>
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                  Above range: <strong>{rangeShare.above}%</strong>
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Time-based percentages are unavailable for this period.
              </p>
            )}
            {stats.coveragePercent !== null && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Sensor coverage: {stats.coveragePercent}%.</p>}
            {stats.withheld.map(reason => <p key={reason} className="mt-2 text-xs text-slate-500 dark:text-slate-400">{reason}</p>)}
          </section>

          <section className="nest-card p-5 sm:p-6" aria-labelledby="patterns-title">
            <h2 id="patterns-title" className="text-lg font-semibold">Patterns in your readings</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Last {patterns.windowDays} days. Calculated on your device from your own readings.</p>
            {patterns.reason && <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{patterns.reason}</p>}
            {patterns.insights.length > 0 && (
              <ul className="mt-4 space-y-3">
                {patterns.insights.map((insight) => (
                  <li key={insight.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{insight.title}</p>
                    <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{insight.observation}</p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {insight.strength === 'consistent' ? 'Appeared consistently in this period.' : 'Appeared a few times. More days of readings will show whether it repeats.'}
                    </p>
                    <details className="mt-2">
                      <summary className="min-h-[40px] cursor-pointer text-xs font-semibold text-nest-700 dark:text-nest-300">Why am I seeing this?</summary>
                      <ul className="mt-1 list-disc pl-5 text-xs text-slate-600 dark:text-slate-300">
                        {insight.evidence.facts.map((fact) => <li key={fact}>{fact}</li>)}
                        {insight.evidence.dates.length > 0 && <li>Dates: {insight.evidence.dates.join(', ')}</li>}
                      </ul>
                    </details>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{patterns.disclaimer}</p>
          </section>

          <section className="nest-card p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Repeated meal observations</h2>
            {observations.length ? (
              <>
                <ul className="mt-3 space-y-3">
                  {observations.map((o) => (
                    <li key={o.key} className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      <strong>{o.food}.</strong> {describeObservation(o, fmtUnit)}
                      {o.skipped > 0 && <span className="text-xs text-slate-500 dark:text-slate-400"> {o.skipped} other {o.skipped === 1 ? 'entry was' : 'entries were'} left out for missing readings.</span>}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{FOOD_OBSERVATION_NOTE}</p>
              </>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Add at least five entries of the same food, each with a reading within 30 minutes before and 1–3 hours after the meal, to see an observation.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
