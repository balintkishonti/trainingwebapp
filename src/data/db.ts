import Dexie, { type EntityTable } from "dexie";
import type {
  ActivityRecord,
  CalendarGoal,
  PlannedSession,
  SharedWorkoutSession,
  WeeklyGoal,
  WorkoutTemplate,
} from "../domain/types";

/**
 * Dexie database for the multi-sport training log.
 *
 * Tables map one-to-one to the persisted entity types in
 * {@link file://../domain/types.ts}. The v1 schema indexes only the fields used
 * for filtering (see design.md "Data Models"). `id` is the primary key on every
 * table; the remaining indexed fields back the repositories' filtered queries.
 */
export class TrainingLogDB extends Dexie {
  activities!: EntityTable<ActivityRecord, "id">;
  planned!: EntityTable<PlannedSession, "id">;
  goals!: EntityTable<CalendarGoal, "id">;
  weeklyGoals!: EntityTable<WeeklyGoal, "id">;
  templates!: EntityTable<WorkoutTemplate, "id">;
  shared!: EntityTable<SharedWorkoutSession, "id">;

  constructor() {
    super("training-log");
    this.version(1).stores({
      activities: "id, date, sport, userId",
      planned: "id, date, userId",
      goals: "id, targetDate, status, userId",
      weeklyGoals: "id, isoWeek, userId",
      templates: "id, userId",
      shared: "id, plannedId, userId",
    });
  }
}

/** Shared singleton database instance used by the Dexie repositories. */
export const db = new TrainingLogDB();
