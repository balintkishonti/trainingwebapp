/**
 * Dexie-backed repository implementations.
 *
 * Each class implements its interface from {@link file://./contracts.ts} and
 * is the only place the UI's storage access touches Dexie. All creation routes
 * through the shared {@link stampOwned} base factory so ownership
 * (Requirements 2.1–2.3) is enforced uniformly, and filtered `list` queries use
 * the v1 Dexie indexes (see design.md "Data Models") where practical.
 *
 * The {@link IdentityProvider} is injected via the constructor and defaults to
 * {@link LocalIdentityProvider}, so a future backend swaps the provider (and
 * these implementations) without changing the UI.
 */

import type {
  ActivityRecord,
  CalendarGoal,
  Owned,
  PlannedSession,
  WeeklyGoal,
  WorkoutTemplate,
} from "../domain/types";
import { toIsoDateKey } from "../domain/dates";
import { upcomingGoals } from "../domain/upcomingGoals";
import type {
  IActivityRepository,
  IdentityProvider,
  IGoalRepository,
  IPlannedSessionRepository,
  IWeeklyGoalRepository,
  IWorkoutTemplateRepository,
  NewActivity,
  NewCalendarGoal,
  NewPlannedSession,
  NewWeeklyGoal,
  NewWorkoutTemplate,
} from "./contracts";
import { db, type TrainingLogDB } from "./db";
import { LocalIdentityProvider } from "./identity";
import { stampOwned } from "./ownership";
import { DEFAULT_WORKOUT_TEMPLATES } from "./seedTemplates";

/**
 * Repository for completed {@link ActivityRecord}s.
 *
 * `list` filters by inclusive date range (`from`/`to`) and/or `sport`. The
 * `sport` and `date` fields are indexed; a single most-selective index is used
 * to seed the query, and any remaining predicate is applied in memory.
 */
export class DexieActivityRepository implements IActivityRepository {
  constructor(
    private readonly identity: IdentityProvider = new LocalIdentityProvider(),
    private readonly database: TrainingLogDB = db,
  ) {}

  async list(filter?: {
    from?: string;
    to?: string;
    sport?: string;
  }): Promise<ActivityRecord[]> {
    const { from, to, sport } = filter ?? {};

    let rows: ActivityRecord[];
    if (from !== undefined || to !== undefined) {
      // Use the indexed `date` range, then narrow by sport in memory.
      let collection;
      if (from !== undefined && to !== undefined) {
        collection = this.database.activities.where("date").between(from, to, true, true);
      } else if (from !== undefined) {
        collection = this.database.activities.where("date").aboveOrEqual(from);
      } else {
        collection = this.database.activities.where("date").belowOrEqual(to!);
      }
      rows = await collection.toArray();
      if (sport !== undefined) {
        rows = rows.filter((r) => r.sport === sport);
      }
    } else if (sport !== undefined) {
      rows = await this.database.activities.where("sport").equals(sport).toArray();
    } else {
      rows = await this.database.activities.toArray();
    }

    return rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  get(id: string): Promise<ActivityRecord | undefined> {
    return this.database.activities.get(id);
  }

  async create(input: NewActivity): Promise<ActivityRecord> {
    const record = stampOwned<ActivityRecord>(input, this.identity);
    await this.database.activities.add(record);
    return record;
  }

  async update(id: string, patch: Partial<ActivityRecord>): Promise<ActivityRecord> {
    return updateById<ActivityRecord>(this.database.activities, id, patch);
  }

  async delete(id: string): Promise<void> {
    await this.database.activities.delete(id);
  }
}

/**
 * Repository for planned (future) {@link PlannedSession}s.
 *
 * `list` filters by inclusive date range (`from`/`to`) using the `date` index.
 */
export class DexiePlannedSessionRepository implements IPlannedSessionRepository {
  constructor(
    private readonly identity: IdentityProvider = new LocalIdentityProvider(),
    private readonly database: TrainingLogDB = db,
  ) {}

  async list(filter?: { from?: string; to?: string }): Promise<PlannedSession[]> {
    const { from, to } = filter ?? {};

    let rows: PlannedSession[];
    if (from !== undefined && to !== undefined) {
      rows = await this.database.planned.where("date").between(from, to, true, true).toArray();
    } else if (from !== undefined) {
      rows = await this.database.planned.where("date").aboveOrEqual(from).toArray();
    } else if (to !== undefined) {
      rows = await this.database.planned.where("date").belowOrEqual(to).toArray();
    } else {
      rows = await this.database.planned.toArray();
    }

    return rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  get(id: string): Promise<PlannedSession | undefined> {
    return this.database.planned.get(id);
  }

  async create(input: NewPlannedSession): Promise<PlannedSession> {
    const record = stampOwned<PlannedSession>(input, this.identity);
    await this.database.planned.add(record);
    return record;
  }

  async update(id: string, patch: Partial<PlannedSession>): Promise<PlannedSession> {
    return updateById<PlannedSession>(this.database.planned, id, patch);
  }

  async delete(id: string): Promise<void> {
    await this.database.planned.delete(id);
  }
}

/**
 * Repository for {@link CalendarGoal}s.
 *
 * `list` with `{ upcoming: true }` returns the not-yet-completed goals whose
 * target date is today or later, ordered by non-decreasing target date (via the
 * shared {@link upcomingGoals} selector). Goal creation defaults `status` to
 * `in_progress` (Requirement 7.2) when the input omits it.
 */
export class DexieGoalRepository implements IGoalRepository {
  constructor(
    private readonly identity: IdentityProvider = new LocalIdentityProvider(),
    private readonly database: TrainingLogDB = db,
  ) {}

  async list(filter?: { upcoming?: boolean }): Promise<CalendarGoal[]> {
    if (filter?.upcoming) {
      const today = toIsoDateKey(new Date());
      const rows = await this.database.goals
        .where("status")
        .notEqual("completed")
        .filter((g) => g.targetDate >= today)
        .toArray();
      return upcomingGoals(rows);
    }
    return this.database.goals.toArray();
  }

  get(id: string): Promise<CalendarGoal | undefined> {
    return this.database.goals.get(id);
  }

  async create(input: NewCalendarGoal): Promise<CalendarGoal> {
    // Default status to `in_progress` (Requirement 7.2) when the caller omits it.
    const record = stampOwned<CalendarGoal>(
      { ...input, status: input.status ?? "in_progress" },
      this.identity,
    );
    await this.database.goals.add(record);
    return record;
  }

  async update(id: string, patch: Partial<CalendarGoal>): Promise<CalendarGoal> {
    return updateById<CalendarGoal>(this.database.goals, id, patch);
  }

  async delete(id: string): Promise<void> {
    await this.database.goals.delete(id);
  }
}

/**
 * Repository for {@link WeeklyGoal}s (per-week per-sport target counts).
 *
 * `list` with `{ isoWeek }` returns the goals for that ISO week using the
 * `isoWeek` index; without a filter it returns every stored weekly goal.
 */
export class DexieWeeklyGoalRepository implements IWeeklyGoalRepository {
  constructor(
    private readonly identity: IdentityProvider = new LocalIdentityProvider(),
    private readonly database: TrainingLogDB = db,
  ) {}

  async list(filter?: { isoWeek?: string }): Promise<WeeklyGoal[]> {
    const isoWeek = filter?.isoWeek;
    if (isoWeek !== undefined) {
      return this.database.weeklyGoals.where("isoWeek").equals(isoWeek).toArray();
    }
    return this.database.weeklyGoals.toArray();
  }

  get(id: string): Promise<WeeklyGoal | undefined> {
    return this.database.weeklyGoals.get(id);
  }

  async create(input: NewWeeklyGoal): Promise<WeeklyGoal> {
    const record = stampOwned<WeeklyGoal>(input, this.identity);
    await this.database.weeklyGoals.add(record);
    return record;
  }

  async update(id: string, patch: Partial<WeeklyGoal>): Promise<WeeklyGoal> {
    return updateById<WeeklyGoal>(this.database.weeklyGoals, id, patch);
  }

  async delete(id: string): Promise<void> {
    await this.database.weeklyGoals.delete(id);
  }
}

/** Repository for reusable {@link WorkoutTemplate}s (workout splits). */
export class DexieTemplateRepository implements IWorkoutTemplateRepository {
  constructor(
    private readonly identity: IdentityProvider = new LocalIdentityProvider(),
    private readonly database: TrainingLogDB = db,
  ) {}

  list(): Promise<WorkoutTemplate[]> {
    return this.database.templates.toArray();
  }

  get(id: string): Promise<WorkoutTemplate | undefined> {
    return this.database.templates.get(id);
  }

  async create(input: NewWorkoutTemplate): Promise<WorkoutTemplate> {
    const record = stampTemplate(input, this.identity);
    await this.database.templates.add(record);
    return record;
  }

  async update(id: string, patch: Partial<WorkoutTemplate>): Promise<WorkoutTemplate> {
    return updateById<WorkoutTemplate>(this.database.templates, id, {
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  }

  async delete(id: string): Promise<void> {
    await this.database.templates.delete(id);
  }

  async seedDefaults(): Promise<WorkoutTemplate[]> {
    const existing = await this.database.templates.toArray();
    const have = new Set(existing.map((tpl) => tpl.name));
    const created: WorkoutTemplate[] = [];
    for (const def of DEFAULT_WORKOUT_TEMPLATES) {
      if (have.has(def.name)) continue;
      const record = stampTemplate(def, this.identity);
      await this.database.templates.add(record);
      created.push(record);
    }
    return created;
  }
}

/**
 * Stamp a new {@link WorkoutTemplate}: owner fields via {@link stampOwned},
 * plus `updatedAt` initialized to the stamped `createdAt` so a never-edited
 * template reports a consistent pair.
 */
function stampTemplate(
  input: NewWorkoutTemplate,
  identity: IdentityProvider,
): WorkoutTemplate {
  const base = stampOwned<WorkoutTemplate>({ ...input, updatedAt: "" }, identity);
  return { ...base, updatedAt: base.createdAt };
}

/**
 * Apply a partial patch to the record with `id` and return the updated record.
 *
 * The owner-stamped {@link Owned} fields (`id`, `createdAt`, `userId`,
 * `userName`) cannot be reassigned through a patch, so they are stripped
 * before the write. Throws when no record matches `id`.
 */
async function updateById<T extends Owned>(
  table: UpdatableTable<T>,
  id: string,
  patch: Partial<T>,
): Promise<T> {
  const { id: _id, createdAt: _createdAt, userId: _userId, userName: _userName, ...rest } =
    patch;
  void _id;
  void _createdAt;
  void _userId;
  void _userName;

  const changes = rest as Partial<T>;
  await table.update(id, changes);
  const updated = await table.get(id);
  if (updated === undefined) {
    throw new Error(`Record not found: ${id}`);
  }
  return updated;
}

/**
 * Minimal view of a Dexie table's string-keyed `update`/`get` used by
 * {@link updateById}. The concrete `EntityTable<T, "id">` instances satisfy
 * this (their `id` primary key is a `string`), which keeps `updateById` generic
 * without depending on Dexie's `IDType` key-type resolution.
 */
interface UpdatableTable<T> {
  update(key: string, changes: Partial<T>): Promise<number>;
  get(key: string): Promise<T | undefined>;
}
