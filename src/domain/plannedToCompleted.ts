/**
 * Planned-to-completed transform (pure domain logic, no framework dependencies).
 *
 * Turns a {@link PlannedSession} into the creation input for a completed
 * {@link ActivityRecord} so the user can tick off a plan in one click. The
 * session's date, sport, and participants carry over; each planned strength
 * exercise becomes a logged exercise with its planned number of sets at the
 * planned rep count (weight left at zero, to be edited later if wanted); and a
 * default duration fills in when the plan specifies none. The originating plan
 * id is recorded as `sourcePlannedId` so the activity is traceable back to it.
 *
 * The caller is responsible for deleting (or completing) the plan after the
 * activity is created so the calendar shows one green completed entry instead
 * of both it and the blue planned one.
 */

import type {
  ExerciseLog,
  PlannedExercise,
  PlannedSession,
  SetEntry,
} from "./types";
import type { NewActivity } from "../data/contracts";

/** Default session length applied when a plan carries no duration. */
export const DEFAULT_COMPLETED_DURATION_MIN = 60;

/** Expand one planned exercise into a logged exercise at zero weight. */
function expandExercise(planned: PlannedExercise): ExerciseLog {
  const setCount = Number.isFinite(planned.plannedSets)
    ? Math.max(0, Math.trunc(planned.plannedSets))
    : 0;
  const sets: SetEntry[] = Array.from({ length: setCount }, () => ({
    weightKg: 0,
    reps: planned.plannedReps,
  }));
  return { exercise: planned.exercise, sets };
}

/**
 * Build the creation input for a completed activity from a planned session.
 *
 * Strength plans (identified by a non-empty `plannedExercises` list) produce a
 * strength payload expanded from the planned exercises; any other sport
 * produces a simple "training" payload. `durationMin` defaults to
 * {@link DEFAULT_COMPLETED_DURATION_MIN} unless an explicit value is supplied.
 *
 * @param planned - The plan being marked complete.
 * @param options - Optional overrides (`durationMin`, `rpe`).
 * @returns A {@link NewActivity} ready to hand to the activity repository.
 */
export function plannedToCompleted(
  planned: PlannedSession,
  options: { durationMin?: number; rpe?: number | null } = {},
): NewActivity {
  const hasExercises =
    planned.plannedExercises !== undefined &&
    planned.plannedExercises.length > 0;

  const payload: NewActivity["payload"] = hasExercises
    ? { kind: "strength", exercises: planned.plannedExercises!.map(expandExercise) }
    : { kind: "simple", nature: "training" };

  return {
    date: planned.date,
    sport: planned.sport,
    durationMin: options.durationMin ?? DEFAULT_COMPLETED_DURATION_MIN,
    rpe: options.rpe ?? null,
    payload,
    sourcePlannedId: planned.id,
    ...(planned.templateId ? { templateId: planned.templateId } : {}),
    ...(planned.templateName ? { templateName: planned.templateName } : {}),
  };
}
