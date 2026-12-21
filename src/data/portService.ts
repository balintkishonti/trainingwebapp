/**
 * Data export / import service backing the Settings area (Requirement 15).
 *
 * This is a bulk operation over every Dexie table, including the `shared`
 * table that has no repository, so it reads and writes {@link TrainingLogDB}
 * directly rather than through the per-entity repositories. It is still part of
 * the data-access layer (`src/data`): the UI only calls the {@link PortService}
 * interface declared in {@link file://./contracts.ts} and never touches Dexie.
 *
 * - {@link DexiePortService.exportJson} serializes all tables into a versioned
 *   envelope `{ version, exportedAt, data: {...} }` (Requirements 15.1).
 * - {@link DexiePortService.importJson} validates the envelope shape *before*
 *   any write and performs the restore inside a single Dexie transaction, so a
 *   malformed or wrong-format document is rejected with an
 *   {@link ImportFormatError} without mutating stored data; the restore
 *   transaction never begins on invalid input (Requirements 15.2, 15.4).
 * - {@link DexiePortService.exportActivitiesCsv} exports activity records as a
 *   CSV document (Requirement 15.3).
 */

import type {
  ActivityRecord,
  CalendarGoal,
  PlannedSession,
  SharedWorkoutSession,
  WeeklyGoal,
  WorkoutTemplate,
} from "../domain/types";
import type { PortService } from "./contracts";
import { db, type TrainingLogDB } from "./db";

/** Current export envelope version. Bumped if the shape ever changes. */
export const EXPORT_VERSION = 1 as const;

/** The six persisted tables, in a stable order for export and restore. */
const TABLE_NAMES = [
  "activities",
  "planned",
  "goals",
  "weeklyGoals",
  "templates",
  "shared",
] as const;

/** Shape of the `data` section: one record array per table. */
export interface ExportData {
  activities: ActivityRecord[];
  planned: PlannedSession[];
  goals: CalendarGoal[];
  weeklyGoals: WeeklyGoal[];
  templates: WorkoutTemplate[];
  shared: SharedWorkoutSession[];
}

/** Versioned export envelope produced by {@link DexiePortService.exportJson}. */
export interface ExportEnvelope {
  version: number;
  exportedAt: string;
  data: ExportData;
}

/**
 * Thrown when {@link DexiePortService.importJson} receives input that is not a
 * valid export envelope (bad JSON, wrong version, or missing/mistyped tables).
 * Thrown before the restore transaction begins, so stored data is unchanged
 * (Requirement 15.4).
 */
export class ImportFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportFormatError";
    // Preserve the prototype chain when targeting older runtimes.
    Object.setPrototypeOf(this, ImportFormatError.prototype);
  }
}

/** CSV columns for the activities export (Requirement 15.3). */
const CSV_COLUMNS = [
  "id",
  "date",
  "sport",
  "durationMin",
  "rpe",
  "payloadKind",
  "distanceKm",
  "durationSec",
  "runType",
  "nature",
  "note",
  "exercises",
  "sourcePlannedId",
  "userId",
  "userName",
  "createdAt",
] as const;

/** Quote a single CSV field per RFC 4180 (double quotes, CRLF-safe). */
function csvField(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** Flatten an activity's discriminated payload into the flat CSV columns. */
function activityCsvRow(a: ActivityRecord): Record<(typeof CSV_COLUMNS)[number], unknown> {
  const payload = a.payload;
  return {
    id: a.id,
    date: a.date,
    sport: a.sport,
    durationMin: a.durationMin,
    rpe: a.rpe,
    payloadKind: payload.kind,
    distanceKm: payload.kind === "running" ? payload.distanceKm : "",
    durationSec: payload.kind === "running" ? payload.durationSec : "",
    runType: payload.kind === "running" ? payload.runType : "",
    nature: payload.kind === "simple" ? payload.nature : "",
    note: payload.kind === "simple" ? (payload.note ?? "") : "",
    exercises:
      payload.kind === "strength"
        ? payload.exercises
            .map(
              (e) =>
                `${e.exercise}: ${e.sets.map((s) => `${s.weightKg}kgx${s.reps}`).join(", ")}`,
            )
            .join(" | ")
        : "",
    sourcePlannedId: a.sourcePlannedId ?? "",
    userId: a.userId,
    userName: a.userName,
    createdAt: a.createdAt,
  };
}

/** True when `value` is a non-null, non-array plain object. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validate that `parsed` is a well-formed export envelope and return it
 * narrowed to {@link ExportEnvelope}. Throws {@link ImportFormatError} on any
 * structural problem. Performs no writes.
 */
function validateEnvelope(parsed: unknown): ExportEnvelope {
  if (!isRecord(parsed)) {
    throw new ImportFormatError("Import is not an export envelope object.");
  }
  if (parsed.version !== EXPORT_VERSION) {
    throw new ImportFormatError(
      `Unsupported export version: ${String(parsed.version)} (expected ${EXPORT_VERSION}).`,
    );
  }
  if (typeof parsed.exportedAt !== "string") {
    throw new ImportFormatError("Missing or invalid `exportedAt` timestamp.");
  }
  if (!isRecord(parsed.data)) {
    throw new ImportFormatError("Missing or invalid `data` section.");
  }
  const data = parsed.data;
  for (const name of TABLE_NAMES) {
    const table = data[name];
    if (!Array.isArray(table)) {
      throw new ImportFormatError(`Missing or invalid \`data.${name}\` table (expected an array).`);
    }
    for (const row of table) {
      if (!isRecord(row) || typeof row.id !== "string") {
        throw new ImportFormatError(`Invalid record in \`data.${name}\`: every row must have a string \`id\`.`);
      }
    }
  }
  return parsed as unknown as ExportEnvelope;
}

/**
 * Dexie-backed {@link PortService}.
 *
 * Operates on the shared {@link db} singleton by default; a different
 * {@link TrainingLogDB} instance can be injected for tests.
 */
export class DexiePortService implements PortService {
  constructor(private readonly database: TrainingLogDB = db) {}

  async exportJson(): Promise<string> {
    const [activities, planned, goals, weeklyGoals, templates, shared] = await Promise.all([
      this.database.activities.toArray(),
      this.database.planned.toArray(),
      this.database.goals.toArray(),
      this.database.weeklyGoals.toArray(),
      this.database.templates.toArray(),
      this.database.shared.toArray(),
    ]);

    const envelope: ExportEnvelope = {
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      data: { activities, planned, goals, weeklyGoals, templates, shared },
    };
    return JSON.stringify(envelope);
  }

  async importJson(text: string): Promise<void> {
    // Parse and validate the full envelope BEFORE opening any transaction, so
    // malformed input leaves stored data untouched (Requirement 15.4).
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (cause) {
      throw new ImportFormatError(
        `Import is not valid JSON: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
    }

    const envelope = validateEnvelope(parsed);
    const { data } = envelope;

    // Restore every table inside a single transaction: clear then bulk-put, so
    // the result mirrors the exported store exactly and a mid-restore failure
    // rolls back entirely. Each table is handled explicitly to keep Dexie's
    // per-table record types sound.
    const { activities, planned, goals, weeklyGoals, templates, shared } = this.database;
    await this.database.transaction(
      "rw",
      [activities, planned, goals, weeklyGoals, templates, shared],
      async () => {
        await Promise.all([
          activities.clear(),
          planned.clear(),
          goals.clear(),
          weeklyGoals.clear(),
          templates.clear(),
          shared.clear(),
        ]);
        await Promise.all([
          activities.bulkPut(data.activities),
          planned.bulkPut(data.planned),
          goals.bulkPut(data.goals),
          weeklyGoals.bulkPut(data.weeklyGoals),
          templates.bulkPut(data.templates),
          shared.bulkPut(data.shared),
        ]);
      },
    );
  }

  async exportActivitiesCsv(): Promise<string> {
    const activities = await this.database.activities.toArray();
    activities.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

    const header = CSV_COLUMNS.join(",");
    const lines = activities.map((a) => {
      const row = activityCsvRow(a);
      return CSV_COLUMNS.map((col) => csvField(row[col])).join(",");
    });
    return [header, ...lines].join("\r\n");
  }
}

/** Default Dexie-backed port service used by the Settings area. */
export const portService: PortService = new DexiePortService();
