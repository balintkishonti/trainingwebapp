/**
 * Tests for the "Copy last workout" selectors in
 * {@link file://./aggregations.ts}: {@link lastExerciseSets} and
 * {@link lastSessionForTemplate}.
 */

import { describe, expect, it } from "vitest";
import { lastExerciseSets, lastSessionForTemplate } from "./aggregations";
import type { ActivityRecord } from "./types";

const owner = { userId: "local-user", userName: "Local User" };

/** Build a strength activity with the given exercises. */
function strength(
  id: string,
  date: string,
  exercises: { exercise: string; sets: { weightKg: number; reps: number }[] }[],
  extra: Partial<ActivityRecord> = {},
): ActivityRecord {
  return {
    id,
    ...owner,
    createdAt: `${date}T10:00:00.000Z`,
    date,
    sport: "strength",
    durationMin: 60,
    rpe: 7,
    payload: { kind: "strength", exercises },
    ...extra,
  };
}

describe("lastExerciseSets", () => {
  const history: ActivityRecord[] = [
    strength("a1", "2026-03-01", [
      { exercise: "Squat", sets: [{ weightKg: 90, reps: 5 }] },
    ]),
    strength("a2", "2026-03-08", [
      {
        exercise: "Squat",
        sets: [
          { weightKg: 100, reps: 5 },
          { weightKg: 100, reps: 4 },
        ],
      },
      { exercise: "Bench", sets: [{ weightKg: 70, reps: 8 }] },
    ]),
  ];

  it("returns every set from the most recent prior session for the exercise", () => {
    expect(lastExerciseSets(history, "Squat", "2026-03-15")).toEqual([
      { weightKg: 100, reps: 5 },
      { weightKg: 100, reps: 4 },
    ]);
  });

  it("ignores sessions on or after the `before` date", () => {
    // Only 2026-03-01 is strictly before 2026-03-08.
    expect(lastExerciseSets(history, "Squat", "2026-03-08")).toEqual([
      { weightKg: 90, reps: 5 },
    ]);
  });

  it("returns null when no prior session logged the exercise", () => {
    expect(lastExerciseSets(history, "Deadlift", "2026-03-15")).toBeNull();
  });

  it("breaks same-date ties by the later createdAt", () => {
    const sameDay: ActivityRecord[] = [
      strength(
        "x1",
        "2026-03-10",
        [{ exercise: "Row", sets: [{ weightKg: 50, reps: 10 }] }],
        { createdAt: "2026-03-10T08:00:00.000Z" },
      ),
      strength(
        "x2",
        "2026-03-10",
        [{ exercise: "Row", sets: [{ weightKg: 60, reps: 10 }] }],
        { createdAt: "2026-03-10T19:00:00.000Z" },
      ),
    ];
    expect(lastExerciseSets(sameDay, "Row", "2026-03-11")).toEqual([
      { weightKg: 60, reps: 10 },
    ]);
  });
});

describe("lastSessionForTemplate", () => {
  const history: ActivityRecord[] = [
    strength("t1", "2026-03-02", [{ exercise: "Bench", sets: [] }], {
      templateId: "push",
    }),
    strength("t2", "2026-03-09", [{ exercise: "Bench", sets: [] }], {
      templateId: "push",
    }),
    strength("t3", "2026-03-05", [{ exercise: "Squat", sets: [] }], {
      templateId: "legs",
    }),
  ];

  it("returns the most recent prior session using the template", () => {
    const found = lastSessionForTemplate(history, "push", "2026-03-15");
    expect(found?.id).toBe("t2");
  });

  it("ignores other templates", () => {
    const found = lastSessionForTemplate(history, "legs", "2026-03-15");
    expect(found?.id).toBe("t3");
  });

  it("returns null when no prior session used the template", () => {
    expect(lastSessionForTemplate(history, "pull", "2026-03-15")).toBeNull();
  });

  it("respects the `before` boundary", () => {
    const found = lastSessionForTemplate(history, "push", "2026-03-09");
    expect(found?.id).toBe("t1");
  });
});
