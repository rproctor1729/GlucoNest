'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { MAX_NOTE_LENGTH, NOTE_CATEGORIES } from '@/lib/localData';
import { convertGlucose, formatUnitLabel } from '@/utils/glucoseUtils';
import {
  NOTE_CATEGORY_LABELS,
  TIMELINE_KINDS,
  buildTimeline,
  eventsForDay,
  filterByKinds,
  latestDateWithEvents,
  localDateKey,
  parseDateKey,
  shiftDateKey,
  timestampFromDateAndTime,
  type TimelineEvent,
  type TimelineKind,
} from '@/lib/timeline/timeline';
import type { NoteLogEntry } from '@/types';

export interface TimelineFocus {
  eventId: string;
  /** Local date (YYYY-MM-DD) of the event. */
  date: string;
  /** Changes on every request so the same event can be focused again. */
  nonce: number;
}

const field = 'h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white';
const smallButton = 'inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800';
const hhmm = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// A day-by-day view of everything you have recorded. It is built from your existing
// records on every render; nothing is copied, so edits and deletes change the original.
export default function TimelineSection({ focus }: { focus?: TimelineFocus | null }) {
  const {
    manualReadings, readings, dataSource, meals, insulinLogs, activityLogs, notes, glucoseUnit,
    addNote, updateNote, deleteNote, deleteMealLog, deleteInsulinLog, deleteActivityLog, deleteManualReading,
    requestQuickLog, setActiveSection,
  } = useApp();

  const todayKey = localDateKey(Date.now());
  const [dateKey, setDateKey] = useState(todayKey);
  const [hidden, setHidden] = useState<Set<TimelineKind>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [adding, setAdding] = useState(false);
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [noteTime, setNoteTime] = useState(() => hhmm(Date.now()));
  const [noteCategory, setNoteCategory] = useState<NoteLogEntry['category']>('general');
  const [noteText, setNoteText] = useState('');
  const handledFocus = useRef<number | null>(null);

  const includeSample = dataSource === 'demo';
  const allEvents = useMemo(() => buildTimeline({
    readings: dataSource === 'demo' ? readings : dataSource === 'nightscout' ? [...manualReadings, ...readings] : manualReadings,
    meals, insulinLogs, activityLogs, notes,
  }, includeSample), [dataSource, readings, manualReadings, meals, insulinLogs, activityLogs, notes, includeSample]);

  const dayEvents = useMemo(
    () => filterByKinds(eventsForDay(allEvents, dateKey), hidden),
    [allEvents, dateKey, hidden]
  );
  const unit = formatUnitLabel(glucoseUnit);
  const latestWithRecords = useMemo(() => latestDateWithEvents(allEvents, todayKey), [allEvents, todayKey]);
  const isToday = dateKey === todayKey;

  // Arrive from a chart marker: go to that day, show its type, expand and scroll to it.
  useEffect(() => {
    if (!focus || handledFocus.current === focus.nonce) return;
    handledFocus.current = focus.nonce;
    setDateKey(focus.date);
    setExpanded((previous) => new Set(previous).add(focus.eventId));
    setHidden(new Set());
    const timer = window.setTimeout(() => {
      const element = document.getElementById(`timeline-event-${focus.eventId}`);
      if (element) { element.scrollIntoView({ block: 'center', behavior: 'smooth' }); element.focus({ preventScroll: true }); }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focus]);

  const toggle = <T,>(set: Set<T>, value: T) => { const next = new Set(set); if (next.has(value)) next.delete(value); else next.add(value); return next; };
  const say = (text: string, error = false) => setStatus({ text, error });

  const glucoseSummary = (event: TimelineEvent) => {
    const g = event.glucose;
    if (!g) return event.summary;
    const value = (mgdl: number) => convertGlucose(mgdl, glucoseUnit);
    if (!g.grouped && g.count === 1 && event.title.startsWith('Glucose')) return `${value(g.first)} ${unit}`;
    if (g.count === 1) return `${value(g.first)} ${unit}`;
    return `Range ${value(g.min)}–${value(g.max)} ${unit}. First ${value(g.first)}, last ${value(g.last)}.`;
  };

  const startAdd = () => {
    setEditingNote(null); setNoteText(''); setNoteCategory('general');
    setNoteTime(isToday ? hhmm(Date.now()) : '12:00');
    setAdding(true); setStatus(null);
  };
  const startEditNote = (event: TimelineEvent) => {
    const note = notes.find((n) => n.id === event.sourceId);
    if (!note) return;
    setAdding(false); setEditingNote(note.id); setNoteText(note.content);
    setNoteCategory(note.category); setNoteTime(hhmm(Date.parse(note.timestamp))); setStatus(null);
  };
  const cancelNote = () => { setAdding(false); setEditingNote(null); setNoteText(''); };

  const saveNote = (submit: React.FormEvent) => {
    submit.preventDefault();
    const timestamp = timestampFromDateAndTime(dateKey, noteTime);
    if (!timestamp) { say('Enter a valid time.', true); return; }
    if (!noteText.trim()) { say('Write something in the note first.', true); return; }
    const saved = editingNote
      ? updateNote(editingNote, { timestamp, category: noteCategory, content: noteText })
      : addNote({ timestamp, category: noteCategory, content: noteText });
    if (saved) { say(editingNote ? 'Note updated.' : 'Note added.'); cancelNote(); }
    else say('The note could not be saved. Browser storage may be unavailable. Export a backup if your data is still visible.', true);
  };

  const remove = (event: TimelineEvent) => {
    const saved =
      event.kind === 'meal' || event.kind === 'hypo-treatment' ? deleteMealLog(event.sourceId)
      : event.kind === 'insulin' ? deleteInsulinLog(event.sourceId)
      : event.kind === 'activity' ? deleteActivityLog(event.sourceId)
      : event.kind === 'glucose' ? deleteManualReading(event.sourceId)
      : deleteNote(event.sourceId);
    setConfirmDelete(null);
    say(saved ? 'Record deleted.' : 'Delete not saved. Export a backup before leaving this page.', !saved);
  };

  const editInQuickLog = (event: TimelineEvent) => {
    requestQuickLog(event.kind === 'insulin' ? 'insulin' : 'meal', event.sourceId);
    setActiveSection('quick-log');
  };

  const noteForm = (
    <form onSubmit={saveNote} className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700" aria-label={editingNote ? 'Edit note' : 'Add a note'}>
      <div className="flex flex-wrap gap-3">
        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Time
          <input type="time" required value={noteTime} onChange={(e) => setNoteTime(e.target.value)} className={`${field} mt-1 block`} />
        </label>
        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Type
          <select value={noteCategory} onChange={(e) => setNoteCategory(e.target.value as NoteLogEntry['category'])} className={`${field} mt-1 block`}>
            {NOTE_CATEGORIES.map((c) => <option key={c} value={c}>{NOTE_CATEGORY_LABELS[c]}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">Note
        <textarea value={noteText} onChange={(e) => setNoteText(e.target.value)} maxLength={MAX_NOTE_LENGTH} rows={3}
          className={`${field} mt-1 block h-auto w-full py-2`} placeholder="For example: slept badly, started a new sensor, travelled today" />
        <span className="text-[11px] text-slate-500 dark:text-slate-400">{noteText.length}/{MAX_NOTE_LENGTH}</span>
      </label>
      <div className="flex gap-2">
        <button type="submit" className="min-h-[40px] rounded-lg bg-nest-700 px-4 text-xs font-semibold text-white hover:bg-nest-800">{editingNote ? 'Save changes' : 'Save note'}</button>
        <button type="button" onClick={cancelNote} className={smallButton}>Cancel</button>
      </div>
    </form>
  );

  return (
    <section id="my-diabetes-timeline" className="nest-card p-5 sm:p-6 space-y-4" aria-labelledby="timeline-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">My Diabetes Timeline</p>
          <h2 id="timeline-title" className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            {parseDateKey(dateKey)?.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Built from your own records, not a separate copy. Editing or deleting here changes the original entry.
            {includeSample && ' Sample data is shown and is marked as sample.'}
          </p>
        </div>
        <button type="button" onClick={startAdd} className={smallButton}><Plus size={16} aria-hidden="true" /> Add a note</button>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Choose a day">
        <button type="button" className={smallButton} aria-label="Previous day" onClick={() => setDateKey(shiftDateKey(dateKey, -1))}><ChevronLeft size={16} aria-hidden="true" /></button>
        <input type="date" aria-label="Timeline date" value={dateKey} max={todayKey} className={field}
          onChange={(e) => { if (parseDateKey(e.target.value)) setDateKey(e.target.value); }} />
        <button type="button" className={smallButton} aria-label="Next day" disabled={isToday} onClick={() => setDateKey(shiftDateKey(dateKey, 1))}><ChevronRight size={16} aria-hidden="true" /></button>
        {!isToday && <button type="button" className={smallButton} onClick={() => setDateKey(todayKey)}>Today</button>}
      </div>

      <div role="group" aria-label="Show event types" className="flex flex-wrap gap-1.5">
        {TIMELINE_KINDS.map(({ kind, label, symbol }) => (
          <button key={kind} type="button" aria-pressed={!hidden.has(kind)} onClick={() => setHidden((h) => toggle(h, kind))}
            className={`min-h-[40px] rounded-lg border px-3 text-xs font-medium ${!hidden.has(kind)
              ? 'border-slate-900 bg-slate-100 text-slate-900 dark:border-white dark:bg-slate-800 dark:text-white'
              : 'border-slate-200 text-slate-500 line-through dark:border-slate-700 dark:text-slate-400'}`}>
            <span className="font-bold no-underline">{symbol}</span> {label}
          </button>
        ))}
      </div>

      {(adding || editingNote) && noteForm}
      {status && <p role={status.error ? 'alert' : 'status'} className={`text-xs ${status.error ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-800 dark:text-emerald-300'}`}>{status.text}</p>}

      {dayEvents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
          {hidden.size > 0 && eventsForDay(allEvents, dateKey).length > 0
            ? 'Nothing to show with these filters. Turn an event type back on above.'
            : 'No records for this day.'}
          {latestWithRecords && latestWithRecords !== dateKey && (
            <button type="button" className="ml-2 font-semibold text-nest-700 underline dark:text-nest-300" onClick={() => setDateKey(latestWithRecords)}>
              Go to your latest day with records
            </button>
          )}
        </div>
      ) : (
        <ol className="space-y-2" aria-label="Events for the selected day">
          {dayEvents.map((event) => {
            const open = expanded.has(event.id);
            const symbol = TIMELINE_KINDS.find((k) => k.kind === event.kind)?.symbol ?? '?';
            const hasDetails = event.details.length > 0 || Boolean(event.glucose?.grouped);
            return (
              <li key={event.id} id={`timeline-event-${event.id}`} tabIndex={-1}
                className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 w-16 shrink-0 font-mono text-xs text-slate-600 dark:text-slate-300">
                    {new Date(event.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <span aria-hidden="true" className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-800 dark:bg-slate-700 dark:text-slate-100">{symbol}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {event.title}
                      {event.isSample && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">Sample</span>}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{event.glucose ? glucoseSummary(event) : event.summary}</p>
                  </div>
                  {(hasDetails || event.edit || event.canDelete) && (
                    <button type="button" aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} details for ${event.title}`}
                      onClick={() => setExpanded((s) => toggle(s, event.id))} className={smallButton}>
                      <ChevronDown size={16} aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : undefined }} />
                    </button>
                  )}
                </div>

                {open && (
                  <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                    {event.details.length > 0 && (
                      <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                        {event.details.map((d) => (
                          <div key={d.label}><dt className="uppercase tracking-wide text-slate-500 dark:text-slate-400">{d.label}</dt><dd className="text-slate-800 dark:text-slate-100">{d.value}</dd></div>
                        ))}
                      </dl>
                    )}
                    {event.kind === 'insulin' && <p className="text-[11px] text-slate-500 dark:text-slate-400">This is an entry you recorded. GlucoNest does not suggest or check insulin doses.</p>}
                    <div className="flex flex-wrap gap-2">
                      {event.edit === 'quick-log' && <button type="button" className={smallButton} onClick={() => editInQuickLog(event)}><Pencil size={14} aria-hidden="true" /> Edit in Quick Log</button>}
                      {event.edit === 'inline' && <button type="button" className={smallButton} onClick={() => startEditNote(event)}><Pencil size={14} aria-hidden="true" /> Edit note</button>}
                      {event.canDelete && confirmDelete !== event.id && <button type="button" className={smallButton} onClick={() => setConfirmDelete(event.id)}><Trash2 size={14} aria-hidden="true" /> Delete</button>}
                      {confirmDelete === event.id && (
                        <>
                          <span className="self-center text-xs text-slate-700 dark:text-slate-200">Delete this record permanently?</span>
                          <button type="button" className="min-h-[40px] rounded-lg bg-rose-700 px-3 text-xs font-semibold text-white hover:bg-rose-800" onClick={() => remove(event)}>Yes, delete</button>
                          <button type="button" className={smallButton} onClick={() => setConfirmDelete(null)}>Keep it</button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
