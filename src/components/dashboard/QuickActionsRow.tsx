'use client';

import React from 'react';
import { Activity, BookOpen, Droplet, FileText, Syringe, Utensils } from 'lucide-react';
import { useApp, type QuickLogRequestKind } from '@/context/AppContext';

const logActions: ReadonlyArray<{ kind: QuickLogRequestKind; label: string; icon: typeof Droplet }> = [
  { kind: 'glucose', label: 'Log glucose', icon: Droplet },
  { kind: 'meal', label: 'Log meal', icon: Utensils },
  { kind: 'insulin', label: 'Log insulin', icon: Syringe },
  { kind: 'activity', label: 'Log activity', icon: Activity },
];

const button = 'flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nest-500 dark:border-slate-700 dark:bg-[var(--surface)] dark:text-slate-100 dark:hover:bg-slate-800';

// One-tap shortcuts. Logging reuses the existing Quick Log forms.
export default function QuickActionsRow() {
  const { requestQuickLog, setActiveSection } = useApp();
  return (
    <section aria-label="Quick actions" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
      {logActions.map(({ kind, label, icon: Icon }) => (
        <button key={kind} type="button" className={button} onClick={() => { requestQuickLog(kind); setActiveSection('quick-log'); }}>
          <Icon size={18} aria-hidden="true" /> {label}
        </button>
      ))}
      <button type="button" className={button} onClick={() => setActiveSection('food-library')}>
        <BookOpen size={18} aria-hidden="true" /> Food library
      </button>
      <button type="button" className={button} onClick={() => setActiveSection('report')}>
        <FileText size={18} aria-hidden="true" /> Doctor report
      </button>
    </section>
  );
}
