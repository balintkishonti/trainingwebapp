/**
 * React hook wrapping the pure {@link restTimer} countdown logic.
 *
 * It drives the configurable rest-timer state with a one-second interval and
 * invokes an `onElapsed` callback exactly once when the countdown reaches zero
 * (Requirements 10.4, 10.5). All state transitions are delegated to the pure
 * functions in `src/domain/restTimer`, so the only React-specific concern here
 * is the `setInterval` tick — which is deterministic under fake timers (task
 * 8.4). The hook touches no storage and no wall clock.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  configureRestTimer,
  createRestTimer,
  hasJustFinished,
  pauseRestTimer,
  resetRestTimer,
  startRestTimer,
  tickRestTimer,
  type RestTimerState,
} from "../domain/restTimer";

/** How often the running countdown advances, in milliseconds. */
const TICK_INTERVAL_MS = 1000;

/** Options for {@link useRestTimer}. */
export interface UseRestTimerOptions {
  /** Initial rest interval in seconds (default 60). */
  initialDurationSec?: number;
  /**
   * Called once each time the countdown reaches zero. This is the "rest
   * elapsed" signal (Requirement 10.5); callers typically play a sound or show
   * an alert.
   */
  onElapsed?: () => void;
}

/** State and controls returned by {@link useRestTimer}. */
export interface UseRestTimerResult {
  /** The current immutable timer snapshot. */
  state: RestTimerState;
  /** Configured rest interval, in seconds. */
  durationSec: number;
  /** Seconds remaining until zero. */
  remainingSec: number;
  /** True while actively counting down. */
  isRunning: boolean;
  /** True once the countdown has reached zero. */
  isFinished: boolean;
  /** Start or resume the countdown. */
  start: () => void;
  /** Pause the countdown, preserving the remaining time. */
  pause: () => void;
  /** Reset to the configured interval without starting. */
  reset: () => void;
  /** Reconfigure to a new interval (resets the countdown). */
  configure: (durationSec: number) => void;
}

/**
 * Drive a rest-timer countdown with a one-second interval.
 *
 * The interval runs only while the timer is in the `running` phase. Each tick
 * applies {@link tickRestTimer}; when a tick crosses zero, `onElapsed` fires
 * once and the interval stops. Callers control the timer with the returned
 * `start`/`pause`/`reset`/`configure` helpers.
 */
export function useRestTimer(
  options: UseRestTimerOptions = {},
): UseRestTimerResult {
  const { initialDurationSec = 60, onElapsed } = options;

  const [state, setState] = useState<RestTimerState>(() =>
    createRestTimer(initialDurationSec),
  );

  // Keep the latest callback without making it a dependency of the interval
  // effect, so changing `onElapsed` does not restart the countdown.
  const onElapsedRef = useRef(onElapsed);
  onElapsedRef.current = onElapsed;

  const isRunning = state.phase === "running";

  useEffect(() => {
    if (!isRunning) {
      return;
    }
    const id = setInterval(() => {
      setState((prev) => {
        const next = tickRestTimer(prev, 1);
        if (hasJustFinished(prev, next)) {
          onElapsedRef.current?.();
        }
        return next;
      });
    }, TICK_INTERVAL_MS);

    return () => clearInterval(id);
  }, [isRunning]);

  const start = useCallback(() => {
    setState((prev) => startRestTimer(prev));
  }, []);

  const pause = useCallback(() => {
    setState((prev) => pauseRestTimer(prev));
  }, []);

  const reset = useCallback(() => {
    setState((prev) => resetRestTimer(prev));
  }, []);

  const configure = useCallback((durationSec: number) => {
    setState((prev) => configureRestTimer(prev, durationSec));
  }, []);

  return {
    state,
    durationSec: state.durationSec,
    remainingSec: state.remainingSec,
    isRunning,
    isFinished: state.phase === "finished",
    start,
    pause,
    reset,
    configure,
  };
}
