/**
 * Unit tests for the pure rest-timer countdown logic (task 8.4).
 *
 * The pure functions in `restTimer.ts` carry all of the state transitions, so
 * these tests pin down the configurable countdown (Requirement 10.4) and the
 * reaches-zero signal edge (Requirement 10.5) without any timers, alongside the
 * degenerate and boundary cases (zero/invalid durations, clamping, formatting).
 *
 * @see Requirements 10.4, 10.5
 */

import { describe, expect, it } from "vitest";
import {
  configureRestTimer,
  createRestTimer,
  formatRemaining,
  hasJustFinished,
  pauseRestTimer,
  resetRestTimer,
  startRestTimer,
  tickRestTimer,
} from "./restTimer";

describe("createRestTimer", () => {
  it("builds an idle timer at the full configured interval", () => {
    expect(createRestTimer(90)).toEqual({
      durationSec: 90,
      remainingSec: 90,
      phase: "idle",
    });
  });

  it("coerces non-integer and invalid durations to a whole, non-negative value", () => {
    expect(createRestTimer(45.9).durationSec).toBe(45);
    expect(createRestTimer(-10)).toEqual({
      durationSec: 0,
      remainingSec: 0,
      phase: "finished",
    });
    expect(createRestTimer(Number.NaN).durationSec).toBe(0);
  });

  it("treats a zero interval as already finished", () => {
    expect(createRestTimer(0).phase).toBe("finished");
  });
});

describe("startRestTimer", () => {
  it("moves an idle timer to running without changing remaining time", () => {
    const started = startRestTimer(createRestTimer(60));
    expect(started.phase).toBe("running");
    expect(started.remainingSec).toBe(60);
  });

  it("resumes a paused timer from its preserved remaining time", () => {
    const paused = pauseRestTimer({
      durationSec: 60,
      remainingSec: 20,
      phase: "running",
    });
    const resumed = startRestTimer(paused);
    expect(resumed.phase).toBe("running");
    expect(resumed.remainingSec).toBe(20);
  });

  it("leaves a finished timer unchanged", () => {
    const finished = createRestTimer(0);
    expect(startRestTimer(finished)).toEqual(finished);
  });
});

describe("tickRestTimer", () => {
  it("decrements the remaining seconds of a running timer (Req 10.4)", () => {
    const running = startRestTimer(createRestTimer(10));
    const afterOne = tickRestTimer(running, 1);
    expect(afterOne.remainingSec).toBe(9);
    expect(afterOne.phase).toBe("running");
  });

  it("defaults to a one-second step", () => {
    const running = startRestTimer(createRestTimer(10));
    expect(tickRestTimer(running).remainingSec).toBe(9);
  });

  it("finishes exactly when the remaining time reaches zero (Req 10.5)", () => {
    const running = startRestTimer(createRestTimer(3));
    const finished = tickRestTimer(running, 3);
    expect(finished.remainingSec).toBe(0);
    expect(finished.phase).toBe("finished");
  });

  it("clamps at zero and never goes negative", () => {
    const running = startRestTimer(createRestTimer(2));
    const finished = tickRestTimer(running, 10);
    expect(finished.remainingSec).toBe(0);
    expect(finished.phase).toBe("finished");
  });

  it("does not advance a stopped clock (idle, paused, finished)", () => {
    const idle = createRestTimer(60);
    expect(tickRestTimer(idle, 5)).toEqual(idle);

    const paused = pauseRestTimer(startRestTimer(createRestTimer(60)));
    expect(tickRestTimer(paused, 5)).toEqual(paused);

    const finished = createRestTimer(0);
    expect(tickRestTimer(finished, 5)).toEqual(finished);
  });

  it("ignores negative or non-finite step values", () => {
    const running = startRestTimer(createRestTimer(10));
    expect(tickRestTimer(running, -3).remainingSec).toBe(10);
    expect(tickRestTimer(running, Number.NaN).remainingSec).toBe(10);
  });
});

describe("pauseRestTimer", () => {
  it("pauses a running timer while preserving remaining time", () => {
    const running = tickRestTimer(startRestTimer(createRestTimer(60)), 15);
    const paused = pauseRestTimer(running);
    expect(paused.phase).toBe("paused");
    expect(paused.remainingSec).toBe(45);
  });

  it("leaves non-running timers unchanged", () => {
    const idle = createRestTimer(60);
    expect(pauseRestTimer(idle)).toEqual(idle);
  });
});

describe("resetRestTimer / configureRestTimer", () => {
  it("reset restores the configured interval and idle phase", () => {
    const running = tickRestTimer(startRestTimer(createRestTimer(60)), 40);
    expect(running.remainingSec).toBe(20);
    expect(resetRestTimer(running)).toEqual(createRestTimer(60));
  });

  it("configure replaces the interval with a fresh countdown (Req 10.4)", () => {
    const running = startRestTimer(createRestTimer(60));
    const reconfigured = configureRestTimer(running, 5);
    expect(reconfigured).toEqual(createRestTimer(5));
    expect(reconfigured.remainingSec).toBe(5);
    expect(reconfigured.phase).toBe("idle");
  });
});

describe("hasJustFinished", () => {
  it("is true only on the running -> finished edge (Req 10.5)", () => {
    const running = startRestTimer(createRestTimer(1));
    const finished = tickRestTimer(running, 1);
    expect(hasJustFinished(running, finished)).toBe(true);
  });

  it("is false for a mid-countdown tick", () => {
    const running = startRestTimer(createRestTimer(10));
    const next = tickRestTimer(running, 1);
    expect(hasJustFinished(running, next)).toBe(false);
  });

  it("is false when already finished (so the signal fires once)", () => {
    const finished = tickRestTimer(startRestTimer(createRestTimer(1)), 1);
    expect(hasJustFinished(finished, tickRestTimer(finished, 1))).toBe(false);
  });
});

describe("formatRemaining", () => {
  it("formats seconds as m:ss", () => {
    expect(formatRemaining(90)).toBe("1:30");
    expect(formatRemaining(5)).toBe("0:05");
    expect(formatRemaining(0)).toBe("0:00");
    expect(formatRemaining(600)).toBe("10:00");
  });

  it("clamps negative values to zero", () => {
    expect(formatRemaining(-5)).toBe("0:00");
  });
});
