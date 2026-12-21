/**
 * Planned-to-active transform (pure domain logic, no framework dependencies).
 *
 * Seeds an active logger draft from a planned session: the sport, date, and
 * participant list are carried over unchanged, and each planned strength
 * exercise is expanded into a logger exercise initialized with the planned
 * number of empty sets at the planned rep count. The recorder becomes the
 * draft's recording user.
 *
 * @see Requirements 9.1, 9.2, 9.3
 */

import type {
  ActiveSessionDraft,
  ExerciseLog,
  PlannedExercise,
  PlannedSession,
  SetEntry,
  UserRef,
} from "./types";

/**
 * Expand one planned exercise into a logger exercise.
 *
 * Produces `plannedSets` empty sets, each with a zero weight and the planned
 * rep count, so the logger shows the planned structure ready to be filled in.
 * A non-positive or non-finite `plannedSets` yields an exercise with no sets.
 *
 * @param planned - The planned exercise (name, set count, rep count).
 * @returns A logger exercise with the planned number of empty sized sets.
 */
function expandPlannedExercise(planned: PlannedExercise): ExerciseLog {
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
 * Build an active logger draft from a planned session.
 *
 * The draft preserves the planned session's `sport`, `date`, and
 * `participants`, records the originating planned id as `sourcePlannedId`, and
 * sets `recorder` as the recording user. When the planned session carries a
 * strength exercise list, each planned exercise becomes one logger exercise
 * initialized with `plannedSets` empty sets at the planned rep count; with no
 * planned exercises the draft's `exercises` list is empty.
 *
 * @param planned - The planned session to start from.
 * @param recorder - The user who will record the activity.
 * @returns An {@link ActiveSessionDraft} seeded from the plan.
 */
export function plannedToActive(
  planned: PlannedSession,
  recorder: UserRef,
): ActiveSessionDraft {
  return {
    sport: planned.sport,
    date: planned.date,
    participants: planned.participants.map((p) => ({ ...p })),
    recorder: { ...recorder },
    exercises: (planned.plannedExercises ?? []).map(expandPlannedExercise),
    sourcePlannedId: planned.id,
    ...(planned.templateId ? { templateId: planned.templateId } : {}),
    ...(planned.templateName ? { templateName: planned.templateName } : {}),
  };
}
