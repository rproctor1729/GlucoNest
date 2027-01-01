'use client';

import type { GlucoseStatus, GlucoseUnit } from '@/types';
import { convertGlucose, formatUnitLabel } from '@/utils/glucoseUtils';

const statusLabels: Record<GlucoseStatus, string> = {
  'very-low': 'Very low reading',
  'low': 'Below selected range',
  'in-range': 'Within selected range',
  'high': 'Above selected range',
  'very-high': 'Very high reading',
};

const statusTone: Record<GlucoseStatus, string> = {
  'very-low': 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200',
  'low': 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200',
  'in-range': 'bg-nest-100 text-nest-900 dark:bg-nest-950 dark:text-nest-200',
  'high': 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  'very-high': 'bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200',
};

export default function GlucoseReadingDisplay({ value, unit, status, trend, isStale }: {
  value: number;
  unit: GlucoseUnit;
  status: GlucoseStatus;
  trend: { symbol: string; text: string } | null;
  isStale: boolean;
}) {
  return (
    <div className="min-w-0 space-y-4 py-5">
      <div className="flex flex-wrap items-baseline gap-2 leading-none">
        <span className="text-[clamp(2.75rem,11vw,4.5rem)] font-semibold tabular-nums tracking-tight">
          {convertGlucose(value, unit)}
        </span>
        <span className="text-sm font-medium">{formatUnitLabel(unit)}</span>
        {!isStale && trend && <span className="text-xl" aria-label={trend.text}>{trend.symbol}</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {isStale ? (
          <span className="rounded-md bg-amber-100 px-2.5 py-1.5 text-sm font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">Old reading — not current</span>
        ) : (
          <span className={`rounded-md px-2.5 py-1.5 text-sm font-semibold ${statusTone[status]}`}>{statusLabels[status]}</span>
        )}
      </div>
    </div>
  );
}
