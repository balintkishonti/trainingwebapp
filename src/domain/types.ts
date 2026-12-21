/**
 * Core domain types for the multi-sport training log.
 *
 * These types are framework-free and shared by the UI, repositories, and the
 * pure domain functions. Every persisted record carries ownership fields via
 * {@link Owned} so a future multi-user backend needs no schema migration.
 */

/** Reference to a user (owner or participant). */
export interface UserRef {
  userId: string;
  userName: string;
}

/** Ownership base mixed into every persisted record. */
export interface Owned extends UserRef {
  /** Unique id, assigned at creation. */
  id: string;
  /** ISO timestamp of creation. */
  createdAt: string;
}

/** A sport. Known values are suggested; custom sports are allowed. */
export type Sport = "strength" | "running" | "football" | "tennis" | string;

/** Whether a simple-sport session was training or a match. */
export type SessionNature = "training" | "match";

/** Running session type. */
export type RunType = "base" | "tempo" | "interval";

/** Visibility of a goal. */
export type Visibility = "private" | "shared";

/** Lifecycle status of a calendar goal. */
export type GoalStatus = "in_progress" | "completed";

/** A single logged set of a strength exercise. */
export interface SetEntry {
  weightKg: number;
  reps: number;
}

/** A logged strength exercise with its performed sets. */
export interface ExerciseLog {
  exercise: string;
  sets: SetEntry[];
}

/** A planned strength exercise (used in planned sessions and templates). */
export interface PlannedExercise {
  exercise: string;
  plannedSets: number;
  plannedReps: number;
}

/**
 * One exercise within a {@link WorkoutTemplate} (a reusable split such as
 * Push/Pull/Legs). Carries the exercise name, the default number of sets to
 * pre-fill when the template is loaded into a logger, the target rep count, and
 * optional free-text notes.
 */
export interface TemplateExercise {
  exerciseName: string;
  defaultSets: number;
  targetReps: number;
  notes?: string;
}

/** Sport-specific payload of an activity, discriminated on `kind`. */
export type ActivityPayload =
  | { kind: "strength"; exercises: ExerciseLog[] }
  | { kind: "running"; distanceKm: number; durationSec: number; runType: RunType }
  | { kind: "simple"; nature: SessionNature; note?: string };

/** A logged activity record. */
export interface ActivityRecord extends Owned {
  /** ISO date. */
  date: string;
  sport: Sport;
  durationMin: number;
  /** 1..10 or null. */
  rpe: number | null;
  payload: ActivityPayload;
  /** Set when the activity was started from a {@link PlannedSession}. */
  sourcePlannedId?: string;
  /** Workout template (split) this strength session was logged from, if any. */
  templateId?: string;
  /** Denormalized split name (e.g. "Push") for display without a lookup. */
  templateName?: string;
}

/** A planned (scheduled) session. */
export interface PlannedSession extends Owned {
  /** ISO date. */
  date: string;
  time: string;
  sport: Sport;
  /** More than one participant means a shared logging view. */
  participants: UserRef[];
  /** Strength only. */
  plannedExercises?: PlannedExercise[];
  /** Workout template (split) this session was planned from, if any. */
  templateId?: string;
  /** Denormalized split name (e.g. "Push") for display without a lookup. */
  templateName?: string;
}

/** A goal pinned to a target date on the calendar. */
export interface CalendarGoal extends Owned {
  title: string;
  description: string;
  targetDate: string;
  sport: Sport;
  visibility: Visibility;
  participants: UserRef[];
  status: GoalStatus;
}

/** A per-week target count per sport. */
export interface WeeklyGoal extends Owned {
  /** ISO week string, e.g. "2026-W51". */
  isoWeek: string;
  targetsBySport: Record<Sport, number>;
}

/**
 * A reusable named workout split (e.g. Push, Pull, Legs).
 *
 * Each template carries an ordered list of {@link TemplateExercise}s with their
 * default set counts and target reps, so loading a split into the strength
 * logger pre-fills the exercises and set rows ready to log.
 */
export interface WorkoutTemplate extends Owned {
  name: string;
  exercises: TemplateExercise[];
  /** ISO timestamp of the last edit; equals {@link Owned.createdAt} on create. */
  updatedAt: string;
}

/** A planned session plus per-participant logs. */
export interface SharedWorkoutSession extends Owned {
  plannedId: string;
  exerciseList: PlannedExercise[];
  participantLogs: Array<{ user: UserRef; exercises: ExerciseLog[] }>;
}

/**
 * Draft produced by `plannedToActive`: an active logger session seeded from a
 * planned session. Preserves sport, date, and participants, and expands each
 * planned exercise into a logger exercise initialized with the planned number
 * of empty sets at the planned rep count.
 */
export interface ActiveSessionDraft {
  sport: Sport;
  /** ISO date. */
  date: string;
  participants: UserRef[];
  recorder: UserRef;
  exercises: ExerciseLog[];
  sourcePlannedId?: string;
  /** Workout template (split) carried over from the planned session, if any. */
  templateId?: string;
  templateName?: string;
}

/**
 * Structured ISO week (weeks start Monday). Used by aggregation functions;
 * the persisted {@link WeeklyGoal.isoWeek} uses the "YYYY-Www" string form.
 */
export interface IsoWeek {
  year: number;
  week: number;
}
