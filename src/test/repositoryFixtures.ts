/**
 * Shared record-input builders for the repository tests.
 *
 * These produce valid `New*` creation inputs (the full record minus the
 * owner-stamped {@link Owned} fields) so both the CRUD/filter integration
 * tests and the interface-conformance suite can construct records the same way
 * against any implementation of the repository interfaces.
 */

import type {
  NewActivity,
  NewCalendarGoal,
  NewPlannedSession,
} from "../data/contracts";

/** Build a running {@link NewActivity}; override any field as needed. */
export function makeActivity(overrides: Partial<NewActivity> = {}): NewActivity {
  return {
    date: "2026-03-10",
    sport: "running",
    durationMin: 30,
    rpe: 5,
    payload: { kind: "running", distanceKm: 6, durationSec: 1800, runType: "base" },
    ...overrides,
  };
}

/** Build a strength {@link NewActivity}. */
export function makeStrengthActivity(
  overrides: Partial<NewActivity> = {},
): NewActivity {
  return makeActivity({
    sport: "strength",
    payload: {
      kind: "strength",
      exercises: [{ exercise: "Squat", sets: [{ weightKg: 100, reps: 5 }] }],
    },
    ...overrides,
  });
}

/** Build a {@link NewPlannedSession}; override any field as needed. */
export function makePlannedSession(
  overrides: Partial<NewPlannedSession> = {},
): NewPlannedSession {
  return {
    date: "2026-03-12",
    time: "18:00",
    sport: "strength",
    participants: [],
    ...overrides,
  };
}

/**
 * Build a {@link NewCalendarGoal}; override any field as needed.
 *
 * `status` is intentionally omitted from the defaults so callers exercise the
 * repository's `in_progress` defaulting (Requirement 7.2). It can be supplied
 * via `overrides`.
 *
 * NOTE: `NewCalendarGoal` currently types `status` as required (see the defect
 * noted in the test report), even though the repository defaults it and its own
 * doc comment calls it optional. We build a status-less object and widen it to
 * `NewCalendarGoal` so the defaulting path is genuinely tested at runtime.
 */
export function makeGoal(overrides: Partial<NewCalendarGoal> = {}): NewCalendarGoal {
  const base: Omit<NewCalendarGoal, "status"> = {
    title: "Run a 10k",
    description: "Finish a 10k race",
    targetDate: "2026-06-01",
    sport: "running",
    visibility: "private",
    participants: [],
  };
  const result = { ...base, ...overrides };
  return result as NewCalendarGoal;
}
