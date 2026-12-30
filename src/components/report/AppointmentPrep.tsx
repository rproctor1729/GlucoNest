'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { LOCAL_DATA_KEYS } from '@/lib/localData';
import { detectInsights } from '@/lib/insights/patterns';
import { convertGlucose, formatUnitLabel } from '@/utils/glucoseUtils';
import { recordId } from '@/utils/recordId';
import {
  MAX_QUESTION_LENGTH, addQuestion, buildDiscussionPoints, parseQuestions, removeQuestion,
  type AppointmentQuestion,
} from '@/lib/appointment/prep';

interface Props { from: string; to: string; lowTreatmentCount: number }

// Questions you want to ask, plus what your own records show. It prints with the report.
export default function AppointmentPrep({ from, to, lowTreatmentCount }: Props) {
  const { readings, notes, glucoseUnit, targetRange } = useApp();
  const [questions, setQuestions] = useState<AppointmentQuestion[]>([]);
  const [storageOk, setStorageOk] = useState(true);
  const [draft, setDraft] = useState('');
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    try {
      const parsed = parseQuestions(window.localStorage.getItem(LOCAL_DATA_KEYS.appointmentQuestions));
      if (parsed.ok) setQuestions(parsed.questions);
      else { setStorageOk(false); setMessage({ text: 'Saved questions could not be read, so new ones are not being saved. Your stored data was left untouched.', error: true }); }
    } catch { setStorageOk(false); }
  }, []);

  const save = (next: AppointmentQuestion[]): boolean => {
    try { window.localStorage.setItem(LOCAL_DATA_KEYS.appointmentQuestions, JSON.stringify(next)); setQuestions(next); return true; }
    catch { setMessage({ text: 'Browser storage is unavailable, so this change was not saved.', error: true }); return false; }
  };

  const insights = useMemo(() => detectInsights(readings.filter((r) => !r.isDemo), {
    now: Date.parse(to), target: targetRange,
    format: (v) => `${convertGlucose(v, glucoseUnit)} ${formatUnitLabel(glucoseUnit)}`,
  }), [readings, to, targetRange, glucoseUnit]);

  const points = useMemo(() => buildDiscussionPoints({
    insights: insights.insights, insightsReason: insights.reason,
    notes: notes.filter((n) => !n.isDemo), from: Date.parse(from), to: Date.parse(to), lowTreatmentCount,
  }), [insights, notes, from, to, lowTreatmentCount]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!storageOk) return;
    const result = addQuestion(questions, draft, recordId('note'), new Date());
    if (!result.ok) { setMessage({ text: result.error, error: true }); return; }
    if (save(result.questions)) { setDraft(''); setMessage({ text: 'Question added.', error: false }); }
  };

  return (
    <section className="space-y-4" aria-labelledby="appointment-prep-title">
      <h4 id="appointment-prep-title" className="font-semibold text-slate-900 dark:text-white">Appointment preparation</h4>

      <div className="space-y-2">
        <h5 className="text-sm font-medium text-slate-800 dark:text-slate-200">My questions</h5>
        {questions.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">No questions yet. Add anything you want to ask so it is not forgotten.</p>
        ) : (
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-800 dark:text-slate-200">
            {questions.map((q) => (
              <li key={q.id}>
                <span>{q.text}</span>
                <button type="button" className="ml-2 inline-flex min-h-[32px] items-center gap-1 text-xs text-slate-500 underline print:hidden dark:text-slate-400"
                  aria-label={`Remove question: ${q.text}`} onClick={() => save(removeQuestion(questions, q.id))}>
                  <Trash2 size={12} aria-hidden="true" /> Remove
                </button>
              </li>
            ))}
          </ol>
        )}
        <form onSubmit={submit} className="flex flex-wrap gap-2 print:hidden">
          <label className="sr-only" htmlFor="appointment-question">New question</label>
          <input id="appointment-question" value={draft} maxLength={MAX_QUESTION_LENGTH} disabled={!storageOk}
            onChange={(e) => setDraft(e.target.value)} placeholder="For example: Can we review my overnight readings?"
            className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          <button type="submit" disabled={!storageOk} className="h-10 rounded-xl bg-nest-600 px-4 text-sm font-semibold text-white hover:bg-nest-700 disabled:opacity-50">Add question</button>
        </form>
        {message && <p role={message.error ? 'alert' : 'status'} className={`text-xs print:hidden ${message.error ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-800 dark:text-emerald-300'}`}>{message.text}</p>}
      </div>

      <div className="space-y-1 text-sm text-slate-700 dark:text-slate-300">
        <h5 className="text-sm font-medium text-slate-800 dark:text-slate-200">Things my records show</h5>
        {points.patterns.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5">{points.patterns.map((p) => <li key={p}>{p}</li>)}</ul>
        ) : points.patternsNote ? <p>{points.patternsNote}</p> : null}
        {points.lowTreatments && <p>{points.lowTreatments}</p>}
        <p className="text-xs text-slate-500 dark:text-slate-400">These describe recorded readings only. They are discussion points, not a diagnosis or advice about treatment.</p>
      </div>

      {points.notes.length > 0 && (
        <div className="space-y-1 text-sm text-slate-700 dark:text-slate-300">
          <h5 className="text-sm font-medium text-slate-800 dark:text-slate-200">Notes I recorded</h5>
          <ul className="list-disc space-y-1 pl-5">
            {points.notes.map((n) => <li key={`${n.timestamp}-${n.content}`}>{new Date(n.timestamp).toLocaleDateString()}: {n.content}</li>)}
          </ul>
        </div>
      )}
    </section>
  );
}
