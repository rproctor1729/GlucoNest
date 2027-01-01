'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useModalFocus } from '@/components/common/useModalFocus';
import { useApp } from '@/context/AppContext';
import { X, Utensils, Syringe, Activity, Check, Plus, Sparkles } from 'lucide-react';
import { parseQuickEntry, timestampFor, describeEntry, activityTypeFor, type QuickEntry, type QuickEntryResult } from '@/utils/quickEntry';

// timestamp is set for typed entries ("2u 15m ago"); taps leave it empty and use the current time.
type PendingInsulin = { units: number; subType: 'rapid' | 'basal' | 'unspecified'; label: string; timestamp?: string };

export default function OneTapLogModal() {
  const {
    isOneTapModalOpen,
    setIsOneTapModalOpen,
    addMealLog,
    addInsulinLog,
    addActivityLog,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'carbs' | 'insulin' | 'exercise'>('carbs');
  const [customValue, setCustomValue] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [insulinSubtype, setInsulinSubtype] = useState<'rapid' | 'basal' | 'unspecified'>('unspecified');
  const [justLogged, setJustLogged] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const closing = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishSaved = () => {
    closing.current = true;
    closeTimer.current = setTimeout(() => setIsOneTapModalOpen(false), 700);
  };
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);
  // Insulin is never logged on a single tap: the user must confirm the exact dose first.
  const [pendingInsulin, setPendingInsulin] = useState<PendingInsulin | null>(null);
  const [typedText, setTypedText] = useState<string>('');
  const [typedReview, setTypedReview] = useState<QuickEntryResult | null>(null);
  const reviewedAt = useRef<number>(0);

  // Clear any unconfirmed dose and typed entry when the modal closes.
  useEffect(() => {
    if (!isOneTapModalOpen) {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      closing.current = false;
      setJustLogged(null);
      setSaveFailed(false);
      setCustomValue('');
      setNote('');
      setInsulinSubtype('unspecified');
      setPendingInsulin(null);
      setTypedText('');
      setTypedReview(null);
    }
  }, [isOneTapModalOpen]);

  const dialogRef = useModalFocus(isOneTapModalOpen, () => setIsOneTapModalOpen(false));
  if (!isOneTapModalOpen) return null;

  const handleInstantLog = (
    type: 'carbs' | 'exercise',
    value: number,
    itemNote?: string
  ) => {
    if (closing.current) return;
    const timestamp = new Date().toISOString();
    let saved: boolean;

    if (type === 'carbs') {
      saved = addMealLog({
        timestamp,
        mealType: 'snack',
        name: itemNote || `${value}g Carbs`,
        items: [
          {
            foodId: 'quick-log-carb',
            name: itemNote || 'One-tap Carbs',
            servings: 1,
            servingDescription: `${value}g portion`,
            carbsPerServing: value,
            totalCarbs: value,
          },
        ],
        totalCarbs: value,
        notes: note || undefined,
        isDemo: false,
      });
    } else {
      saved = addActivityLog({
        timestamp,
        type: activityTypeFor(itemNote || note || ''),
        durationMinutes: value,
        intensity: 'unspecified',
        notes: itemNote || note || undefined,
        isDemo: false,
      });
    }

    setJustLogged(saved
      ? `${value}${type === 'carbs' ? 'g carbs' : ' min activity'} logged`
      : 'Not saved. Your entry is still here.');
    setSaveFailed(!saved);
    if (saved) finishSaved();
  };

  const confirmInsulin = () => {
    if (!pendingInsulin || pendingInsulin.subType === 'unspecified' || closing.current) return;
    const saved = addInsulinLog({
      timestamp: pendingInsulin.timestamp ?? new Date().toISOString(),
      type: pendingInsulin.subType,
      units: pendingInsulin.units,
      notes: pendingInsulin.label || note || undefined,
      isDemo: false,
    });
    if (saved) setPendingInsulin(null);
    setJustLogged(saved
      ? `${pendingInsulin.units}u insulin logged`
      : 'Not saved. Your entry is still here.');
    setSaveFailed(!saved);
    if (saved) finishSaved();
  };

  const requestInsulin = (units: number, subType: 'rapid' | 'basal' | 'unspecified', label: string) => {
    if (closing.current) return;
    setPendingInsulin({ units, subType, label });
  };

  const reviewTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedText.trim()) return;
    reviewedAt.current = Date.now();
    setTypedReview(parseQuickEntry(typedText));
  };

  // Carbs and activity are saved on this step. Insulin is only staged; it is recorded after the confirmation below.
  const saveTyped = () => {
    if (closing.current || pendingInsulin || !typedReview || typedReview.errors.length > 0 || typedReview.entries.length === 0) return;
    const insulinEntries = typedReview.entries.filter(
      (entry): entry is Extract<QuickEntry, { kind: 'insulin' }> => entry.kind === 'insulin'
    );
    if (insulinEntries.length > 1) {
      setTypedReview({ entries: typedReview.entries, errors: ['Put one insulin dose on each line, so each dose can be confirmed separately.'] });
      return;
    }

    const now = reviewedAt.current;
    let savedCount = 0;
    const failed: QuickEntry[] = [];
    for (const entry of typedReview.entries) {
      if (entry.kind === 'insulin') continue;
      const timestamp = timestampFor(entry, now);
      const saved = entry.kind === 'carbs'
        ? addMealLog({
            timestamp,
            mealType: 'snack',
            name: entry.label || `${entry.grams}g Carbs`,
            items: [
              {
                foodId: 'quick-log-carb',
                name: entry.label || 'Typed carbs',
                servings: 1,
                servingDescription: `${entry.grams}g portion`,
                carbsPerServing: entry.grams,
                totalCarbs: entry.grams,
              },
            ],
            totalCarbs: entry.grams,
            isDemo: false,
          })
        : addActivityLog({
            timestamp,
            type: activityTypeFor(entry.label),
            durationMinutes: entry.minutes,
            intensity: 'unspecified',
            isDemo: false,
          });
      if (saved) savedCount += 1;
      else failed.push(entry);
    }

    const insulin = insulinEntries[0];
    if (failed.length) {
      // Successful rows are removed from the retry list, so a retry cannot duplicate them.
      const remaining = [...failed, ...insulinEntries];
      setTypedText(remaining.map(entry => entry.raw).join(', '));
      setTypedReview({ entries: remaining, errors: [] });
      setSaveFailed(true);
      setJustLogged(`${savedCount} saved; ${failed.length} not saved. Review the remaining entries and retry.`);
      return;
    }
    setSaveFailed(false);
    setTypedText('');
    setTypedReview(null);

    if (insulin) {
      setPendingInsulin({
        units: insulin.units,
        subType: insulin.subType,
        label: insulin.raw,
        timestamp: timestampFor(insulin, now),
      });
      setActiveTab('insulin');
      setJustLogged(savedCount ? `${savedCount} saved. Confirm the insulin dose below.` : 'Confirm the insulin dose below.');
      return;
    }

    setJustLogged(`${savedCount} ${savedCount === 1 ? 'entry' : 'entries'} saved`);
    finishSaved();
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(customValue);
    if (isNaN(val) || val <= 0) return;

    if (activeTab === 'insulin') {
      requestInsulin(val, insulinSubtype, note);
      return;
    }
    handleInstantLog(activeTab, val, note);
  };

  return (
    <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-3 sm:p-4 bg-slate-900/60 animate-fadeIn">
      <div
        ref={dialogRef} tabIndex={-1} className="w-full max-w-lg max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain bg-white dark:bg-[#0f1723] text-slate-900 dark:text-slate-100 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-labelledby="one-tap-title"
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-nest-500"></span>
              <h2 id="one-tap-title" className="text-base font-semibold text-slate-900 dark:text-white">
                One-tap log
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Record your own meals, activity and insulin.
            </p>
          </div>
          <button
            onClick={() => setIsOneTapModalOpen(false)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close one-tap log"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Typed quick entry: review first, then save */}
        <div className="shrink-0 p-3 border-b border-slate-100 dark:border-slate-800/80">
          <form onSubmit={reviewTyped} className="space-y-2">
            <label htmlFor="quick-entry-text" className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Type a quick entry
            </label>
            <div className="flex gap-2">
              <input
                id="quick-entry-text"
                type="text"
                value={typedText}
                onChange={(e) => { setTypedText(e.target.value); setTypedReview(null); }}
                placeholder="e.g. 45g carbs, run 30m"
                autoComplete="off"
                aria-describedby="quick-entry-help"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-nest-500/50"
              />
              <button
                type="submit"
                disabled={!typedText.trim()}
                className="px-4 py-2.5 rounded-xl border border-nest-600 text-nest-700 dark:text-nest-300 disabled:opacity-40 text-xs font-medium transition-colors"
              >
                Review
              </button>
            </div>
            <p id="quick-entry-help" className="text-[11px] text-slate-500 dark:text-slate-400">
              Separate several entries with commas. Insulin is recorded only after you confirm the dose.
            </p>
          </form>

          {typedReview && (
            <div className="mt-3 space-y-2">
              {typedReview.errors.length > 0 && (
                <ul role="alert" className="space-y-1 text-xs text-amber-800 dark:text-amber-200">
                  {typedReview.errors.map((error, index) => <li key={index}>{error}</li>)}
                </ul>
              )}
              {typedReview.entries.length > 0 && (
                <ul aria-label="Entries to save" className="space-y-1 text-xs font-mono text-slate-700 dark:text-slate-300">
                  {typedReview.entries.map((entry, index) => <li key={`${entry.raw}-${index}`}>{describeEntry(entry)}</li>)}
                </ul>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Carbs and activity save now. Insulin waits for your confirmation.</span>
                <button
                  type="button"
                  onClick={saveTyped}
                  disabled={closing.current || !!pendingInsulin || typedReview.errors.length > 0 || typedReview.entries.length === 0}
                  className="px-4 py-2 rounded-xl bg-nest-600 hover:bg-nest-700 disabled:opacity-40 text-white text-xs font-semibold"
                >
                  Save entries
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Tab Switcher */}
        <div className="shrink-0 p-3 bg-slate-50 dark:bg-[#0f161e] border-b border-slate-100 dark:border-slate-800/80 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => { setActiveTab('carbs'); setPendingInsulin(null); }}
            className={`py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'carbs'
                ? 'bg-white dark:bg-slate-800 text-nest-600 dark:text-nest-400 shadow-sm border border-slate-200 dark:border-slate-700'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Utensils className="w-3.5 h-3.5" />
            <span>Carbs</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('insulin')}
            className={`py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'insulin'
                ? 'bg-white dark:bg-slate-800 text-nest-600 dark:text-nest-400 shadow-sm border border-slate-200 dark:border-slate-700'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Syringe className="w-3.5 h-3.5" />
            <span>Insulin</span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('exercise'); setPendingInsulin(null); }}
            className={`py-2 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'exercise'
                ? 'bg-white dark:bg-slate-800 text-nest-600 dark:text-nest-400 shadow-sm border border-slate-200 dark:border-slate-700'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Activity</span>
          </button>
        </div>

        {/* Feedback Banner */}
        {justLogged && (
          <div role={saveFailed ? "alert" : "status"} className={`${saveFailed ? "bg-amber-800" : "bg-emerald-700"} text-white py-2 px-4 text-center text-xs font-semibold flex items-center justify-center gap-2 animate-fadeIn`}>
            {!saveFailed && <Check className="w-4 h-4" />}
            <span>{justLogged}</span>
          </div>
        )}

        {/* Tab Content */}
        <div className="shrink-0 p-4 sm:p-5 space-y-5">
          {activeTab === 'carbs' && (
            <div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2.5">
                Instant Carbs Presets
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { label: 'Hypo Rescue', value: 15, sub: 'Glucon-D / Juice' },
                  { label: 'Snack / Fruit', value: 25, sub: 'Papaya / Apple' },
                  { label: 'Lunch / Roti', value: 45, sub: '2 Chapatis + Dal' },
                  { label: 'Dinner / Rice', value: 65, sub: 'Rice bowl' },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleInstantLog('carbs', item.value, item.label)}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 hover:border-nest-500 hover:bg-nest-50/50 dark:hover:bg-nest-950/20 text-center transition-all group"
                  >
                    <div className="text-xl font-bold font-mono text-slate-900 dark:text-white group-hover:text-nest-600 dark:group-hover:text-nest-400">
                      +{item.value}g
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.label}
                    </div>
                  </button>
                ))}
              </div>

              {/* Indian favorites defaults */}
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] text-slate-400 uppercase tracking-wider block mb-2">
                  Indian Favorites (estimates; count your own portions):
                </span>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: '3 Idlis + Sambar', carbs: 45 },
                    { label: '2 Phulkas + Dal', carbs: 48 },
                    { label: '1 Katori Poha', carbs: 32 },
                  ].map((rec) => (
                    <button
                      key={rec.label}
                      type="button"
                      onClick={() => handleInstantLog('carbs', rec.carbs, rec.label)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-nest-400 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition-colors"
                    >
                      <Sparkles className="w-3 h-3 text-nest-500" />
                      <span>{rec.label}</span>
                      <span className="font-mono text-slate-400">({rec.carbs}g)</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'insulin' && (
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Select Dose
                </div>
                <div className="flex items-center bg-slate-100 dark:bg-slate-900 rounded-lg p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => { setInsulinSubtype('rapid'); setPendingInsulin(null); }}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      insulinSubtype === 'rapid'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Rapid Bolus
                  </button>
                  <button
                    type="button"
                    onClick={() => { setInsulinSubtype('basal'); setPendingInsulin(null); }}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      insulinSubtype === 'basal'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Basal / Long
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300">Enter the insulin amount you already took using the custom entry below.</p>

              {pendingInsulin && (
                <div role="region" aria-label="Confirm insulin dose" className="mt-4 p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 space-y-3">
                  <p className="text-xs text-amber-900 dark:text-amber-200">
                    Confirm you gave <strong className="font-mono">{pendingInsulin.units}u</strong>. Select the insulin type you actually used. This only records the dose; it does not calculate one.
                  </p>
                  <label className="block text-xs font-semibold">
                    Insulin type
                    <select value={pendingInsulin.subType} onChange={e => setPendingInsulin({ ...pendingInsulin, subType: e.target.value as PendingInsulin['subType'] })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2">
                      <option value="unspecified">Choose type</option>
                      <option value="rapid">Rapid</option>
                      <option value="basal">Basal</option>
                    </select>
                  </label>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingInsulin(null)}
                      className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={confirmInsulin}
                      disabled={pendingInsulin.subType === 'unspecified' || closing.current}
                      className="px-4 py-2 rounded-xl bg-nest-600 hover:bg-nest-700 text-white text-xs font-semibold"
                    >
                      Yes, log {pendingInsulin.units}u
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'exercise' && (
            <div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2.5">
                Activity Presets
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[
                  { mins: 15, label: 'Gentle Walk', icon: '🚶' },
                  { mins: 30, label: 'Brisk Walk', icon: '🚶‍♂️' },
                  { mins: 45, label: 'Run / Jog', icon: '🏃' },
                  { mins: 30, label: 'Gym / Strength', icon: '🏋️' },
                  { mins: 45, label: 'Cycling', icon: '🚴' },
                  { mins: 25, label: 'Yoga / Asana', icon: '🧘' },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleInstantLog('exercise', item.mins, item.label)}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 hover:border-nest-500 text-left transition-all"
                  >
                    <div className="text-lg">{item.icon}</div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white mt-1">{item.label}</div>
                    <div className="text-[11px] font-mono text-slate-500">{item.mins} minutes</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick Custom Input Row */}
          <form onSubmit={handleCustomSubmit} className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex gap-2">
              <input
                type="number"
                step="any"
                aria-label={activeTab === 'carbs' ? 'Custom grams' : activeTab === 'insulin' ? 'Custom units' : 'Minutes'}
                placeholder={
                  activeTab === 'carbs'
                    ? 'Custom grams (e.g. 35)'
                    : activeTab === 'insulin'
                    ? 'Custom units (e.g. 2.5)'
                    : 'Minutes (e.g. 40)'
                }
                value={customValue}
                onChange={(e) => setCustomValue(e.target.value)}
                className="min-w-0 flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-nest-500/50"
              />
              <button
                type="submit"
                disabled={!customValue}
                className="px-4 py-2.5 rounded-xl bg-nest-600 hover:bg-nest-700 disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>{activeTab === 'insulin' ? 'Review' : 'Log'}</span>
              </button>
            </div>
            <input
              type="text"
              placeholder="Optional note (e.g. '2 rotis with dal', 'post-dinner walk')"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-nest-500"
            />
          </form>
        </div>

        {/* Footer info */}
        <div className="shrink-0 px-5 py-3 bg-slate-50 dark:bg-[#0f161e] border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400">
          Logs are saved in this browser. Insulin doses need confirmation before they are recorded.
        </div>
      </div>
    </div>
  );
}
