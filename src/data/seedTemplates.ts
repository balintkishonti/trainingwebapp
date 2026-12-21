/**
 * Factory default workout splits (Push, Pull, Legs, Upper Body, Arms & Shoulders).
 *
 * These are the "Load default templates" seed data offered in the template
 * manager and the export/import seed flow. Each default is a {@link NewWorkoutTemplate}
 * body (no owner-stamped fields): the repository stamps `id`, `createdAt`,
 * `updatedAt`, and ownership when it persists them, exactly as for any other
 * created template.
 *
 * The split names double as the stable identity used by
 * {@link IWorkoutTemplateRepository.seedDefaults} to decide which defaults are
 * already present, so a user's renamed or custom splits are never overwritten.
 */

import type { NewWorkoutTemplate } from "./contracts";
import type { TemplateExercise } from "../domain/types";

/** Compact helper to declare a default exercise row. */
function ex(
  exerciseName: string,
  defaultSets: number,
  targetReps: number,
): TemplateExercise {
  return { exerciseName, defaultSets, targetReps };
}

/**
 * The five factory default splits, in display order. Names are in English (the
 * app's source-of-truth language); the UI localizes surrounding labels but
 * template names are user data shown verbatim.
 */
export const DEFAULT_WORKOUT_TEMPLATES: ReadonlyArray<NewWorkoutTemplate> = [
  {
    name: "Push",
    exercises: [
      ex("Bench Press", 4, 8),
      ex("Overhead Press", 3, 10),
      ex("Incline Dumbbell Press", 3, 10),
      ex("Triceps Pushdown", 3, 12),
      ex("Lateral Raise", 3, 15),
    ],
  },
  {
    name: "Pull",
    exercises: [
      ex("Deadlift", 3, 5),
      ex("Pull-Up", 4, 8),
      ex("Barbell Row", 3, 10),
      ex("Face Pull", 3, 15),
      ex("Biceps Curl", 3, 12),
    ],
  },
  {
    name: "Legs",
    exercises: [
      ex("Back Squat", 4, 6),
      ex("Romanian Deadlift", 3, 10),
      ex("Leg Press", 3, 12),
      ex("Leg Curl", 3, 12),
      ex("Standing Calf Raise", 4, 15),
    ],
  },
  {
    name: "Upper Body",
    exercises: [
      ex("Bench Press", 4, 8),
      ex("Barbell Row", 4, 8),
      ex("Overhead Press", 3, 10),
      ex("Lat Pulldown", 3, 12),
      ex("Biceps Curl", 3, 12),
    ],
  },
  {
    name: "Arms & Shoulders",
    exercises: [
      ex("Overhead Press", 4, 8),
      ex("Lateral Raise", 4, 15),
      ex("Biceps Curl", 3, 12),
      ex("Triceps Pushdown", 3, 12),
      ex("Hammer Curl", 3, 12),
    ],
  },
];
