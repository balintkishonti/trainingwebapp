/**
 * Fake-timer tests for the rest timer (task 8.4).
 *
 * These drive the {@link useRestTimer} hook — which wraps the pure
 * {@link restTimer} countdown logic behind a one-second `setInterval` — under
 * Vitest fake timers, so every tick is deterministic and no wall clock is
 * involved. They verify the configurable countdown (Requirement 10.4) and the
 * exactly-once zero signal (Requirement 10.5):
 *
 * - the countdown decrements as fake time advances,
 * - reaching zero transitions to `finished` and fires `onElapsed` once,
 * - pausing preserves the remaining time and resuming continues from it,
 * - reset restores the configured interval, and
 * - a reconfigured interval is respected.
 *
 * @see Requirements 10.4, 10.5
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useRestTimer } from "./useRestTimer";

/** Advance fake time by `seconds`, flushing React state updates per tick. */
function advanceSeconds(seconds: number): void {
  act(() => {
    vi.advanceTimersByTime(seconds * 1000);
  });
}

describe("useRestTimer (fake timers)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("starts idle at the configured interval and does not count down until started", () => {
    const { result } = renderHook(() =>
      useRestTimer({ initialDurationSec: 60 }),
    );

    expect(result.current.durationSec).toBe(60);
    expect(result.current.remainingSec).toBe(60);
    expect(result.current.isRunning).toBe(false);
    expect(result.current.isFinished).toBe(false);

    // Advancing time while idle must not move the countdown.
    advanceSeconds(5);
    expect(result.current.remainingSec).toBe(60);
    expect(result.current.isRunning).toBe(false);
  });

  it("decrements the remaining seconds once per second while running (Req 10.4)", () => {
    const { result } = renderHook(() =>
      useRestTimer({ initialDurationSec: 10 }),
    );

    act(() => result.current.start());
    expect(result.current.isRunning).toBe(true);

    advanceSeconds(1);
    expect(result.current.remainingSec).toBe(9);

    advanceSeconds(3);
    expect(result.current.remainingSec).toBe(6);

    // Partial seconds do not tick the one-second interval.
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(result.current.remainingSec).toBe(6);

    advanceSeconds(1);
    expect(result.current.remainingSec).toBe(5);
  });

  it("transitions to finished at zero and fires onElapsed exactly once (Req 10.5)", () => {
    const onElapsed = vi.fn();
    const { result } = renderHook(() =>
      useRestTimer({ initialDurationSec: 3, onElapsed }),
    );

    act(() => result.current.start());

    advanceSeconds(2);
    expect(result.current.remainingSec).toBe(1);
    expect(result.current.isFinished).toBe(false);
    expect(onElapsed).not.toHaveBeenCalled();

    // The tick that crosses zero finishes the timer and signals once.
    advanceSeconds(1);
    expect(result.current.remainingSec).toBe(0);
    expect(result.current.isFinished).toBe(true);
    expect(result.current.isRunning).toBe(false);
    expect(onElapsed).toHaveBeenCalledTimes(1);

    // Further advancing must not re-fire the signal or move a stopped clock.
    advanceSeconds(5);
    expect(result.current.remainingSec).toBe(0);
    expect(onElapsed).toHaveBeenCalledTimes(1);
  });

  it("pauses preserving the remaining time, then resumes from it", () => {
    const onElapsed = vi.fn();
    const { result } = renderHook(() =>
      useRestTimer({ initialDurationSec: 10, onElapsed }),
    );

    act(() => result.current.start());
    advanceSeconds(4);
    expect(result.current.remainingSec).toBe(6);

    act(() => result.current.pause());
    expect(result.current.isRunning).toBe(false);

    // A paused timer does not advance even as fake time passes.
    advanceSeconds(10);
    expect(result.current.remainingSec).toBe(6);

    act(() => result.current.start());
    expect(result.current.isRunning).toBe(true);
    advanceSeconds(2);
    expect(result.current.remainingSec).toBe(4);

    // And it still finishes/signals correctly after resuming.
    advanceSeconds(4);
    expect(result.current.remainingSec).toBe(0);
    expect(result.current.isFinished).toBe(true);
    expect(onElapsed).toHaveBeenCalledTimes(1);
  });

  it("resets to the configured interval and stops counting down", () => {
    const { result } = renderHook(() =>
      useRestTimer({ initialDurationSec: 30 }),
    );

    act(() => result.current.start());
    advanceSeconds(12);
    expect(result.current.remainingSec).toBe(18);

    act(() => result.current.reset());
    expect(result.current.remainingSec).toBe(30);
    expect(result.current.isRunning).toBe(false);
    expect(result.current.isFinished).toBe(false);

    // Reset leaves the timer idle: time does not advance until restarted.
    advanceSeconds(5);
    expect(result.current.remainingSec).toBe(30);
  });

  it("respects a reconfigured interval (Req 10.4)", () => {
    const onElapsed = vi.fn();
    const { result } = renderHook(() =>
      useRestTimer({ initialDurationSec: 60, onElapsed }),
    );

    act(() => result.current.start());
    advanceSeconds(5);
    expect(result.current.remainingSec).toBe(55);

    // Reconfigure to a shorter rest; this resets the countdown to the new value.
    act(() => result.current.configure(5));
    expect(result.current.durationSec).toBe(5);
    expect(result.current.remainingSec).toBe(5);
    expect(result.current.isRunning).toBe(false);

    act(() => result.current.start());
    advanceSeconds(5);
    expect(result.current.remainingSec).toBe(0);
    expect(result.current.isFinished).toBe(true);
    expect(onElapsed).toHaveBeenCalledTimes(1);
  });
});
