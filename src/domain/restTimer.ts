/**
 * Rest-timer countdown logic (pure domain logic, no framework dependencies).
 *
 * The timer counts down a configurable rest interval between sets of a Strength
 * Session and signals when it reaches zero (Requirements 10.4, 10.5). All state
 * here is derived deterministically from a configured duration and the elapsed
 * time, so it can be driven and asserted with fake timers without any React or
 * wall-clock dependency.
 *
 * @see Requirements 10.4, 10.5
 */

/** A rest-timer phase. */
export type RestTimerPhase =
  /** Configured but not started (or reset); full duration remaining. */
  | "idle"
  /** Counting down; remaining seconds are above zero. */
  | "running"
  /** Running but temporarily halted; remaining seconds are preserved. */
  | "paused"
  /** Countdown has reached zero; the elapsed signal has fired. */
  | "finished";

/** Immutable snapshot of a rest timer. */
export interface RestTimerState {
  /** Configured rest interval, in whole seconds (always ≥ 0). */
  durationSec: number;
  /** Seconds remaining until zero, clamped to the range `[0, durationSec]`. */
  remainingSec: number;
  /** Current phase. */
  phase: RestTimerPhase;
}

/** Lower bound applied to any configured duration. */
const MIN_DURATION_SEC = 0;

/** Coerce an arbitrary number into a non-negative whole-second duration. */
function normalizeDuration(durationSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec <= MIN_DURATION_SEC) {
    return MIN_DURATION_SEC;
  }
  return Math.floor(durationSec);
}

/**
 * Build a fresh, unstarted timer for a configured rest interval.
 *
 * A duration of zero produces an already-`finished` timer (there is no rest to
 * wait for), which keeps the "reaches zero ⇒ signal" rule consistent even for
 * degenerate configuration.
 *
 * @param durationSec - Desired rest interval in seconds (coerced to a
 *   non-negative integer).
 * @returns A timer in the `idle` phase with the full duration remaining, or a
 *   `finished` timer when the duration is zero.
 */
export function createRestTimer(durationSec: number): RestTimerState {
  const duration = normalizeDuration(durationSec);
  return {
    durationSec: duration,
    remainingSec: duration,
    phase: duration === 0 ? "finished" : "idle",
  };
}

/**
 * Start (or resume) a countdown.
 *
 * Starting from `idle` or `paused` moves to `running`; a `finished` or already
 * `running` timer is returned unchanged. The remaining time is never altered by
 * starting, so resuming a paused timer continues from where it stopped.
 */
export function startRestTimer(state: RestTimerState): RestTimerState {
  if (state.phase === "idle" || state.phase === "paused") {
    if (state.remainingSec <= 0) {
      return { ...state, remainingSec: 0, phase: "finished" };
    }
    return { ...state, phase: "running" };
  }
  return state;
}

/**
 * Pause a running countdown, preserving the remaining time. Only a `running`
 * timer can pause; any other phase is returned unchanged.
 */
export function pauseRestTimer(state: RestTimerState): RestTimerState {
  if (state.phase === "running") {
    return { ...state, phase: "paused" };
  }
  return state;
}

/**
 * Reset the timer back to its configured interval and the `idle` phase (or
 * `finished` when the configured duration is zero). Useful between sets.
 */
export function resetRestTimer(state: RestTimerState): RestTimerState {
  return createRestTimer(state.durationSec);
}

/**
 * Reconfigure the timer with a new rest interval and reset it.
 *
 * @param state - The current timer (only its identity matters; it is replaced).
 * @param durationSec - The new rest interval in seconds.
 * @returns A fresh timer for the new duration.
 */
export function configureRestTimer(
  _state: RestTimerState,
  durationSec: number,
): RestTimerState {
  return createRestTimer(durationSec);
}

/**
 * Advance a running countdown by a number of whole seconds.
 *
 * Only a `running` timer advances; `idle`, `paused`, and `finished` timers are
 * returned unchanged, so a stopped clock never drifts. The remaining time is
 * clamped at zero, and reaching zero transitions the timer to `finished` — the
 * single, deterministic point at which the "rest elapsed" signal is raised
 * (detected via {@link hasJustFinished}).
 *
 * @param state - The current timer.
 * @param seconds - Whole seconds elapsed since the last tick (defaults to 1).
 *   Negative or non-finite values are treated as 0.
 * @returns The timer advanced by `seconds`, clamped and possibly `finished`.
 */
export function tickRestTimer(
  state: RestTimerState,
  seconds = 1,
): RestTimerState {
  if (state.phase !== "running") {
    return state;
  }
  const step =
    Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const remainingSec = Math.max(0, state.remainingSec - step);
  if (remainingSec === 0) {
    return { ...state, remainingSec: 0, phase: "finished" };
  }
  return { ...state, remainingSec };
}

/**
 * Whether a tick transitioned the timer across the zero boundary, i.e. the
 * rest interval has *just* elapsed. True exactly when the previous phase was
 * `running` and the next phase is `finished`; this is the edge that should fire
 * the user-facing "rest elapsed" signal (Requirement 10.5), and it fires once
 * per countdown rather than on every subsequent tick.
 */
export function hasJustFinished(
  prev: RestTimerState,
  next: RestTimerState,
): boolean {
  return prev.phase === "running" && next.phase === "finished";
}

/** Format remaining seconds as `m:ss` (e.g. 90 ⇒ `"1:30"`). */
export function formatRemaining(remainingSec: number): string {
  const total = Math.max(0, Math.floor(remainingSec));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
