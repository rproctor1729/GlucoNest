'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock3, Info } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import {
  describeCoverage,
  describeDiagnostics,
  describeFreshness,
  type FreshnessLevel,
} from '@/lib/integrations/nightscoutStatus';

const tile = 'p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-800';
const when = (iso: string | null) => (iso && Number.isFinite(Date.parse(iso)) ? new Date(iso).toLocaleString() : 'Not available');

const freshnessStyle: Record<FreshnessLevel, string> = {
  current: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200',
  delayed: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100',
  stale: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100',
  unavailable: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200',
};

/** Shows how fresh and complete the connected Nightscout data is. Uses text as well as colour. */
export default function NightscoutStatusPanel() {
  const { readings, currentReading, nightscoutUrl, lastSuccessfulFetch, connectionError, connectionStatus, nightscoutDiagnostics } = useApp();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const latest = currentReading?.timestamp ?? null;
  const freshness = describeFreshness(latest, now);
  const coverage = describeCoverage(readings);
  const notes = nightscoutDiagnostics ? describeDiagnostics(nightscoutDiagnostics) : [];
  const lastRefreshFailed = connectionStatus === 'error';

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className={tile}>
          <div className="text-slate-500 dark:text-slate-400 mb-1">Nightscout instance</div>
          <div className="text-slate-700 dark:text-slate-200 break-all">{nightscoutUrl}</div>
        </div>
        <div className={tile}>
          <div className="text-slate-500 dark:text-slate-400 mb-1">Last successful sync</div>
          <div className="text-slate-700 dark:text-slate-200">{when(lastSuccessfulFetch)}</div>
        </div>
        <div className={tile}>
          <div className="text-slate-500 dark:text-slate-400 mb-1">Latest reading time</div>
          <div className="text-slate-700 dark:text-slate-200">{when(latest)}</div>
        </div>
        <div className={tile}>
          <div className="text-slate-500 dark:text-slate-400 mb-1">History available</div>
          <div className="text-slate-700 dark:text-slate-200">
            {coverage.count === 0 ? 'No readings' : `${coverage.count} readings over ${coverage.spanHours} h`}
          </div>
          {coverage.first && <div className="text-slate-500 dark:text-slate-400 mt-0.5">From {when(coverage.first)}</div>}
        </div>
      </div>

      <p role="status" className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${freshnessStyle[freshness.level]}`}>
        {freshness.level === 'current'
          ? <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          : <Clock3 className="w-4 h-4 shrink-0" aria-hidden="true" />}
        <span>
          <strong>Data freshness: </strong>{freshness.label}.
          {freshness.level !== 'current' && ' Check your meter or CGM for your current glucose.'}
        </span>
      </p>

      {lastRefreshFailed && connectionError && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            The latest refresh failed: {connectionError}
            {lastSuccessfulFetch && ` Readings shown are from the last successful sync (${when(lastSuccessfulFetch)}) and may be out of date.`}
          </span>
        </p>
      )}

      {notes.length > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs text-slate-700 dark:text-slate-300">
          <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
          <ul className="space-y-1">{notes.map((note) => <li key={note}>{note}</li>)}</ul>
        </div>
      )}

      {readings.length === 0 && (
        <p className="text-[11px] text-slate-600 dark:text-slate-400">
          Connected, but Nightscout returned no valid glucose readings. Sample readings are never used to fill this gap.
        </p>
      )}
    </div>
  );
}
