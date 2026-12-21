import type {
  ActivityRecord,
  CalendarGoal,
  GoalStatus,
  Owned,
  PlannedSession,
  UserRef,
  WeeklyGoal,
  WorkoutTemplate,
} from "../domain/types";

/**
 * Creation input types.
 *
 * Creation inputs are the full record minus the owner-stamped {@link Owned}
 * fields (`id`, `createdAt`, `userId`, `userName`), which the repository
 * factory assigns at creation time. The owner (`userId`/`userName`) may still
 * be supplied explicitly, so {@link UserRef} is re-added as optional.
 */
export type NewActivity = Omit<ActivityRecord, keyof Owned> & Partial<UserRef>;

export type NewPlannedSession = Omit<PlannedSession, keyof Owned> & Partial<UserRef>;

export type NewWeeklyGoal = Omit<WeeklyGoal, keyof Owned> & Partial<UserRef>;

/**
 * Workout template creation input. `updatedAt` is stamped by the repository at
 * creation time (set equal to `createdAt`), so it is omitted from the input.
 */
export type NewWorkoutTemplate = Omit<WorkoutTemplate, keyof Owned | "updatedAt"> &
  Partial<UserRef>;

/**
 * Calendar goal creation input. `status` defaults to `in_progress`
 * (Requirement 7.2), so it is optional on creation.
 */
export type NewCalendarGoal = Omit<CalendarGoal, keyof Owned | "status"> &
  Partial<UserRef> & { status?: GoalStatus };

/**
 * Supplies the current user that owns newly created records. The local release
 * returns `{ userId: "local-user", userName: "Local User" }`; a future backend
 * swaps in an implementation backed by its auth session.
 */
export interface IdentityProvider {
  current(): UserRef;
}

/** Repository for completed activity records. */
export interface IActivityRepository {
  list(filter?: { from?: string; to?: string; sport?: string }): Promise<ActivityRecord[]>;
  get(id: string): Promise<ActivityRecord | undefined>;
  create(input: NewActivity): Promise<ActivityRecord>;
  update(id: string, patch: Partial<ActivityRecord>): Promise<ActivityRecord>;
  delete(id: string): Promise<void>;
}

/** Repository for planned (future) sessions. */
export interface IPlannedSessionRepository {
  list(filter?: { from?: string; to?: string }): Promise<PlannedSession[]>;
  get(id: string): Promise<PlannedSession | undefined>;
  create(input: NewPlannedSession): Promise<PlannedSession>;
  update(id: string, patch: Partial<PlannedSession>): Promise<PlannedSession>;
  delete(id: string): Promise<void>;
}

/** Repository for calendar goals. */
export interface IGoalRepository {
  list(filter?: { upcoming?: boolean }): Promise<CalendarGoal[]>;
  get(id: string): Promise<CalendarGoal | undefined>;
  create(input: NewCalendarGoal): Promise<CalendarGoal>;
  update(id: string, patch: Partial<CalendarGoal>): Promise<CalendarGoal>;
  delete(id: string): Promise<void>;
}

/**
 * Repository for per-week per-sport target counts.
 *
 * `list` optionally filters by the `isoWeek` string (e.g. `"2026-W51"`).
 */
export interface IWeeklyGoalRepository {
  list(filter?: { isoWeek?: string }): Promise<WeeklyGoal[]>;
  get(id: string): Promise<WeeklyGoal | undefined>;
  create(input: NewWeeklyGoal): Promise<WeeklyGoal>;
  update(id: string, patch: Partial<WeeklyGoal>): Promise<WeeklyGoal>;
  delete(id: string): Promise<void>;
}

/**
 * Repository for reusable workout templates (splits such as Push/Pull/Legs).
 *
 * `seedDefaults` installs the factory default splits for any that are missing,
 * returning the templates it created (empty when all defaults already exist).
 */
export interface IWorkoutTemplateRepository {
  list(): Promise<WorkoutTemplate[]>;
  get(id: string): Promise<WorkoutTemplate | undefined>;
  create(input: NewWorkoutTemplate): Promise<WorkoutTemplate>;
  update(id: string, patch: Partial<WorkoutTemplate>): Promise<WorkoutTemplate>;
  delete(id: string): Promise<void>;
  seedDefaults(): Promise<WorkoutTemplate[]>;
}

/**
 * @deprecated Use {@link IWorkoutTemplateRepository}. Retained as an alias so
 * existing imports keep compiling while call sites migrate.
 */
export type ITemplateRepository = IWorkoutTemplateRepository;

/** Data export/import service backing the Settings area. */
export interface PortService {
  exportJson(): Promise<string>;
  importJson(text: string): Promise<void>;
  exportActivitiesCsv(): Promise<string>;
}
