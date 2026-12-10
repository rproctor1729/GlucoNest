'use client';

import React, { useEffect, useState } from 'react';
import { dateLine, greetingFor, supportiveLine } from '@/lib/metrics/greeting';

// Time-based greeting. The date is read after mount so server and browser output match.
export default function DashboardGreeting() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <header className="px-1 min-h-[4.5rem]" aria-label="Greeting">
      {now && (
        <>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{dateLine(now)}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white">{greetingFor(now)}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{supportiveLine(now)}</p>
        </>
      )}
    </header>
  );
}
