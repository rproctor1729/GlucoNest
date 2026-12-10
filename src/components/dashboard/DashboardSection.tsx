'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import { Activity, ArrowUpRight, Database, Plus, RefreshCw, RotateCcw } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { convertGlucose, formatUnitLabel, getTrendSymbol, getGlucoseStatus } from '@/utils/glucoseUtils';
import { translate } from '@/lib/i18n';
import { getReadingWindow } from '@/utils/chartWindow';
import TodayCard from './TodayCard';
import GlucoseDialGauge from './GlucoseDialGauge';
import OneTapLogModal from './OneTapLogModal';
import ReportGlucoseProfile from '@/components/report/ReportGlucoseProfile';
import { calculateAgpProfile } from '@/utils/agp';
import styles from './DashboardSection.module.css';
import { ResponsiveContainer, AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ReferenceArea, ReferenceLine, ReferenceDot, Brush } from 'recharts';
import DashboardGreeting from './DashboardGreeting';
import PeriodStatsPanel from './PeriodStatsPanel';
import QuickActionsRow from './QuickActionsRow';
import TimelineSection, { type TimelineFocus } from './TimelineSection';
import { localDateKey } from '@/lib/timeline/timeline';
import { describeFreshness } from '@/lib/integrations/nightscoutStatus';
import { planGlucoseLine, segmentKey } from '@/lib/metrics/chartSeries';
import { buildChartEvents, nearestIndex, type ChartEvent } from '@/lib/metrics/chartEvents';

export default function DashboardSection() {
  const { readings, currentReading, glucoseUnit, setActiveSection, resetDemoData, dataSource, connectionStatus,
    isNightscoutConnected, lastSuccessfulFetch, connectionError, refreshNightscout, darkMode, targetRange, language,
    setIsOneTapModalOpen, meals, insulinLogs, activityLogs } = useApp();
  const [timeRange, setTimeRange] = useState<'3h' | '6h' | '12h' | '24h'>('24h');
  const [now, setNow] = useState(() => Date.now());
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [timelineFocus, setTimelineFocus] = useState<TimelineFocus | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  // The profile is only calculated once the card is opened.
  const profileReady = useMemo(
    () => profileOpen && calculateAgpProfile(readings).filter(bucket => bucket.count >= 5).length >= 12,
    [profileOpen, readings]
  );
  const chartGradientId = useId();
  const [showTargetBand, setShowTargetBand] = useState(true);
  const [chartWindow, setChartWindow] = useState<{startIndex:number;endIndex:number} | null>(null);
  useEffect(() => setChartWindow(null), [timeRange, readings]);
  const [reducedMotion, setReducedMotion] = useState(true);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => setReducedMotion(preference.matches);
    updateMotion();
    preference.addEventListener('change', updateMotion);
    return () => preference.removeEventListener('change', updateMotion);
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const filteredReadings = useMemo(() => {
    if (dataSource !== 'demo' && readings.length > 0) {
      const durationHours = Number.parseInt(timeRange, 10);
      const timestamps = readings.map((reading) => Date.parse(reading.timestamp)).filter(Number.isFinite);
      if (timestamps.length === readings.length) {
        const latestTimestamp = Math.max(...timestamps);
        const startTimestamp = latestTimestamp - durationHours * 60 * 60 * 1000;
        return readings.filter((reading) => Date.parse(reading.timestamp) >= startTimestamp);
      }
    }
    if (timeRange === '3h') return readings.slice(-6);
    if (timeRange === '6h') return readings.slice(-10);
    if (timeRange === '12h') return readings.slice(-16);
    return readings;
  }, [dataSource, readings, timeRange]);

  // Readings are never joined across long gaps. Each continuous run gets its own line.
  // Rows stay one-per-reading so the zoom navigator and the text table stay in step.
  const linePlan = useMemo(
    () => planGlucoseLine(filteredReadings.map((reading) => Date.parse(reading.timestamp))),
    [filteredReadings]
  );

  const chartData = useMemo(() => filteredReadings.map((reading, index) => {
    const displayValue = glucoseUnit === 'mmol/L'
      ? Number((reading.value / 18.0182).toFixed(1))
      : reading.value;
    const row = {
      ...reading,
      displayValue,
      chartTime: Number.isFinite(Date.parse(reading.timestamp))
        ? new Date(reading.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : reading.timeLabel,
    };
    const segments: Record<string, number | null> = {};
    for (let segment = 0; segment < linePlan.segmentCount; segment += 1) {
      segments[segmentKey(segment)] = linePlan.segmentOf[index] === segment ? displayValue : null;
    }
    return Object.assign(row, segments);
  }), [filteredReadings, glucoseUnit, linePlan]);

  const chartTimes = useMemo(() => filteredReadings.map((reading) => Date.parse(reading.timestamp)), [filteredReadings]);
  const chartEvents = useMemo(() => {
    const finite = chartTimes.filter(Number.isFinite);
    if (finite.length === 0) return [] as ChartEvent[];
    return buildChartEvents(
      { meals, insulinLogs, activityLogs },
      Math.min(...finite),
      Math.max(...finite),
      dataSource === 'demo'
    );
  }, [chartTimes, meals, insulinLogs, activityLogs, dataSource]);
  const selectedEvent = chartEvents.find((event) => event.id === selectedEventId) ?? null;

  const targetLow = glucoseUnit === 'mmol/L'
    ? Number((targetRange.low / 18.0182).toFixed(1))
    : targetRange.low;
  const targetHigh = glucoseUnit === 'mmol/L'
    ? Number((targetRange.high / 18.0182).toFixed(1))
    : targetRange.high;
  const yDomainMin = glucoseUnit === 'mmol/L' ? 2.5 : 40;
  const yDomainMax = glucoseUnit === 'mmol/L' ? 16.5 : 300;


  const trend = currentReading?.trend ? getTrendSymbol(currentReading.trend) : null;
  const status = currentReading ? getGlucoseStatus(currentReading.value, targetRange.low, targetRange.high) : null;
  const latestReadingTime = currentReading && Number.isFinite(Date.parse(currentReading.timestamp))
    ? new Date(currentReading.timestamp).toLocaleString() : currentReading?.timeLabel;
  const freshness = describeFreshness(currentReading?.timestamp, now);
  // Any source can hold an old reading, so staleness is judged on the reading time alone.
  const readingIsStale = Boolean(currentReading) && dataSource !== 'demo' && freshness.level === 'stale';
  const sourceName = dataSource === 'demo' ? 'Sample data (not yours)' : isNightscoutConnected ? 'Nightscout (read only)' : 'Your own readings (this browser)';
  const eventYStep = (yDomainMax - yDomainMin) * 0.07;
  const eventSlots = new Map<string, number>();

  const visibleWindow = getReadingWindow(chartWindow, filteredReadings.length);
  const selectedPeriodReadings = filteredReadings.slice(visibleWindow.startIndex, visibleWindow.endIndex + 1);
  const periodSummary = selectedPeriodReadings.length ? {
    average: Math.round(selectedPeriodReadings.reduce((sum, reading) => sum + reading.value, 0) / selectedPeriodReadings.length),
    minimum: Math.min(...selectedPeriodReadings.map(reading => reading.value)),
    maximum: Math.max(...selectedPeriodReadings.map(reading => reading.value)),
  } : null;

  return (
    <div className={styles.dashboard}>
      <DashboardGreeting />
      <section className={styles.overview + ' bg-white dark:bg-[var(--surface)] border-slate-200 dark:border-slate-800'} aria-label="Glucose overview">
        <div className={styles.sourceBar}>
          <div className={styles.sourceIdentity}><span className={styles.sourceIcon + ' bg-nest-50 text-nest-700 dark:bg-nest-950 dark:text-nest-300'}><Database size={18} /></span><div><span className={styles.sourceLabel + (dataSource === 'demo' ? ' text-amber-800 dark:text-amber-300' : ' text-nest-700 dark:text-nest-300')}>{dataSource === 'demo' ? 'EXPLORING SAMPLE DATA' : isNightscoutConnected ? 'NIGHTSCOUT · READ ONLY' : 'YOUR MANUAL READINGS'}</span><p className="text-slate-500 dark:text-slate-400">{dataSource === 'demo' ? 'A preview of your day. Personal logs stay separate.' : isNightscoutConnected ? 'Last fetched: ' + (lastSuccessfulFetch ? new Date(lastSuccessfulFetch).toLocaleString() : 'Not yet') : 'Your own readings, recorded in this browser.'}</p></div></div>
          <div className={styles.sourceActions}>
            {dataSource === 'demo' && <button type="button" className={styles.quietButton + ' text-slate-500 dark:text-slate-400'} onClick={resetDemoData}><RotateCcw size={14} /><span>Reset sample</span></button>}
            {isNightscoutConnected && <button type="button" className={styles.quietButton + ' text-slate-600 dark:text-slate-300'} onClick={() => void refreshNightscout()} disabled={connectionStatus === 'fetching'}><RefreshCw size={14} /><span>{connectionStatus === 'fetching' ? 'Refreshing…' : 'Refresh'}</span></button>}
            <button type="button" className={styles.quietButton + ' text-slate-600 dark:text-slate-300'} onClick={() => setIsOneTapModalOpen(true)}><Plus size={14} /><span>Quick add</span></button>
            <button type="button" className={styles.dataButton + ' text-nest-800 bg-nest-100 hover:bg-nest-200 dark:text-nest-200 dark:bg-nest-900 dark:hover:bg-nest-800'} onClick={() => setActiveSection('devices')}><span>{dataSource === 'demo' ? 'Connect your data' : 'Manage data source'}</span><ArrowUpRight size={16} /></button>
          </div>
        </div>
        {connectionError && <p role="alert" className={styles.connectionError + ' text-amber-800 bg-amber-50 dark:text-amber-200 dark:bg-amber-950/30'}>{connectionError} {isNightscoutConnected ? 'Showing the last successfully fetched readings.' : dataSource === 'demo' ? 'Sample data remains active.' : 'Your saved readings remain active.'}</p>}

        {currentReading ? <>
          <div className={styles.snapshotGrid}>
            <div className={styles.spotlight}>
              <div className={styles.spotlightTop}><span>{dataSource === 'demo' ? 'LATEST SAMPLE READING' : translate(language, 'dashboard.current')}</span><Activity size={23} strokeWidth={1.4} /></div>
              <GlucoseDialGauge
                value={currentReading.value}
                unit={glucoseUnit}
                status={status ?? 'in-range'}
                trend={trend}
                targetLow={targetRange.low}
                targetHigh={targetRange.high}
                timeLabel={latestReadingTime}
                isStale={readingIsStale}
              />
              <div className={styles.readingTimestamp}><span>{dataSource === 'demo' ? 'Illustrative sample data' : 'Latest available reading'}</span><span>{readingIsStale ? 'OLD READING' : dataSource === 'demo' ? 'SAMPLE' : freshness.level === 'delayed' ? 'DELAYED' : 'LATEST AVAILABLE'}</span></div>
            </div>
            <div className={styles.rangePanel}>
              <div className={styles.rangeHeading}><div><p className={styles.eyebrow + ' text-slate-500 dark:text-slate-400'}>ABOUT THIS READING</p><h2>Latest available reading</h2></div></div>
              <dl className="mt-5 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">Recorded</dt><dd className="font-medium text-slate-900 dark:text-white">{latestReadingTime}</dd></div>
                <div><dt className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">Data source</dt><dd className="font-medium text-slate-900 dark:text-white">{sourceName}</dd></div>
                <div><dt className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">Freshness</dt><dd className="font-medium text-slate-900 dark:text-white">{dataSource === 'demo' ? 'Sample data' : freshness.label}</dd></div>
                <div><dt className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">Trend</dt><dd className="font-medium text-slate-900 dark:text-white">{trend ? `${trend} ${currentReading.trend}` : 'Not provided by this source'}</dd></div>
                <div><dt className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">Your target range</dt><dd className="font-medium text-slate-900 dark:text-white">{targetLow}–{targetHigh} {formatUnitLabel(glucoseUnit)}</dd></div>
              </dl>
              {readingIsStale && <p role="status" className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">This is an old reading and not your current glucose. Check your meter or CGM.</p>}
            </div>
          </div>

        </> : <div className={styles.emptyState}><span className={styles.emptyIcon + ' text-nest-600 bg-nest-50 dark:text-nest-300 dark:bg-nest-950'}><Activity size={38} strokeWidth={1.3} /></span><h2>No glucose readings available</h2><p className="text-slate-500 dark:text-slate-400">{isNightscoutConnected ? 'The connected instance returned no valid readings. Refresh above to try again.' : 'Add a reading in Quick Log, or use the data connection above to import your readings.'} Sample readings are kept separate from your own data.</p><button type="button" className="button-primary" onClick={() => setActiveSection('quick-log')}>Open Quick Log <ArrowUpRight size={16} /></button></div>}
      </section>
      <PeriodStatsPanel />
      {currentReading && <div className={`${styles.chartPanel} border-slate-100 dark:border-slate-800`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className={styles.eyebrow + ' text-nest-600 dark:text-nest-300'}>YOUR DAY, IN PERSPECTIVE</p>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
              {isNightscoutConnected ? 'Nightscout glucose history' : dataSource === 'manual' ? 'Manual glucose history' : 'Glucose through the day'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Target: {targetLow}–{targetHigh} {formatUnitLabel(glucoseUnit)}
              {dataSource === 'demo' ? ' · Sample readings' : isNightscoutConnected ? ' · Read-only data' : ' · Quick Log readings'}
            </p>
          </div>
          <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-900 p-0.5 text-xs" aria-label="Chart time range">
            {(['3h', '6h', '12h', '24h'] as const).map((range) => (
              <button
                key={range}
                type="button"
                aria-pressed={timeRange === range}
                onClick={() => { setChartWindow(null); setTimeRange(range); }}
                className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                  timeRange === range
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {range}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.curveToolbar}>
          <div className={styles.periodStats} aria-label="Selected period summary">{periodSummary && [{label:'Mean',value:periodSummary.average},{label:'Lowest',value:periodSummary.minimum},{label:'Highest',value:periodSummary.maximum}].map(stat => <span key={stat.label}><small className="text-slate-500 dark:text-slate-400">{stat.label}</small><strong>{convertGlucose(stat.value,glucoseUnit)}</strong></span>)}<small className="text-slate-600 dark:text-slate-400">{formatUnitLabel(glucoseUnit)} · {chartWindow ? 'Zoomed selection' : timeRange + ' summary'}</small></div>
          <button type="button" className={styles.targetToggle + ' text-nest-700 dark:text-nest-300'} aria-pressed={showTargetBand} onClick={() => setShowTargetBand(value => !value)}><span style={{backgroundColor:showTargetBand ? '#83a775' : '#94a3b8'}} />Target band {showTargetBand ? 'on' : 'off'}</button>
        </div>
        <div id="glucose-chart-description" className="sr-only">
          {translate(language, 'dashboard.chartSummary')}
        </div>
        <div className={styles.chartCanvas} role="region" aria-label="Glucose chart" aria-describedby="glucose-chart-description">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart key={timeRange} accessibilityLayer data={chartData} margin={{ top: 20, right: 15, left: -15, bottom: 8 }}>
              <defs><linearGradient id={chartGradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#73a283" stopOpacity={0.28} /><stop offset="100%" stopColor="#73a283" stopOpacity={0.01} /></linearGradient></defs>
              <CartesianGrid strokeDasharray="3 7" vertical={false} stroke={darkMode ? '#26372f' : '#e9eee5'} />
              <XAxis
                dataKey="chartTime"
                tick={{ fontSize: 11, fill: darkMode ? '#94a3b8' : '#64748b' }}
                axisLine={{ stroke: darkMode ? '#334155' : '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                domain={[yDomainMin, yDomainMax]}
                tick={{ fontSize: 11, fill: darkMode ? '#94a3b8' : '#64748b' }}
                axisLine={{ stroke: darkMode ? '#334155' : '#cbd5e1' }}
                tickLine={false}
              />
              <Tooltip cursor={{stroke:darkMode ? '#b7cd9c' : '#6d8759',strokeDasharray:'4 5',strokeWidth:1}}
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload;
                    if (data.displayValue === null || data.displayValue === undefined) return null;
                    return (
                      <div className="bg-slate-900 dark:bg-slate-800 text-white p-3 rounded-xl shadow-xl text-xs space-y-1 border border-slate-700">
                        <div className="font-mono text-slate-400">{data.timeLabel}</div>
                        <div className="text-base font-bold font-mono">
                          {data.displayValue} {formatUnitLabel(glucoseUnit)}
                        </div>
                        {data.notes && <div className="text-amber-300 text-[11px] font-medium">{data.notes}</div>}
                        {data.eventDetails && <div className="text-nest-300 text-[11px]">{data.eventDetails}</div>}
                      </div>
                    );
                  }
                  return null;
                }}
              />
              {showTargetBand && <ReferenceArea y1={targetLow} y2={targetHigh} fill="#10b981" fillOpacity={darkMode ? 0.12 : 0.12} />}
              {showTargetBand && <ReferenceLine y={targetHigh} stroke={darkMode ? '#334155' : '#e2e8f0'} strokeDasharray="3 3" />}
              {showTargetBand && <ReferenceLine y={targetLow} stroke={darkMode ? '#334155' : '#e2e8f0'} strokeDasharray="3 3" />}
              {linePlan.mode === 'segments'
                ? Array.from({ length: linePlan.segmentCount }, (_, segment) => (
                    <Area key={segment} isAnimationActive={!reducedMotion && !chartWindow} animationDuration={900} animationEasing="ease-out"
                      fill={`url(#${chartGradientId})`}
                      type="monotone"
                      dataKey={segmentKey(segment)}
                      connectNulls={false}
                      stroke={darkMode ? '#a3c7ab' : '#527e5e'}
                      strokeWidth={3}
                      dot={false}
                      activeDot={{ r: 5, fill: '#5c9183', stroke: '#ffffff', strokeWidth: 2 }}
                    />
                  ))
                : <Area isAnimationActive={false}
                    fill="none"
                    stroke="none"
                    dataKey="displayValue"
                    connectNulls={false}
                    dot={{ r: 3.5, fill: darkMode ? '#a3c7ab' : '#527e5e', stroke: '#ffffff', strokeWidth: 1 }}
                    activeDot={{ r: 6, fill: '#5c9183', stroke: '#ffffff', strokeWidth: 2 }}
                  />}
              {chartEvents.map((event) => {
                const index = nearestIndex(chartTimes, event.time);
                const point = chartData[index];
                if (!point) return null;
                const slot = eventSlots.get(point.chartTime) ?? 0;
                eventSlots.set(point.chartTime, slot + 1);
                const selected = event.id === selectedEventId;
                const fill = event.kind === 'meal' ? '#a8741a' : event.kind === 'insulin' ? '#1f6f78' : event.kind === 'activity' ? '#4a7a45' : '#b4475a';
                return (
                  <ReferenceDot
                    key={event.id}
                    x={point.chartTime}
                    y={yDomainMin + eventYStep * (1 + slot)}
                    ifOverflow="extendDomain"
                    shape={(dot: { cx?: number; cy?: number }) => (
                      <g
                        transform={`translate(${dot.cx ?? 0},${dot.cy ?? 0})`}
                        role="button"
                        tabIndex={0}
                        aria-label={`${event.kindLabel}: ${event.title}. Show details`}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setSelectedEventId(event.id)}
                        onKeyDown={(keyEvent) => { if (keyEvent.key === 'Enter' || keyEvent.key === ' ') { keyEvent.preventDefault(); setSelectedEventId(event.id); } }}
                      >
                        {event.kind === 'insulin'
                          ? <rect x={-8} y={-8} width={16} height={16} transform="rotate(45)" fill={fill} stroke={selected ? '#111827' : '#ffffff'} strokeWidth={selected ? 3 : 1.5} />
                          : event.kind === 'hypo-treatment'
                            ? <rect x={-9} y={-9} width={18} height={18} rx={3} fill={fill} stroke={selected ? '#111827' : '#ffffff'} strokeWidth={selected ? 3 : 1.5} />
                            : <circle r={9} fill={fill} stroke={selected ? '#111827' : '#ffffff'} strokeWidth={selected ? 3 : 1.5} />}
                        <text textAnchor="middle" dy="0.35em" fontSize={10} fontWeight={700} fill="#ffffff" pointerEvents="none">{event.symbol}</text>
                      </g>
                    )}
                  />
                );
              })}
              {chartData.length > 1 && <Brush ariaLabel="Glucose history zoom handle. Use left and right arrow keys to change the visible time window." startIndex={visibleWindow.startIndex} endIndex={visibleWindow.endIndex} onChange={range => { if (range.startIndex !== undefined && range.endIndex !== undefined) setChartWindow({startIndex:range.startIndex,endIndex:range.endIndex}); }} dataKey="chartTime" height={28} travellerWidth={9} stroke={darkMode ? '#65816b' : '#a7b99a'} fill={darkMode ? '#16241d' : '#f4f7ed'} tickFormatter={() => ''}><AreaChart><Area dataKey="displayValue" stroke="#7f9b70" fill="#7f9b7025" isAnimationActive={false} /></AreaChart></Brush>}
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <p className={styles.navigatorHint + ' text-slate-500 dark:text-slate-400'}>Hover or use the arrow keys to inspect readings. Drag the navigator handles to zoom within this period.</p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {linePlan.mode === 'points'
            ? 'Readings here are spread out, so each one is shown as a dot and nothing is drawn between them.'
            : 'Where the line stops, no readings were recorded. GlucoNest does not draw across those gaps.'}
        </p>
        {chartEvents.length > 0 && (
          <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Logged events in this period</h3>
            <ul className="flex flex-wrap gap-2" aria-label="Logged events">
              {chartEvents.map((event) => (
                <li key={event.id}>
                  <button
                    type="button"
                    aria-pressed={event.id === selectedEventId}
                    onClick={() => setSelectedEventId(event.id === selectedEventId ? null : event.id)}
                    className={`min-h-[40px] rounded-lg border px-3 text-xs font-medium ${
                      event.id === selectedEventId
                        ? 'border-slate-900 bg-slate-100 text-slate-900 dark:border-white dark:bg-slate-800 dark:text-white'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-bold">{event.symbol}</span> {new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} {event.title}
                  </button>
                </li>
              ))}
            </ul>
            {selectedEvent && (
              <div role="region" aria-label="Selected event details" className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
                <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-400">{selectedEvent.kindLabel} · {new Date(selectedEvent.timestamp).toLocaleString()}</p>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">{selectedEvent.title}</p>
                <p className="mt-1 text-slate-700 dark:text-slate-300">{selectedEvent.detail}</p>
                <button type="button" className="mt-2 min-h-[40px] text-xs font-semibold text-nest-700 underline dark:text-nest-300" onClick={() => setTimelineFocus({ eventId: selectedEvent.id, date: localDateKey(selectedEvent.time), nonce: Date.now() })}>Show in timeline</button>
                <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">M meal, I insulin entry, A activity, L low treatment. Entries are what you recorded; other factors may also affect glucose.</p>
              </div>
            )}
          </div>
        )}
        <details className="border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
          <summary className="cursor-pointer font-semibold text-nest-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nest-500 dark:text-nest-300">
            Text alternative: view chart readings
          </summary>
          <div className="mt-3 max-h-64 overflow-auto">
            <table className="w-full text-left text-[11px]">
              <caption className="sr-only">Glucose readings shown in the continuous glucose chart</caption>
              <thead className="sticky top-0 bg-white text-slate-500 dark:bg-[var(--surface)] dark:text-slate-400">
                <tr>
                  <th scope="col" className="p-2">Time</th>
                  <th scope="col" className="p-2">Glucose ({formatUnitLabel(glucoseUnit)})</th>
                  <th scope="col" className="p-2">Reading note</th>
                </tr>
              </thead>
              <tbody>
                {chartData.map((reading, index) => (
                  <tr key={`${reading.timestamp}-${index}`} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="p-2 font-mono">{reading.chartTime}</td>
                    <td className="p-2 font-mono">{reading.displayValue}</td>
                    <td className="p-2">{reading.notes || 'No note'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-emerald-500/20 border border-emerald-500/40" />
              <span>Target band ({targetLow}–{targetHigh})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-nest-500" />
              <span>{isNightscoutConnected ? 'Nightscout trace' : dataSource === 'manual' ? 'Manual readings' : 'Demo trace'}</span>
            </div>
          </div>
          <span className="text-[10px] font-semibold tracking-wide">
            {isNightscoutConnected ? 'NIGHTSCOUT DATA' : dataSource === 'manual' ? 'MANUAL DATA' : 'DEMO DATA'}
          </span>
        </div>
      </div>}
      {currentReading && (
        <details
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--surface)] p-4 text-xs"
          onToggle={(event) => setProfileOpen(event.currentTarget.open)}
        >
          <summary className="cursor-pointer text-sm font-semibold text-nest-700 dark:text-nest-300">
            Time-of-day profile
          </summary>
          <p className="mt-1 text-slate-500 dark:text-slate-400">
            How your glucose usually looks at each time of day, using all loaded readings.
          </p>
          {profileOpen && (profileReady ? (
            <div className="mt-3">
              <ReportGlucoseProfile readings={readings} unit={glucoseUnit} targetRange={targetRange} />
            </div>
          ) : (
            <p className="mt-3 text-slate-500 dark:text-slate-400">
              Not enough readings yet. This profile needs at least five readings in most half-hour slots across the day.
            </p>
          ))}
        </details>
      )}
      <TodayCard />
      <TimelineSection focus={timelineFocus} />
      <QuickActionsRow />
      <OneTapLogModal />
    </div>
  );
}
