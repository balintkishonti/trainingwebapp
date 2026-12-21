/**
 * Test-only in-memory implementations of the repository interfaces.
 *
 * These exist to prove UI-agnostic substitutability (Requirement 3.4): the
 * repository interfaces in {@link file://../data/contracts.ts} must admit an
 * alternative, non-Dexie implementation that the rest of the app could use
 * unchanged. The conformance suite in `repositoriesConformance.test.ts` runs
 * the same behavioural tests against both these and the Dexie repositories.
 *
 * Creation routes through the shared {@link stampOwned} base factory and the
 * injected {@link IdentityProvider}, exactly as the Dexie implementations do,
 * so ownership (Requirements 2.1–2.3) and defaulting behave identically.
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
} from "../data/contracts";
import { LocalIdentityProvider } from "../data/identity";
import { stampOwned } from "../data/ownership";
import { DEFAULT_WORKOUT_TEMPLATES } from "../data/seedTemplates";

/** Owner-stamped fields that a patch must not be able to reassign. */
const OWNED_KEYS: ReadonlyArray<keyof Owned> = [
  "id",
  "createdAt",
  "userId",
  "userName",
];

/** Strip the owner-stamped keys from a patch, mirroring the Dexie layer. */
function stripOwnedKeys<T extends Owned>(patch: Partial<T>): Partial<T> {
  const rest = { ...patch };
  for (const key of OWNED_KEYS) {
    delete rest[key];
  }
  return rest;
}

/** Ascending comparison on an ISO date string field. */
function byDateAscending<T extends { date: string }>(a: T, b: T): number {
  return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
}

/** In-memory {@link IActivityRepository}. */
export class InMemoryActivityRepository implements IActivityRepository {
  private readonly rows = new Map<string, ActivityRecord>();

  constructor(
    private readonly identity: IdentityProvider = new LocalIdentityProvider(),
  ) {}

  async list(filter?: {
    from?: string;
    to?: string;
    sport?: string;
  }): Promise<ActivityRecord[]> {
    const { from, to, sport } = filter ?? {};
    const rows = [...this.rows.values()].filter((r) => {
      if (from !== undefined && r.date < from) return false;
      if (to !== undefined && r.date > to) return false;
      if (sport !== undefined && r.sport !== sport) return false;
      return true;
    });
    return rows.sort(byDateAscending);
  }

  async get(id: string): Promise<ActivityRecord | undefined> {
    const row = this.rows.get(id);
    return row ? { ...row } : undefined;
  }

  async create(input: NewActivity): Promise<ActivityRecord> {
    const record = stampOwned<ActivityRecord>(input, this.identity);
    this.rows.set(record.id, record);
    return record;
  }

  async update(id: string, patch: Partial<ActivityRecord>): Promise<ActivityRecord> {
    const existing = this.rows.get(id);
    if (existing === undefined) {
      throw new Error(`Record not found: ${id}`);
    }
    const updated = { ...existing, ...stripOwnedKeys(patch) };
    this.rows.set(id, updated);
    return { ...updated };
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }
}

/** In-memory {@link IPlannedSessionRepository}. */
export class InMemoryPlannedSessionRepository
  implements IPlannedSessionRepository
{
  private readonly rows = new Map<string, PlannedSession>();

  constructor(
    private readonly identity: IdentityProvider = new LocalIdentityProvider(),
  ) {}

  async list(filter?: { from?: string; to?: string }): Promise<PlannedSession[]> {
    const { from, to } = filter ?? {};
    const rows = [...this.rows.values()].filter((r) => {
      if (from !== undefined && r.date < from) return false;
      if (to !== undefined && r.date > to) return false;
      return true;
    });
    return rows.sort(byDateAscending);
  }

  async get(id: string): Promise<PlannedSession | undefined> {
    const row = this.rows.get(id);
    return row ? { ...row } : undefined;
  }

  async create(input: NewPlannedSession): Promise<PlannedSession> {
    const record = stampOwned<PlannedSession>(input, this.identity);
    this.rows.set(record.id, record);
    return record;
  }

  async update(id: string, patch: Partial<PlannedSession>): Promise<PlannedSession> {
    const existing = this.rows.get(id);
    if (existing === undefined) {
      throw new Error(`Record not found: ${id}`);
    }
    const updated = { ...existing, ...stripOwnedKeys(patch) };
    this.rows.set(id, updated);
    return { ...updated };
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }
}

/** In-memory {@link IGoalRepository}. */
export class InMemoryGoalRepository implements IGoalRepository {
  private readonly rows = new Map<string, CalendarGoal>();

  constructor(
    private readonly identity: IdentityProvider = new LocalIdentityProvider(),
  ) {}

  async list(filter?: { upcoming?: boolean }): Promise<CalendarGoal[]> {
    const all = [...this.rows.values()];
    if (filter?.upcoming) {
      const today = toIsoDateKey(new Date());
      const rows = all.filter(
        (g) => g.status !== "completed" && g.targetDate >= today,
      );
      return upcomingGoals(rows);
    }
    return all;
  }

  async get(id: string): Promise<CalendarGoal | undefined> {
    const row = this.rows.get(id);
    return row ? { ...row } : undefined;
  }

  async create(input: NewCalendarGoal): Promise<CalendarGoal> {
    const record = stampOwned<CalendarGoal>(
      { ...input, status: input.status ?? "in_progress" },
      this.identity,
    );
    this.rows.set(record.id, record);
    return record;
  }

  async update(id: string, patch: Partial<CalendarGoal>): Promise<CalendarGoal> {
    const existing = this.rows.get(id);
    if (existing === undefined) {
      throw new Error(`Record not found: ${id}`);
    }
    const updated = { ...existing, ...stripOwnedKeys(patch) };
    this.rows.set(id, updated);
    return { ...updated };
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }
}

/** In-memory {@link IWeeklyGoalRepository}. */
export class InMemoryWeeklyGoalRepository implements IWeeklyGoalRepository {
  private readonly rows = new Map<string, WeeklyGoal>();

  constructor(
    private readonly identity: IdentityProvider = new LocalIdentityProvider(),
  ) {}

  async list(filter?: { isoWeek?: string }): Promise<WeeklyGoal[]> {
    const all = [...this.rows.values()];
    const isoWeek = filter?.isoWeek;
    if (isoWeek !== undefined) {
      return all.filter((g) => g.isoWeek === isoWeek);
    }
    return all;
  }

  async get(id: string): Promise<WeeklyGoal | undefined> {
    const row = this.rows.get(id);
    return row ? { ...row } : undefined;
  }

  async create(input: NewWeeklyGoal): Promise<WeeklyGoal> {
    const record = stampOwned<WeeklyGoal>(input, this.identity);
    this.rows.set(record.id, record);
    return record;
  }

  async update(id: string, patch: Partial<WeeklyGoal>): Promise<WeeklyGoal> {
    const existing = this.rows.get(id);
    if (existing === undefined) {
      throw new Error(`Record not found: ${id}`);
    }
    const updated = { ...existing, ...stripOwnedKeys(patch) };
    this.rows.set(id, updated);
    return { ...updated };
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }
}

/** In-memory {@link IWorkoutTemplateRepository}. */
export class InMemoryTemplateRepository implements IWorkoutTemplateRepository {
  private readonly rows = new Map<string, WorkoutTemplate>();

  constructor(
    private readonly identity: IdentityProvider = new LocalIdentityProvider(),
  ) {}

  async list(): Promise<WorkoutTemplate[]> {
    return [...this.rows.values()];
  }

  async get(id: string): Promise<WorkoutTemplate | undefined> {
    const row = this.rows.get(id);
    return row ? { ...row } : undefined;
  }

  async create(input: NewWorkoutTemplate): Promise<WorkoutTemplate> {
    const base = stampOwned<WorkoutTemplate>({ ...input, updatedAt: "" }, this.identity);
    const record: WorkoutTemplate = { ...base, updatedAt: base.createdAt };
    this.rows.set(record.id, record);
    return record;
  }

  async update(id: string, patch: Partial<WorkoutTemplate>): Promise<WorkoutTemplate> {
    const existing = this.rows.get(id);
    if (existing === undefined) {
      throw new Error(`Record not found: ${id}`);
    }
    const updated = {
      ...existing,
      ...stripOwnedKeys(patch),
      updatedAt: new Date().toISOString(),
    };
    this.rows.set(id, updated);
    return { ...updated };
  }

  async delete(id: string): Promise<void> {
    this.rows.delete(id);
  }

  async seedDefaults(): Promise<WorkoutTemplate[]> {
    const have = new Set([...this.rows.values()].map((tpl) => tpl.name));
    const created: WorkoutTemplate[] = [];
    for (const def of DEFAULT_WORKOUT_TEMPLATES) {
      if (have.has(def.name)) continue;
      created.push(await this.create(def));
    }
    return created;
  }
}
