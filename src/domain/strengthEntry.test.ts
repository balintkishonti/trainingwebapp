/**
 * Tests for compact strength entry expansion
 * ({@link file://./strengthEntry.ts}).
 *
 * The compact logger relies on these pure helpers to stay backward-compatible
 * with the stored `{ weightKg, reps }[]` set array, so the tests pin down the
 * expansion, the empty-row handling, the summary, and the uniformity check.
 */

import { describe, expect, it } from "vitest";
import {
  compactEntryToLog,
  expandCompactEntry,
  setsAreUniform,
  summarizeSets,
} from "./strengthEntry";

describe("expandCompactEntry", () => {
  it("expands into setsCount identical sets", () => {
    expect(
      expandCompactEntry({ exercise: "Squat", setsCount: 3, reps: 10, weightKg: 60 }),
    ).toEqual([
      { weightKg: 60, reps: 10 },
      { weightKg: 60, reps: 10 },
      { weightKg: 60, reps: 10 },
    ]);
  });

  it("preserves total volume equal to setsCount × reps × weight", () => {
    const sets = expandCompactEntry({
      exercise: "Bench",
      setsCount: 4,
      reps: 8,
      weightKg: 50,
    });
    const volume = sets.reduce((sum, s) => sum + s.weightKg * s.reps, 0);
    expect(sets).toHaveLength(4);
    expect(volume).toBe(4 * 8 * 50);
  });

  it("yields an empty array for a non-positive set count", () => {
    expect(
      expandCompactEntry({ exercise: "x", setsCount: 0, reps: 10, weightKg: 60 }),
    ).toEqual([]);
    expect(
      expandCompactEntry({ exercise: "x", setsCount: -2, reps: 10, weightKg: 60 }),
    ).toEqual([]);
  });

  it("truncates a fractional set count", () => {
    expect(
      expandCompactEntry({ exercise: "x", setsCount: 2.9, reps: 5, weightKg: 40 }),
    ).toHaveLength(2);
  });

  it("clamps negative weight and reps to zero", () => {
    expect(
      expandCompactEntry({ exercise: "x", setsCount: 1, reps: -5, weightKg: -10 }),
    ).toEqual([{ weightKg: 0, reps: 0 }]);
  });

  it("treats a non-finite set count as zero sets", () => {
    expect(
      expandCompactEntry({
        exercise: "x",
        setsCount: Number.NaN,
        reps: 10,
        weightKg: 60,
      }),
    ).toEqual([]);
  });
});

describe("compactEntryToLog", () => {
  it("builds a log with the expanded sets", () => {
    expect(
      compactEntryToLog({ exercise: "Squat", setsCount: 2, reps: 5, weightKg: 100 }),
    ).toEqual({
      exercise: "Squat",
      sets: [
        { weightKg: 100, reps: 5 },
        { weightKg: 100, reps: 5 },
      ],
    });
  });

  it("trims the exercise name", () => {
    const log = compactEntryToLog({
      exercise: "  Squat  ",
      setsCount: 1,
      reps: 5,
      weightKg: 100,
    });
    expect(log?.exercise).toBe("Squat");
  });

  it("returns null for a blank name", () => {
    expect(
      compactEntryToLog({ exercise: "   ", setsCount: 3, reps: 10, weightKg: 60 }),
    ).toBeNull();
  });

  it("returns null when the expansion yields no sets", () => {
    expect(
      compactEntryToLog({ exercise: "Squat", setsCount: 0, reps: 10, weightKg: 60 }),
    ).toBeNull();
  });
});

describe("summarizeSets", () => {
  it("summarizes a uniform list by count and its values", () => {
    expect(
      summarizeSets([
        { weightKg: 60, reps: 10 },
        { weightKg: 60, reps: 10 },
        { weightKg: 60, reps: 10 },
      ]),
    ).toEqual({ setsCount: 3, reps: 10, weightKg: 60 });
  });

  it("uses the heaviest set as the representative for a pyramid", () => {
    expect(
      summarizeSets([
        { weightKg: 80, reps: 8 },
        { weightKg: 100, reps: 3 },
        { weightKg: 90, reps: 5 },
      ]),
    ).toEqual({ setsCount: 3, reps: 3, weightKg: 100 });
  });

  it("breaks weight ties by the greater rep count", () => {
    expect(
      summarizeSets([
        { weightKg: 100, reps: 3 },
        { weightKg: 100, reps: 6 },
      ]),
    ).toEqual({ setsCount: 2, reps: 6, weightKg: 100 });
  });

  it("returns null for an empty list", () => {
    expect(summarizeSets([])).toBeNull();
  });
});

describe("setsAreUniform", () => {
  it("is true for zero or one set", () => {
    expect(setsAreUniform([])).toBe(true);
    expect(setsAreUniform([{ weightKg: 60, reps: 10 }])).toBe(true);
  });

  it("is true when every set is identical", () => {
    expect(
      setsAreUniform([
        { weightKg: 60, reps: 10 },
        { weightKg: 60, reps: 10 },
      ]),
    ).toBe(true);
  });

  it("is false when any set differs", () => {
    expect(
      setsAreUniform([
        { weightKg: 60, reps: 10 },
        { weightKg: 65, reps: 10 },
      ]),
    ).toBe(false);
  });
});
