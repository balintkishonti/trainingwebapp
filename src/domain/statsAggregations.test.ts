/**
 * Unit tests for the statistics aggregations added for the stats view
 * (Requirement 14.2, 14.3): `runningSeriesOverTime` and `strengthExerciseNames`.
 */

import { describe, expect, it } from "vitest";
import type { ActivityRecord } from "./types";
import { runningSeriesOverTime, strengthExerciseNames } from "./aggregations";

/** Build a running activity record for a date. */
function run(
  date: string,
  distanceKm: number,
  durationSec: number,
): ActivityRecord {
  return {
    id: `${date}-${distanceKm}-${durationSec}`,
    userId: "local-user",
    userName: "Local User",
    createdAt: "2026-01-01T00:00:00.000Z",
    date,
    sport: "running",
    durationMin: durationSec / 60,
    rpe: 5,
    payload: { kind: "running", distanceKm, durationSec, runType: "base" },
  };
}

/** Build a strength activity record with the given exercise names. */
function strength(date: string, ...exercises: string[]): ActivityRecord {
  return {
    id: `${date}-${exercises.join("-")}`,
    userId: "local-user",
    userName: "Local User",
    createdAt: "2026-01-01T00:00:00.000Z",
    date,
    sport: "strength",
    durationMin: 60,
    rpe: 6,
    payload: {
      kind: "strength",
      exercises: exercises.map((exercise) => ({
        exercise,
        sets: [{ weightKg: 100, reps: 5 }],
      })),
    },
  };
}

describe("runningSeriesOverTime", () => {
  it("returns an empty series when there are no running activities", () => {
    expect(runningSeriesOverTime([strength("2026-03-01", "Squat")])).toEqual([]);
  });

  it("orders points by ascending date", () => {
    const series = runningSeriesOverTime([
      run("2026-03-03", 5, 1500),
      run("2026-03-01", 10, 3000),
      run("2026-03-02", 8, 2400),
    ]);
    expect(series.map((p) => p.date)).toEqual([
      "2026-03-01",
      "2026-03-02",
      "2026-03-03",
    ]);
  });

  it("sums distance and derives pace from per-day totals", () => {
    // Two runs on the same day: 4 km in 1200 s and 6 km in 1800 s.
    // Total: 10 km in 3000 s => pace = (3000/60)/10 = 5 min/km.
    const series = runningSeriesOverTime([
      run("2026-03-01", 4, 1200),
      run("2026-03-01", 6, 1800),
    ]);
    expect(series).toHaveLength(1);
    expect(series[0].distanceKm).toBeCloseTo(10);
    expect(series[0].paceMinPerKm).toBeCloseTo(5);
  });

  it("reports pace unavailable when the day's distance is zero", () => {
    const series = runningSeriesOverTime([run("2026-03-01", 0, 600)]);
    expect(series[0].distanceKm).toBe(0);
    expect(series[0].paceMinPerKm).toBeNull();
  });
});

describe("strengthExerciseNames", () => {
  it("returns an empty list when there are no strength activities", () => {
    expect(strengthExerciseNames([run("2026-03-01", 5, 1500)])).toEqual([]);
  });

  it("collects distinct names sorted ascending", () => {
    const names = strengthExerciseNames([
      strength("2026-03-01", "Squat", "Bench Press"),
      strength("2026-03-02", "Bench Press", "Deadlift"),
    ]);
    expect(names).toEqual(["Bench Press", "Deadlift", "Squat"]);
  });
});
