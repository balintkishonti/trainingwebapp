/**
 * Tests for recurring planned-session expansion
 * ({@link file://./recurrence.ts}).
 *
 * Cover the occurrence count and clamping, weekday preservation across weeks,
 * carry-over of every base field (sport, time, participants, planned
 * exercises, template), and the deep-copy guarantee that generated inputs
 * don't share mutable state.
 */

import { describe, expect, it } from "vitest";
import {
  MAX_REPEAT_WEEKS,
  MIN_REPEAT_WEEKS,
  addWeeks,
  expandRecurringSessions,
  type RecurrenceBase,
} from "./recurrence";

/** A representative strength base with every optional field populated. */
function strengthBase(): RecurrenceBase {
  return {
    time: "18:00",
    sport: "strength",
    participants: [{ userId: "alice", userName: "Alice" }],
    plannedExercises: [
      { exercise: "Squat", plannedSets: 3, plannedReps: 5 },
      { exercise: "Bench", plannedSets: 3, plannedReps: 8 },
    ],
    templateId: "tpl-push",
    templateName: "Push",
  };
}

describe("addWeeks", () => {
  it("advances a date by whole weeks in UTC", () => {
    expect(addWeeks("2026-03-02", 1)).toBe("2026-03-09");
    expect(addWeeks("2026-03-02", 3)).toBe("2026-03-23");
  });

  it("returns the same date for zero weeks", () => {
    expect(addWeeks("2026-03-02", 0)).toBe("2026-03-02");
  });

  it("crosses month and year boundaries correctly", () => {
    expect(addWeeks("2026-12-28", 1)).toBe("2027-01-04");
  });

  it("normalizes a timestamp input to a date key", () => {
    expect(addWeeks("2026-03-02T09:30:00.000Z", 1)).toBe("2026-03-09");
  });

  it("returns the input unchanged when it is not a valid date", () => {
    expect(addWeeks("not-a-date", 1)).toBe("not-a-date");
  });
});

describe("expandRecurringSessions", () => {
  it("produces exactly one occurrence for a repeat count of 1", () => {
    const occurrences = expandRecurringSessions("2026-03-02", strengthBase(), 1);
    expect(occurrences).toHaveLength(1);
    expect(occurrences[0].date).toBe("2026-03-02");
  });

  it("produces one occurrence per week on the same weekday", () => {
    const occurrences = expandRecurringSessions("2026-03-02", strengthBase(), 4);
    expect(occurrences.map((o) => o.date)).toEqual([
      "2026-03-02",
      "2026-03-09",
      "2026-03-16",
      "2026-03-23",
    ]);
    // 2026-03-02 is a Monday; every occurrence must stay a Monday (UTC).
    for (const occurrence of occurrences) {
      const weekday = new Date(`${occurrence.date}T00:00:00.000Z`).getUTCDay();
      expect(weekday).toBe(1);
    }
  });

  it("carries over sport, time, participants, exercises, and template to each occurrence", () => {
    const base = strengthBase();
    const occurrences = expandRecurringSessions("2026-03-02", base, 3);
    for (const occurrence of occurrences) {
      expect(occurrence.time).toBe("18:00");
      expect(occurrence.sport).toBe("strength");
      expect(occurrence.participants).toEqual([
        { userId: "alice", userName: "Alice" },
      ]);
      expect(occurrence.plannedExercises).toEqual(base.plannedExercises);
      expect(occurrence.templateId).toBe("tpl-push");
      expect(occurrence.templateName).toBe("Push");
    }
  });

  it("omits optional fields that are absent on the base", () => {
    const base: RecurrenceBase = {
      time: "07:00",
      sport: "running",
      participants: [],
    };
    const occurrences = expandRecurringSessions("2026-03-02", base, 2);
    for (const occurrence of occurrences) {
      expect(occurrence).not.toHaveProperty("plannedExercises");
      expect(occurrence).not.toHaveProperty("templateId");
      expect(occurrence).not.toHaveProperty("templateName");
    }
  });

  it("deep-copies participants and exercises so occurrences don't share state", () => {
    const base = strengthBase();
    const occurrences = expandRecurringSessions("2026-03-02", base, 2);

    // Mutating one occurrence must not affect the base or the sibling.
    occurrences[0].participants[0].userName = "Mutated";
    occurrences[0].plannedExercises![0].plannedReps = 99;

    expect(base.participants[0].userName).toBe("Alice");
    expect(base.plannedExercises![0].plannedReps).toBe(5);
    expect(occurrences[1].participants[0].userName).toBe("Alice");
    expect(occurrences[1].plannedExercises![0].plannedReps).toBe(5);
  });

  it("clamps a count below the minimum up to a single occurrence", () => {
    expect(expandRecurringSessions("2026-03-02", strengthBase(), 0)).toHaveLength(
      MIN_REPEAT_WEEKS,
    );
    expect(
      expandRecurringSessions("2026-03-02", strengthBase(), -5),
    ).toHaveLength(MIN_REPEAT_WEEKS);
  });

  it("clamps a count above the maximum down to the cap", () => {
    const occurrences = expandRecurringSessions("2026-03-02", strengthBase(), 100);
    expect(occurrences).toHaveLength(MAX_REPEAT_WEEKS);
  });

  it("treats a non-finite count as a single occurrence", () => {
    expect(
      expandRecurringSessions("2026-03-02", strengthBase(), Number.NaN),
    ).toHaveLength(1);
  });
});
