// A countdown based on elapsed wall-clock time rather than counting interval ticks.
// Browsers throttle or pause intervals in background tabs, so the remaining time is
// always recomputed from timestamps. This keeps the display correct after a tab or
// device was suspended, but it cannot make a suspended page alert the user.

export interface CountdownState {
  durationMs: number;
  /** Timestamp the countdown ends at while running; null when paused or not started. */
  endsAt: number | null;
  /** Time left when not running. */
  remainingMs: number;
}

export function createCountdown(durationMs: number): CountdownState {
  return { durationMs, endsAt: null, remainingMs: durationMs };
}

export function isRunning(state: CountdownState): boolean {
  return state.endsAt !== null;
}

export function startCountdown(state: CountdownState, now: number): CountdownState {
  const remaining = state.remainingMs <= 0 ? state.durationMs : state.remainingMs;
  return { ...state, endsAt: now + remaining, remainingMs: remaining };
}

export function pauseCountdown(state: CountdownState, now: number): CountdownState {
  if (state.endsAt === null) return state;
  return { ...state, endsAt: null, remainingMs: Math.max(0, state.endsAt - now) };
}

export function resetCountdown(state: CountdownState): CountdownState {
  return createCountdown(state.durationMs);
}

export function remainingMs(state: CountdownState, now: number): number {
  return state.endsAt === null ? state.remainingMs : Math.max(0, state.endsAt - now);
}

/** Whole seconds, rounded up so 00:00 only shows once the time has truly elapsed. */
export function remainingSeconds(state: CountdownState, now: number): number {
  return Math.ceil(remainingMs(state, now) / 1000);
}

export function hasFinished(state: CountdownState, now: number): boolean {
  return state.endsAt !== null && now >= state.endsAt;
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
