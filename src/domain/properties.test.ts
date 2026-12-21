/**
 * Domain correctness properties verified with fast-check (≥100 iterations each).
 *
 * Each `it` maps one-to-one to a numbered property in the design's
 * "Correctness Properties" section. These complement the example-based unit
 * tests that live alongside each domain module; here we assert universal
 * statements across generated inputs.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";

import { computePace } from "./pace";
import { sessionRpeLoad } from "./rpe";
import { weeklyProgress, countCompletedBySport } from "./weeklyProgress";
import { weeklySummary, maxWeightOverTime, previousBestSet } from "./aggregations";
import { goalCountdownDays, isOverdue } from "./goalCountdown";
import { upcomingGoals } from "./upcomingGoals";
import { monthGrid, weekGrid, bucketByDate, isoWeekOf, toIsoDateKey } from "./dates";
import type { CalendarItem } from "./dates";
import { plannedToActive } from "./plannedToActive";
import type {
  ActivityRecord,
  CalendarGoal,
  ExerciseLog,
  GoalStatus,
  IsoWeek,
  PlannedExercise,
  PlannedSession,
  RunType,
  SessionNature,
  SetEntry,
  Sport,
  UserRef,
} from "./types";

/** Run every property with at least the design-mandated 100 iterations. */
const RUNS = { numRuns: 100 } as const;

// --- Shared generators ------------------------------------------------------

/** A finite, non-NaN double within a sensible training range. */
const finite = (min: number, max: number) =>
  fc.double({ min, max, noNaN: true, noDefaultInfinity: true });

/** A UTC calendar date within a bounded window, as a `Date`. */
const dateArb = fc.date({
  min: new Date("2000-01-01T00:00:00.000Z"),
  max: new Date("2100-12-31T00:00:00.000Z"),
});

/** An ISO date key (YYYY-MM-DD) derived from a generated date. */
const isoDateKeyArb = dateArb.map((d) => toIsoDateKey(d));

const userRefArb: fc.Arbitrary<UserRef> = fc.record({
  userId: fc.string({ minLength: 1, maxLength: 8 }),
  userName: fc.string({ minLength: 1, maxLength: 8 }),
});

const sportArb: fc.Arbitrary<Sport> = fc.constantFrom(
  "strength",
  "running",
  "football",
  "tennis",
  "swimming",
);

const setEntryArb: fc.Arbitrary<SetEntry> = fc.record({
  weightKg: finite(0, 500),
  reps: fc.integer({ min: 0, max: 50 }),
});

const exerciseLogArb = (names: string[]): fc.Arbitrary<ExerciseLog> =>
  fc.record({
    exercise: fc.constantFrom(...names),
    sets: fc.array(setEntryArb, { maxLength: 5 }),
  });

/** A strength activity on a given ISO date key, drawing exercise names from `names`. */
const strengthActivityArb = (
  names: string[],
): fc.Arbitrary<ActivityRecord> =>
  fc.record({
    id: fc.uuid(),
    userId: fc.constant("local-user"),
    userName: fc.constant("Local User"),
    createdAt: fc.constant("2026-01-01T00:00:00.000Z"),
    date: isoDateKeyArb,
    sport: fc.constant("strength" as Sport),
    durationMin: finite(0, 300),
    rpe: fc.option(fc.integer({ min: 1, max: 10 }), { nil: null }),
    payload: fc.record({
      kind: fc.constant("strength" as const),
      exercises: fc.array(exerciseLogArb(names), { maxLength: 4 }),
    }),
  });

/** A general activity (any payload kind) used for week-based aggregation properties. */
const activityArb: fc.Arbitrary<ActivityRecord> = fc.oneof(
  fc.record({
    id: fc.uuid(),
    userId: fc.constant("local-user"),
    userName: fc.constant("Local User"),
    createdAt: fc.constant("2026-01-01T00:00:00.000Z"),
    date: isoDateKeyArb,
    sport: sportArb,
    durationMin: finite(0, 300),
    rpe: fc.option(fc.integer({ min: 1, max: 10 }), { nil: null }),
    payload: fc.record({
      kind: fc.constant("running" as const),
      distanceKm: finite(0, 60),
      durationSec: finite(0, 36000),
      runType: fc.constantFrom<RunType[]>("base", "tempo", "interval"),
    }),
  }),
  fc.record({
    id: fc.uuid(),
    userId: fc.constant("local-user"),
    userName: fc.constant("Local User"),
    createdAt: fc.constant("2026-01-01T00:00:00.000Z"),
    date: isoDateKeyArb,
    sport: sportArb,
    durationMin: finite(0, 300),
    rpe: fc.option(fc.integer({ min: 1, max: 10 }), { nil: null }),
    payload: fc.record({
      kind: fc.constant("simple" as const),
      nature: fc.constantFrom<SessionNature[]>("training", "match"),
      note: fc.option(fc.string(), { nil: undefined }),
    }),
  }),
);

const goalArb: fc.Arbitrary<CalendarGoal> = fc.record({
  id: fc.uuid(),
  userId: fc.constant("local-user"),
  userName: fc.constant("Local User"),
  createdAt: fc.constant("2026-01-01T00:00:00.000Z"),
  title: fc.string({ maxLength: 12 }),
  description: fc.string({ maxLength: 12 }),
  targetDate: isoDateKeyArb,
  sport: sportArb,
  visibility: fc.constantFrom("private", "shared"),
  participants: fc.array(userRefArb, { maxLength: 3 }),
  status: fc.constantFrom<GoalStatus>("in_progress", "completed"),
});

const plannedExerciseArb: fc.Arbitrary<PlannedExercise> = fc.record({
  exercise: fc.string({ minLength: 1, maxLength: 10 }),
  plannedSets: fc.integer({ min: 0, max: 8 }),
  plannedReps: fc.integer({ min: 0, max: 20 }),
});

const plannedSessionArb: fc.Arbitrary<PlannedSession> = fc.record({
  id: fc.uuid(),
  userId: fc.constant("local-user"),
  userName: fc.constant("Local User"),
  createdAt: fc.constant("2026-01-01T00:00:00.000Z"),
  date: isoDateKeyArb,
  time: fc.constant("18:00"),
  sport: sportArb,
  participants: fc.array(userRefArb, { maxLength: 4 }),
  plannedExercises: fc.option(fc.array(plannedExerciseArb, { maxLength: 5 }), {
    nil: undefined,
  }),
});

const isoWeekArb: fc.Arbitrary<IsoWeek> = dateArb.map((d) => isoWeekOf(d));

// ---------------------------------------------------------------------------
// Property 1: Pace definition
// Validates: Requirements 11.2
// ---------------------------------------------------------------------------
describe("Property 1: Pace definition", () => {
  it("equals (durationSec/60)/distanceKm for distance > 0, and is > 0 when duration > 0", () => {
    // Distances are kilometres and durations seconds. Both are constrained to
    // realistic training magnitudes: distance >= 1 cm and, for the positive
    // branch, duration >= 1 ms, so the quotient cannot underflow to a subnormal
    // double (an IEEE-754 artifact at sub-picometre/attosecond scales, not a
    // violation of the pace definition).
    const distanceArb = finite(0.00001, 100);

    // Zero duration => pace is exactly 0 (positive distance, no time elapsed).
    fc.assert(
      fc.property(distanceArb, (distanceKm) => {
        expect(computePace(distanceKm, 0)).toBe(0);
      }),
      RUNS,
    );

    // Positive duration => pace equals the definition and is strictly > 0.
    fc.assert(
      fc.property(distanceArb, finite(0.001, 36000), (distanceKm, durationSec) => {
        const pace = computePace(distanceKm, durationSec);
        expect(pace).not.toBeNull();
        expect(pace).toBeCloseTo(durationSec / 60 / distanceKm, 9);
        expect(pace as number).toBeGreaterThan(0);
      }),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 2: Pace metamorphic (distance scaling)
// Validates: Requirements 11.2
// ---------------------------------------------------------------------------
describe("Property 2: Pace metamorphic (distance scaling)", () => {
  it("computePace(k·distance, duration) == computePace(distance, duration) / k", () => {
    fc.assert(
      fc.property(
        finite(0.001, 100),
        finite(0.001, 36000),
        finite(0.001, 100),
        (distanceKm, durationSec, k) => {
          const base = computePace(distanceKm, durationSec) as number;
          const scaled = computePace(k * distanceKm, durationSec) as number;
          expect(scaled).toBeCloseTo(base / k, 6);
        },
      ),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 3: Pace undefined at zero distance
// Validates: Requirements 11.3
// ---------------------------------------------------------------------------
describe("Property 3: Pace undefined at zero distance", () => {
  it("returns null for any duration when distance <= 0", () => {
    fc.assert(
      fc.property(finite(-100, 0), finite(0, 36000), (distanceKm, durationSec) => {
        expect(computePace(distanceKm, durationSec)).toBeNull();
      }),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 4: Session RPE Load definition
// Validates: Requirements 13.1
// ---------------------------------------------------------------------------
describe("Property 4: Session RPE Load definition", () => {
  it("equals durationMin·rpe and is >= 0 for durationMin >= 0 and rpe in 1..10", () => {
    fc.assert(
      fc.property(finite(0, 600), fc.integer({ min: 1, max: 10 }), (durationMin, rpe) => {
        const load = sessionRpeLoad(durationMin, rpe);
        expect(load).toBeCloseTo(durationMin * rpe, 9);
        expect(load).toBeGreaterThanOrEqual(0);
      }),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 5: Session RPE Load scaling (metamorphic)
// Validates: Requirements 13.1
// ---------------------------------------------------------------------------
describe("Property 5: Session RPE Load scaling (metamorphic)", () => {
  it("sessionRpeLoad(k·durationMin, rpe) == k · sessionRpeLoad(durationMin, rpe)", () => {
    fc.assert(
      fc.property(
        finite(0, 600),
        fc.integer({ min: 1, max: 10 }),
        fc.integer({ min: 1, max: 100 }),
        (durationMin, rpe, k) => {
          expect(sessionRpeLoad(k * durationMin, rpe)).toBeCloseTo(
            k * sessionRpeLoad(durationMin, rpe),
            6,
          );
        },
      ),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 6: Session RPE Load without RPE
// Validates: Requirements 13.2
// ---------------------------------------------------------------------------
describe("Property 6: Session RPE Load without RPE", () => {
  it("returns 0 for any duration when rpe is null or undefined", () => {
    fc.assert(
      fc.property(
        finite(0, 600),
        fc.constantFrom<null | undefined>(null, undefined),
        (durationMin, rpe) => {
          expect(sessionRpeLoad(durationMin, rpe)).toBe(0);
        },
      ),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 7: Weekly progress remaining is clamped
// Validates: Requirements 4.4, 4.5
// ---------------------------------------------------------------------------
describe("Property 7: Weekly progress remaining is clamped", () => {
  it("remaining == max(0, target - completed) and is always >= 0", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000 }),
        fc.integer({ min: 0, max: 1000 }),
        (completed, target) => {
          const { remaining } = weeklyProgress(completed, target);
          expect(remaining).toBe(Math.max(0, target - completed));
          expect(remaining).toBeGreaterThanOrEqual(0);
        },
      ),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 8: Weekly target met threshold
// Validates: Requirements 4.3
// ---------------------------------------------------------------------------
describe("Property 8: Weekly target met threshold", () => {
  it("met is true iff completed >= target", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000 }),
        fc.integer({ min: 0, max: 1000 }),
        (completed, target) => {
          expect(weeklyProgress(completed, target).met).toBe(completed >= target);
        },
      ),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 9: Weekly completed count is filtered correctly
// Validates: Requirements 4.2
// ---------------------------------------------------------------------------
describe("Property 9: Weekly completed count is filtered correctly", () => {
  it("counts exactly the activities within the week and matching the sport", () => {
    fc.assert(
      fc.property(
        fc.array(activityArb, { maxLength: 40 }),
        isoWeekArb,
        sportArb,
        (activities, week, sport) => {
          const expected = activities.filter((a) => {
            const w = isoWeekOf(a.date);
            return a.sport === sport && w.year === week.year && w.week === week.week;
          }).length;
          expect(countCompletedBySport(activities, week, sport)).toBe(expected);
        },
      ),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 10: Weekly summary additivity
// Validates: Requirements 5.4
// ---------------------------------------------------------------------------
describe("Property 10: Weekly summary additivity", () => {
  it("summary over the whole list equals the sum over any two-way partition", () => {
    fc.assert(
      fc.property(
        fc.array(activityArb, { maxLength: 40 }),
        isoWeekArb,
        fc.array(fc.boolean(), { maxLength: 40 }),
        (activities, week, mask) => {
          const left = activities.filter((_, i) => mask[i] ?? false);
          const right = activities.filter((_, i) => !(mask[i] ?? false));

          const whole = weeklySummary(activities, week);
          const a = weeklySummary(left, week);
          const b = weeklySummary(right, week);

          expect(whole.sportHours).toBeCloseTo(a.sportHours + b.sportHours, 6);
          expect(whole.distanceKm).toBeCloseTo(a.distanceKm + b.distanceKm, 6);
          expect(whole.sessionCount).toBe(a.sessionCount + b.sessionCount);
          expect(whole.rpeLoad).toBeCloseTo(a.rpeLoad + b.rpeLoad, 6);
        },
      ),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 11: Countdown monotonicity and sign
// Validates: Requirements 5.2, 5.3
// ---------------------------------------------------------------------------
describe("Property 11: Countdown monotonicity and overdue sign", () => {
  it("advancing the target one day increases the countdown by exactly 1", () => {
    fc.assert(
      fc.property(dateArb, dateArb, (target, now) => {
        const day0 = toIsoDateKey(target);
        const next = new Date(target.getTime());
        next.setUTCDate(next.getUTCDate() + 1);
        const day1 = toIsoDateKey(next);
        expect(goalCountdownDays(day1, now)).toBe(goalCountdownDays(day0, now) + 1);
      }),
      RUNS,
    );
  });

  it("isOverdue is true exactly when the target is before now and status != completed", () => {
    fc.assert(
      fc.property(goalArb, dateArb, (goal, now) => {
        const past = goalCountdownDays(goal.targetDate, now) < 0;
        expect(isOverdue(goal, now)).toBe(past && goal.status !== "completed");
      }),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 12: Upcoming goals sorted ascending
// Validates: Requirements 5.1
// ---------------------------------------------------------------------------
describe("Property 12: Upcoming goals sorted ascending", () => {
  it("output is ordered by non-decreasing target date and preserves the multiset", () => {
    fc.assert(
      fc.property(fc.array(goalArb, { maxLength: 30 }), (goals) => {
        const sorted = upcomingGoals(goals);
        expect(sorted).toHaveLength(goals.length);
        for (let i = 1; i < sorted.length; i += 1) {
          expect(sorted[i - 1].targetDate <= sorted[i].targetDate).toBe(true);
        }
        // No goal lost or duplicated.
        const idsIn = goals.map((g) => g.id).sort();
        const idsOut = sorted.map((g) => g.id).sort();
        expect(idsOut).toEqual(idsIn);
      }),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 13: Calendar grid is Monday-first and complete
// Validates: Requirements 6.1
// ---------------------------------------------------------------------------
describe("Property 13: Calendar grid Monday-first completeness", () => {
  it("monthGrid has rows of 7 Monday-first contiguous dates covering the month exactly once", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1970, max: 2100 }),
        fc.integer({ min: 0, max: 11 }),
        (year, month) => {
          const grid = monthGrid(year, month);
          const flat = grid.flat();

          // Rows of 7, each starting on a Monday (ISO weekday 1).
          for (const row of grid) {
            expect(row).toHaveLength(7);
            const wd = row[0].getUTCDay();
            expect(wd === 1).toBe(true); // Monday
          }

          // Contiguous: each cell is exactly one day after the previous.
          for (let i = 1; i < flat.length; i += 1) {
            const diff = flat[i].getTime() - flat[i - 1].getTime();
            expect(diff).toBe(86_400_000);
          }

          // Every day of the requested month appears exactly once.
          const monthKeys = flat
            .filter((d) => d.getUTCFullYear() === year && d.getUTCMonth() === month)
            .map((d) => toIsoDateKey(d));
          const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
          expect(new Set(monthKeys).size).toBe(daysInMonth);
          expect(monthKeys.length).toBe(daysInMonth);
        },
      ),
      RUNS,
    );
  });

  it("weekGrid yields 7 contiguous dates starting on Monday and containing the anchor", () => {
    fc.assert(
      fc.property(dateArb, (anchor) => {
        const week = weekGrid(anchor);
        expect(week).toHaveLength(7);
        expect(week[0].getUTCDay()).toBe(1); // Monday
        for (let i = 1; i < week.length; i += 1) {
          expect(week[i].getTime() - week[i - 1].getTime()).toBe(86_400_000);
        }
        const anchorKey = toIsoDateKey(anchor);
        expect(week.map((d) => toIsoDateKey(d))).toContain(anchorKey);
      }),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 14: Date bucketing partitions items
// Validates: Requirements 6.2, 8.4
// ---------------------------------------------------------------------------
describe("Property 14: Date bucketing partition", () => {
  it("each item lands under its own ISO date key and the union equals the input", () => {
    const itemArb: fc.Arbitrary<CalendarItem & { tag: number }> = fc.record({
      date: dateArb.map((d) => d.toISOString()),
      tag: fc.integer(),
    });
    fc.assert(
      fc.property(fc.array(itemArb, { maxLength: 50 }), (items) => {
        const buckets = bucketByDate(items);

        // Every item is under the key equal to its own date.
        for (const [key, bucket] of buckets) {
          for (const item of bucket) {
            expect(toIsoDateKey(new Date(item.date))).toBe(key);
          }
        }

        // Multiset union of all buckets equals the input (nothing lost/duplicated).
        const flat = [...buckets.values()].flat();
        expect(flat).toHaveLength(items.length);
        const tagsIn = items.map((i) => i.tag).sort((x, y) => x - y);
        const tagsOut = flat.map((i) => i.tag).sort((x, y) => x - y);
        expect(tagsOut).toEqual(tagsIn);
      }),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 15: Planned-to-active preserves plan
// Validates: Requirements 9.1, 9.2, 9.3
// ---------------------------------------------------------------------------
describe("Property 15: Planned-to-active preservation", () => {
  it("preserves sport/date/participants and expands each planned exercise faithfully", () => {
    fc.assert(
      fc.property(plannedSessionArb, userRefArb, (planned, recorder) => {
        const draft = plannedToActive(planned, recorder);

        expect(draft.sport).toBe(planned.sport);
        expect(draft.date).toBe(planned.date);
        expect(draft.participants).toEqual(planned.participants);
        expect(draft.sourcePlannedId).toBe(planned.id);

        const plannedExercises = planned.plannedExercises ?? [];
        expect(draft.exercises).toHaveLength(plannedExercises.length);
        plannedExercises.forEach((pe, i) => {
          const ex = draft.exercises[i];
          expect(ex.exercise).toBe(pe.exercise);
          const expectedSets = Math.max(0, Math.trunc(pe.plannedSets));
          expect(ex.sets).toHaveLength(expectedSets);
          for (const set of ex.sets) {
            expect(set.weightKg).toBe(0);
            expect(set.reps).toBe(pe.plannedReps);
          }
        });
      }),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 19: Previous best set selection
// Validates: Requirements 10.3
// ---------------------------------------------------------------------------
describe("Property 19: Previous best set selection", () => {
  const EXERCISE_NAMES = ["bench", "squat", "deadlift"];

  it("returns the heaviest set (reps as tiebreak) from the most recent prior session", () => {
    fc.assert(
      fc.property(
        fc.array(strengthActivityArb(EXERCISE_NAMES), { maxLength: 30 }),
        fc.constantFrom(...EXERCISE_NAMES),
        isoDateKeyArb,
        (history, exercise, before) => {
          const result = previousBestSet(history, exercise, before);

          // Reference: qualifying sessions = strength, date < before, contains exercise.
          const qualifying = history.filter(
            (a) =>
              a.payload.kind === "strength" &&
              a.date < before &&
              a.payload.exercises.some((e) => e.exercise === exercise),
          );

          if (qualifying.length === 0) {
            expect(result).toBeNull();
            return;
          }

          // Most recent qualifying date.
          const mostRecent = qualifying.reduce(
            (acc, a) => (a.date > acc ? a.date : acc),
            qualifying[0].date,
          );

          // Collect all sets of the exercise on that date.
          const sets: SetEntry[] = [];
          for (const a of qualifying) {
            if (a.date !== mostRecent) continue;
            if (a.payload.kind !== "strength") continue;
            for (const e of a.payload.exercises) {
              if (e.exercise === exercise) sets.push(...e.sets);
            }
          }

          if (sets.length === 0) {
            // Exercise present but with no sets -> no best set.
            expect(result).toBeNull();
            return;
          }

          const expected = sets.reduce((best, s) => {
            if (
              s.weightKg > best.weightKg ||
              (s.weightKg === best.weightKg && s.reps > best.reps)
            ) {
              return s;
            }
            return best;
          });

          expect(result).not.toBeNull();
          expect((result as SetEntry).weightKg).toBe(expected.weightKg);
          expect((result as SetEntry).reps).toBe(expected.reps);
        },
      ),
      RUNS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 20: Max weight over time
// Validates: Requirements 14.3
// ---------------------------------------------------------------------------
describe("Property 20: Max weight over time", () => {
  const EXERCISE_NAMES = ["bench", "squat", "deadlift"];

  it("returns per-date max weight for the exercise with dates in ascending order", () => {
    fc.assert(
      fc.property(
        fc.array(strengthActivityArb(EXERCISE_NAMES), { maxLength: 30 }),
        fc.constantFrom(...EXERCISE_NAMES),
        (history, exercise) => {
          const series = maxWeightOverTime(history, exercise);

          // Ascending, distinct dates.
          for (let i = 1; i < series.length; i += 1) {
            expect(series[i - 1].date < series[i].date).toBe(true);
          }

          // Reference expectation: per-date max across all sets of the exercise.
          const expected = new Map<string, number>();
          for (const a of history) {
            if (a.payload.kind !== "strength") continue;
            for (const e of a.payload.exercises) {
              if (e.exercise !== exercise) continue;
              for (const s of e.sets) {
                const cur = expected.get(a.date);
                if (cur === undefined || s.weightKg > cur) {
                  expected.set(a.date, s.weightKg);
                }
              }
            }
          }

          expect(series).toHaveLength(expected.size);
          for (const point of series) {
            expect(point.maxKg).toBe(expected.get(point.date));
          }
        },
      ),
      RUNS,
    );
  });
});
