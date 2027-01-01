'use client';

import { useModalFocus } from '@/components/common/useModalFocus';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { prepareTimerChime, type ChimeAudioContext, type TimerChime } from '@/utils/timerChime';
import {
  createCountdown,
  formatClock,
  hasFinished,
  isRunning,
  pauseCountdown,
  remainingSeconds,
  resetCountdown,
  startCountdown,
  type CountdownState,
} from '@/utils/wallClockTimer';
import {
  EMERGENCY_NUMBER,
  FAST_CARB_AMOUNT_NOTE,
  FAST_CARB_OPTIONS,
  HYPO_LOW_MGDL,
  HYPO_LOW_MMOL,
  isHypoSosApproved,
  HYPO_SOS_REVIEW_NOTICE,
  HYPO_TIMER_MINUTES,
  SEVERE_ACTIONS,
  SEVERE_SIGNS,
  TIMER_LIMITS_NOTE,
} from '@/data/hypoSos';
import { useApp } from '@/context/AppContext';
import {
  Check,
  Clock,
  Minimize2,
  Phone,
  ShieldAlert,
  Vibrate,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

const DURATION_MS = HYPO_TIMER_MINUTES * 60 * 1000;

// The pending guidance (including its timer) must never be mounted before review.
export default function HypoEmergencyModal() {
  return isHypoSosApproved() ? <ReviewedHypoEmergencyModal /> : <EmergencyContactDialog />;
}

function EmergencyContactDialog() {
  const { isHypoModalOpen, setIsHypoModalOpen } = useApp();
  const close = () => setIsHypoModalOpen(false);
  const modalRef = useModalFocus(isHypoModalOpen, close);

  if (!isHypoModalOpen) return null;
  return (
    <div ref={modalRef} tabIndex={-1} className="fixed inset-0 z-[90] flex overflow-y-auto bg-slate-950/75 p-3 backdrop-blur-sm">
      <section className="m-auto w-full max-w-lg overflow-hidden rounded-2xl bg-white text-slate-900 shadow-xl dark:bg-[var(--surface)] dark:text-slate-100"
        role="dialog" aria-modal="true" aria-labelledby="hypo-contact-title">
        <header className="flex items-center justify-between gap-3 bg-rose-600 px-5 py-3 text-white">
          <div className="flex items-center gap-3">
            <ShieldAlert size={22} aria-hidden="true" />
            <h2 id="hypo-contact-title" className="text-xl font-bold">Hypo SOS</h2>
          </div>
          <button type="button" className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white/20" onClick={close} aria-label="Close Hypo SOS"><X size={20} /></button>
        </header>
        <div className="space-y-4 p-5">
          <p role="note" className="rounded-lg p-3 text-sm bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            {HYPO_SOS_REVIEW_NOTICE} The step-by-step guidance and recheck timer are unavailable until review is complete.
          </p>
          <p>For an emergency, contact local emergency services. Do not wait for this app.</p>
          <a href={`tel:${EMERGENCY_NUMBER}`} className="flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 py-3 font-semibold bg-rose-700 text-white hover:bg-rose-800">
            <Phone size={20} aria-hidden="true" /> Call {EMERGENCY_NUMBER} (India)
          </a>
          <p className="text-sm text-slate-600 dark:text-slate-300">Outside India, use your local emergency number.</p>
        </div>
      </section>
    </div>
  );
}

function ReviewedHypoEmergencyModal() {
  const { isHypoModalOpen, setIsHypoModalOpen } = useApp();

  // The countdown is derived from wall-clock timestamps, so it stays correct after the
  // tab was throttled or suspended. The interval below only refreshes what is displayed.
  const [countdown, setCountdown] = useState<CountdownState>(() => createCountdown(DURATION_MS));
  const [now, setNow] = useState(() => Date.now());
  const [finished, setFinished] = useState(false);
  const [carbTaken, setCarbTaken] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [soundError, setSoundError] = useState<string | null>(null);
  const chimeRef = useRef<TimerChime | null>(null);
  const running = isRunning(countdown);
  const vibrationSupported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  useEffect(() => () => {
    void chimeRef.current?.cancel();
    chimeRef.current = null;
  }, []);

  const cancelChime = useCallback(() => {
    void chimeRef.current?.cancel();
    chimeRef.current = null;
  }, []);

  const armChime = () => {
    cancelChime();
    chimeRef.current = prepareTimerChime(() => {
      const AudioCtor = window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      return AudioCtor ? new AudioCtor() as unknown as ChimeAudioContext : null;
    });
  };

  // Refresh the display while running, and immediately when the page becomes visible again.
  useEffect(() => {
    if (!running) return;
    const refresh = () => setNow(Date.now());
    refresh();
    const interval = window.setInterval(refresh, 250);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [running]);

  // When time is up: alert (sound / vibration where supported) and bring the dialog back.
  useEffect(() => {
    if (!running || !hasFinished(countdown, now)) return;
    setCountdown((state) => ({ ...pauseCountdown(state, now), remainingMs: 0 }));
    setFinished(true);
    setIsHypoModalOpen(true);
    if (vibrationEnabled && vibrationSupported) navigator.vibrate([300, 150, 300, 150, 300]);
    const chime = chimeRef.current;
    if (soundEnabled && chime) {
      chime.play();
      void chime.status.then((result) => {
        if (result === 'error' || result === 'blocked') {
          setSoundError('The timer finished, but this browser could not play the optional chime.');
        }
      });
    }
  }, [running, countdown, now, soundEnabled, vibrationEnabled, vibrationSupported, setIsHypoModalOpen]);

  const secondsLeft = remainingSeconds(countdown, now);
  const formattedTime = formatClock(secondsLeft);
  const started = running || countdown.remainingMs !== countdown.durationMs;

  const startTimer = () => {
    if (soundEnabled) armChime();
    setFinished(false);
    setSoundError(null);
    const at = Date.now();
    setNow(at);
    setCountdown((state) => startCountdown(state, at));
  };
  const pauseTimer = () => {
    cancelChime();
    setCountdown((state) => pauseCountdown(state, Date.now()));
  };
  const resetTimer = () => {
    cancelChime();
    setCountdown((state) => resetCountdown(state));
    setFinished(false);
    setCarbTaken(null);
    setSoundError(null);
  };
  // Closing for good stops everything. Minimising keeps the timer running in a small pill.
  const closeAndReset = () => {
    resetTimer();
    setIsHypoModalOpen(false);
  };
  const minimise = () => {
    if (running) setIsHypoModalOpen(false);
    else closeAndReset();
  };

  const modalRef = useModalFocus(isHypoModalOpen, minimise);

  if (!isHypoModalOpen) {
    return running ? (
      <button
        type="button"
        className="hypo-pill bg-rose-600 text-white hover:bg-rose-700"
        onClick={() => setIsHypoModalOpen(true)}
        aria-label={`Hypo SOS timer running. About ${Math.ceil(secondsLeft / 60)} minutes left. Open`}
      >
        <Clock size={16} className="inline mr-2 -mt-0.5" aria-hidden="true" />
        Recheck in {formattedTime}
        <style jsx>{`
          .hypo-pill { position: fixed; left: 12px; bottom: 12px; z-index: 80; min-height: 52px; padding: 8px 16px; border-radius: 9999px; font-size: 15px; font-weight: 700; box-shadow: 0 8px 28px rgba(0, 0, 0, 0.3); }
        `}</style>
      </button>
    ) : null;
  }

  return (
    <div ref={modalRef} tabIndex={-1} className="hypo-overlay fixed inset-0 z-[90] bg-slate-950/75 backdrop-blur-sm">
      <section
        className="hypo-dialog bg-white text-slate-900 dark:bg-[var(--surface)] dark:text-slate-100"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hypo-title"
      >
        <header className="hypo-header bg-rose-600 text-white">
          <div className="hypo-heading">
            <span className="hypo-shield">
              <ShieldAlert size={22} />
            </span>
            <div>
              <h2 id="hypo-title">Hypo SOS</h2>
            </div>
          </div>
          <button
            type="button"
            className="hypo-close"
            onClick={minimise}
            aria-label={running ? 'Minimise Hypo SOS and keep the timer running' : 'Close Hypo SOS'}
          >
            {running ? <Minimize2 size={20} /> : <X size={20} />}
          </button>
        </header>

        <div className="hypo-content">
          {finished && (
            <p role="alert" className="hypo-severe border-amber-400 bg-amber-50 text-amber-950 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-100">
              <strong>{HYPO_TIMER_MINUTES} minutes have passed. Recheck your glucose now.</strong>
            </p>
          )}

          {/* Severe emergency comes first so it is never missed. */}
          <aside
            className="hypo-severe border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-100"
            aria-labelledby="hypo-severe-title"
          >
            <h3 id="hypo-severe-title" className="flex items-center gap-2">
              <ShieldAlert size={18} aria-hidden="true" /> Severe emergency: do not give food or drink
            </h3>
            <ul>
              {SEVERE_SIGNS.map((sign) => <li key={sign}>{sign}</li>)}
            </ul>
            <ul>
              {SEVERE_ACTIONS.map((action) => <li key={action}>{action}</li>)}
            </ul>
            <a href={`tel:${EMERGENCY_NUMBER}`} className="hypo-call bg-rose-700 text-white hover:bg-rose-800">
              <Phone size={20} aria-hidden="true" /> Call {EMERGENCY_NUMBER} (India)
            </a>
          </aside>

          {/* Awake and able to swallow safely */}
          <section className="hypo-choices" aria-labelledby="hypo-carbs-title">
            <div className="hypo-step-heading">
              <span className="hypo-step bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                01
              </span>
              <h3 id="hypo-carbs-title">Awake and able to swallow safely? Take fast-acting carbohydrate</h3>
            </div>

            <div className="hypo-options">
              {FAST_CARB_OPTIONS.map((option) => {
                const selected = carbTaken === option.name;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setCarbTaken(option.name);
                      if (!started) startTimer();
                    }}
                    className={`hypo-option ${
                      selected
                        ? 'border-rose-500 bg-rose-50/90 dark:border-rose-500 dark:bg-rose-950/40 ring-2 ring-rose-500/20'
                        : 'border-slate-200 bg-slate-50/70 hover:border-rose-300 hover:bg-rose-50/30 dark:border-slate-700 dark:bg-slate-900/50 dark:hover:border-rose-500/50 dark:hover:bg-rose-950/30'
                    }`}
                  >
                    <div className="hypo-option-top">
                      <span className="hypo-food-icon" aria-hidden="true">
                        {option.icon}
                      </span>
                      {selected ? (
                        <span className="hypo-check-badge bg-rose-600 text-white">
                          <Check size={13} strokeWidth={3} />
                          <span>Taken</span>
                        </span>
                      ) : (
                        <span className="hypo-tag text-slate-500 dark:text-slate-400">
                          {option.tag}
                        </span>
                      )}
                    </div>
                    <div className="hypo-option-copy">
                      <strong>{option.name}</strong>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="hypo-option-amount mt-2 text-slate-600 dark:text-slate-300">{FAST_CARB_AMOUNT_NOTE}</p>
          </section>

          <section
            className="hypo-timer-panel border-slate-200 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-900/50"
            aria-labelledby="hypo-timer-title"
          >
            <div className="hypo-timer-heading">
              <div className="hypo-step-heading">
                <span className="hypo-step bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  02
                </span>
                <Clock size={16} className="text-rose-600 dark:text-rose-300" aria-hidden="true" />
                <h3 id="hypo-timer-title">Wait {HYPO_TIMER_MINUTES} minutes, then recheck</h3>
              </div>

              <div className="hypo-toggles">
                <button
                  type="button"
                  className="text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  onClick={() => {
                    if (soundEnabled) cancelChime();
                    else if (running) armChime();
                    setSoundEnabled(!soundEnabled);
                  }}
                  aria-pressed={soundEnabled}
                  aria-label={soundEnabled ? 'Mute timer chime' : 'Enable timer chime'}
                >
                  {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
                </button>
                {vibrationSupported && (
                  <button
                    type="button"
                    className={vibrationEnabled ? 'text-slate-900 dark:text-white' : 'text-slate-400'}
                    onClick={() => setVibrationEnabled(!vibrationEnabled)}
                    aria-pressed={vibrationEnabled}
                    aria-label={vibrationEnabled ? 'Turn timer vibration off' : 'Turn timer vibration on'}
                  >
                    <Vibrate size={18} />
                  </button>
                )}
              </div>
            </div>

            <div className="hypo-timer-main">
              <div className="hypo-time" role="timer" aria-label="Time until glucose recheck">
                {formattedTime}
              </div>
              <div className="hypo-timer-actions">
                <button
                  type="button"
                  onClick={running ? pauseTimer : startTimer}
                  className="hypo-timer-primary bg-rose-600 text-white hover:bg-rose-700 shadow-sm"
                >
                  {running
                    ? 'Pause timer'
                    : secondsLeft === 0
                    ? 'Restart timer'
                    : started
                    ? 'Resume timer'
                    : `Start ${HYPO_TIMER_MINUTES} min timer`}
                </button>
                <button
                  type="button"
                  onClick={resetTimer}
                  className="hypo-reset border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Reset
                </button>
              </div>
            </div>

            <p className="hypo-recheck text-slate-600 dark:text-slate-300">
              If glucose is still below {HYPO_LOW_MGDL} mg/dL ({HYPO_LOW_MMOL} mmol/L), or you still feel unwell, follow your care plan. That may mean repeating treatment or getting help.
            </p>
            <p className="hypo-limits text-slate-600 dark:text-slate-300">{TIMER_LIMITS_NOTE}</p>
            {soundError && (
              <p role="status" className="hypo-sound-error text-amber-700 dark:text-amber-300">
                {soundError}
              </p>
            )}
          </section>
        </div>

        <footer className="hypo-footer border-slate-200 dark:border-slate-700">
          {running && (
            <button
              type="button"
              onClick={minimise}
              className="hypo-done border border-slate-300 text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <Minimize2 size={16} className="inline mr-1.5 -mt-0.5" aria-hidden="true" />
              Minimise, keep timer
            </button>
          )}
          <button
            type="button"
            onClick={closeAndReset}
            className="hypo-done bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500 shadow-sm"
          >
            <Check size={16} className="inline mr-1.5 -mt-0.5" aria-hidden="true" />
            I feel better / Close
          </button>
        </footer>
      </section>

      <style jsx>{`
        .hypo-overlay {
          display: flex;
          padding: 12px;
          overflow-y: auto;
        }
        .hypo-dialog {
          width: 100%;
          max-width: 680px;
          flex-shrink: 0;
          margin: auto;
          border-radius: 18px;
          box-shadow: 0 28px 100px rgba(0, 0, 0, 0.4);
          overflow: hidden;
        }
        .hypo-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 14px 20px;
        }
        .hypo-heading {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .hypo-shield {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 38px;
          height: 38px;
          border: 1px solid rgba(255, 255, 255, 0.35);
          border-radius: 10px;
          background: rgba(255, 255, 255, 0.15);
        }
        .hypo-header h2 {
          font-family: var(--font-body), sans-serif;
          font-size: 22px;
          font-weight: 700;
          letter-spacing: -0.03em;
          line-height: 1.2;
          margin: 0;
        }
        .hypo-close {
          min-width: 36px;
          min-height: 36px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 8px;
          transition: background-color 0.15s ease;
        }
        .hypo-close:hover {
          background: rgba(255, 255, 255, 0.2);
        }
        .hypo-content {
          padding: 18px 20px;
          display: grid;
          gap: 15px;
        }
        .hypo-step-heading {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .hypo-step {
          padding: 2px 7px;
          font-size: 11px;
          font-weight: 700;
          border-radius: 5px;
          letter-spacing: 0.04em;
        }
        .hypo-content h3 {
          font-family: var(--font-body), sans-serif;
          font-size: 14px;
          font-weight: 650;
          letter-spacing: -0.015em;
          margin: 0;
        }
        .hypo-options {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
          margin-top: 10px;
        }
        .hypo-option {
          position: relative;
          display: flex;
          flex-direction: column;
          gap: 10px;
          text-align: left;
          padding: 12px 14px;
          border-width: 1px;
          border-radius: 12px;
          cursor: pointer;
          transition: border-color 0.15s, background-color 0.15s, box-shadow 0.15s;
        }
        .hypo-option-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
        }
        .hypo-food-icon {
          font-size: 26px;
          line-height: 1;
        }
        .hypo-tag {
          font-size: 9px;
          font-weight: 600;
          letter-spacing: 0.02em;
          text-transform: uppercase;
        }
        .hypo-check-badge {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 2px 7px;
          border-radius: 9999px;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.02em;
        }
        .hypo-option-copy {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .hypo-option strong {
          font-size: 13px;
          font-weight: 650;
          line-height: 1.35;
        }
        .hypo-option-amount {
          font-size: 11px;
          line-height: 1.4;
        }
        .hypo-timer-panel {
          padding: 14px 16px;
          border-width: 1px;
          border-radius: 12px;
        }
        .hypo-timer-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .hypo-tooltip-container {
          position: relative;
          display: inline-flex;
          align-items: center;
          margin-left: 2px;
        }
        .hypo-info-trigger {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 22px;
          height: 22px;
          border-radius: 9999px;
          color: #64748b;
          background: rgba(100, 116, 139, 0.12);
          border: none;
          cursor: help;
          transition: all 0.15s ease;
        }
        .hypo-info-trigger:hover,
        .hypo-info-trigger:focus {
          color: #0f172a;
          background: rgba(100, 116, 139, 0.22);
          outline: none;
        }
        :global(.dark) .hypo-info-trigger {
          color: #94a3b8;
          background: rgba(148, 163, 184, 0.15);
        }
        :global(.dark) .hypo-info-trigger:hover,
        :global(.dark) .hypo-info-trigger:focus {
          color: #f1f5f9;
          background: rgba(148, 163, 184, 0.25);
        }
        .hypo-tooltip {
          position: absolute;
          bottom: calc(100% + 7px);
          left: 50%;
          transform: translateX(-50%);
          background: #0f172a;
          color: #f8fafc;
          font-size: 11px;
          font-weight: 500;
          padding: 5px 9px;
          border-radius: 6px;
          white-space: nowrap;
          pointer-events: none;
          opacity: 0;
          visibility: hidden;
          transition: opacity 0.15s ease, visibility 0.15s ease;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
          z-index: 30;
        }
        .hypo-tooltip::after {
          content: '';
          position: absolute;
          top: 100%;
          left: 50%;
          transform: translateX(-50%);
          border-width: 4px;
          border-style: solid;
          border-color: #0f172a transparent transparent transparent;
        }
        :global(.dark) .hypo-tooltip {
          background: #1e293b;
          border: 1px solid #334155;
          color: #f1f5f9;
        }
        :global(.dark) .hypo-tooltip::after {
          border-color: #1e293b transparent transparent transparent;
        }
        .hypo-tooltip-container:hover .hypo-tooltip,
        .hypo-tooltip-container:focus-within .hypo-tooltip {
          opacity: 1;
          visibility: visible;
        }
        .hypo-sound {
          padding: 6px;
          border-radius: 7px;
          transition: background-color 0.15s ease;
        }
        .hypo-sound:hover {
          background: rgba(100, 116, 139, 0.1);
        }
        .hypo-timer-main {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          margin: 10px 0 10px;
        }
        .hypo-time {
          font-size: 44px;
          line-height: 1;
          font-variant-numeric: tabular-nums;
          font-family: ui-monospace, monospace;
          font-weight: 700;
          letter-spacing: -0.06em;
        }
        .hypo-timer-actions {
          display: flex;
          gap: 8px;
        }
        .hypo-timer-actions button {
          min-height: 40px;
          padding: 9px 15px;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.15s ease, opacity 0.15s ease;
        }
        .hypo-reset {
          border-width: 1px;
        }
        .hypo-recheck {
          font-size: 11px;
          line-height: 1.5;
        }
        .hypo-sound-error {
          font-size: 11px;
          line-height: 1.5;
          margin-top: 7px;
        }
        .hypo-safety {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 10px 14px;
          border-width: 1px;
          border-radius: 10px;
          font-size: 11px;
          line-height: 1.5;
        }
        .hypo-safety-icon {
          flex-shrink: 0;
          margin-top: 2px;
        }
        .hypo-safety strong {
          font-weight: 700;
          margin-right: 4px;
        }
        .hypo-footer {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 12px;
          border-top-width: 1px;
          padding: 12px 20px;
        }
        .hypo-done {
          min-height: 40px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          white-space: nowrap;
          border-radius: 8px;
          padding: 9px 18px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.15s ease;
        }

        @media (max-width: 639px) {
          .hypo-header {
            padding: 12px 16px;
          }
          .hypo-header h2 {
            font-size: 20px;
          }
          .hypo-content {
            padding: 14px 16px;
            gap: 12px;
          }
          .hypo-options {
            grid-template-columns: 1fr;
            gap: 8px;
          }
          .hypo-option {
            flex-direction: row;
            align-items: center;
            justify-content: space-between;
            padding: 10px 12px;
            gap: 12px;
            min-height: 58px;
          }
          .hypo-option-top {
            gap: 10px;
          }
          .hypo-food-icon {
            font-size: 24px;
          }
          .hypo-tag {
            display: none;
          }
          .hypo-option-copy {
            flex: 1;
          }
          .hypo-option strong {
            font-size: 12px;
          }
          .hypo-option-amount {
            font-size: 10px;
          }
          .hypo-timer-panel {
            padding: 12px;
          }
          .hypo-time {
            font-size: 36px;
          }
          .hypo-timer-main {
            gap: 10px;
          }
          .hypo-timer-actions button {
            padding: 8px 11px;
            font-size: 11px;
            min-height: 36px;
          }
          .hypo-footer {
            padding: 10px 16px;
            justify-content: stretch;
          }
          .hypo-done {
            width: 100%;
          }
        }

        .hypo-severe {
          border-width: 2px;
          border-radius: 14px;
          padding: 14px 16px;
        }
        .hypo-severe ul {
          margin: 6px 0 0;
          padding-left: 18px;
          font-size: 14px;
          line-height: 1.5;
        }
        .hypo-call {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 56px;
          margin-top: 12px;
          border-radius: 12px;
          font-size: 18px;
          font-weight: 700;
          text-decoration: none;
        }
        .hypo-review {
          padding: 8px 12px;
          border-radius: 10px;
          font-size: 12px;
          line-height: 1.45;
        }
        .hypo-limits {
          font-size: 12px;
          line-height: 1.5;
          margin-top: 10px;
        }
        .hypo-toggles {
          display: flex;
          gap: 6px;
        }
        .hypo-toggles :global(button) {
          min-width: 44px;
          min-height: 44px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 10px;
        }
        .hypo-option {
          min-height: 64px;
        }
        .hypo-option strong {
          font-size: 15px;
        }
        .hypo-timer-primary,
        .hypo-reset,
        .hypo-done {
          min-height: 52px;
          font-size: 15px;
        }
        .hypo-time {
          font-size: 56px;
        }
        .hypo-pill {
          position: fixed;
          left: 12px;
          bottom: 12px;
          z-index: 80;
          min-height: 52px;
          padding: 8px 16px;
          border-radius: 9999px;
          font-size: 15px;
          font-weight: 700;
          box-shadow: 0 8px 28px rgba(0, 0, 0, 0.3);
        }
        @media (max-width: 639px) {
          .hypo-options {
            grid-template-columns: 1fr;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .hypo-overlay *,
          .hypo-pill {
            transition: none !important;
            animation: none !important;
          }
        }

        @media (max-height: 600px) and (max-width: 639px) {
          .hypo-header {
            padding: 8px 12px;
          }
          .hypo-header h2 {
            font-size: 18px;
          }
          .hypo-shield {
            width: 32px;
            height: 32px;
          }
          .hypo-content {
            padding: 8px 12px;
            gap: 8px;
          }
          .hypo-option {
            min-height: 46px;
            padding: 6px 10px;
          }
          .hypo-time {
            font-size: 30px;
          }
          .hypo-footer {
            padding: 6px 12px;
          }
          .hypo-done {
            min-height: 34px;
            padding: 6px 12px;
            font-size: 11px;
          }
        }
      `}</style>
    </div>
  );
}
