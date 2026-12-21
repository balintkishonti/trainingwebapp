/**
 * Strict schema validation and sanitization for imported JSON (AppSec).
 *
 * The JSON-import path in {@link file://./portService.ts} restores a full
 * backup by clearing every Dexie table and bulk-putting the imported records.
 * Because an imported file is attacker-controlled data (a user can paste or
 * open any file), it must be validated and sanitized before a single byte
 * reaches the database. This module is that trust boundary.
 *
 * It enforces, before any write:
 * - an overall byte-size cap, so an oversized document is rejected early;
 * - the export-envelope shape (`version`, `exportedAt`, the six table arrays);
 * - a per-table row cap, so a huge array can't exhaust memory;
 * - the required keys and value types of every record, discriminated payload,
 *   and nested set / exercise / participant;
 * - numeric bounds (RPE 1–10, positive durations and weights, sane set/rep
 *   counts) and the set of allowed known sports (custom sports are still
 *   allowed as free text, but sanitized);
 * - control-character stripping and length caps on every free-text field
 *   (notes, custom sport names, template names, participant names, …).
 *
 * On any violation it throws {@link ImportValidationError} with a clear,
 * human-readable message naming the offending path. On success it returns a
 * fully-typed, sanitized {@link ExportData} ready to persist.
 */

import type {
  ActivityPayload,
  ActivityRecord,
  CalendarGoal,
  ExerciseLog,
  GoalStatus,
  PlannedExercise,
  PlannedSession,
  RunType,
  SessionNature,
  SetEntry,
  SharedWorkoutSession,
  TemplateExercise,
  UserRef,
  Visibility,
  WeeklyGoal,
  WorkoutTemplate,
} from "../domain/types";
import { ImportValidationError } from "./importErrors";
import type { ExportData } from "./portService";

/** Current export envelope version this validator accepts. */
export const SUPPORTED_EXPORT_VERSION = 1 as const;

/**
 * Maximum accepted size of an import document, in bytes (UTF-16 code units of
 * the raw text). 5 MB comfortably covers years of local logging while
 * rejecting pathologically large files up front.
 */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** Maximum number of rows allowed in any single table. */
export const MAX_ROWS_PER_TABLE = 100_000;

/** Maximum length (characters) of any sanitized free-text field. */
export const MAX_TEXT_LENGTH = 2_000;

/** Maximum nested-collection sizes, to bound a single record's expansion. */
const MAX_EXERCISES_PER_RECORD = 200;
const MAX_SETS_PER_EXERCISE = 200;
const MAX_PARTICIPANTS = 100;

/** Upper bound on any logged numeric measure (duration, weight, distance). */
const MAX_NUMERIC = 1_000_000;

/** The six persisted tables, in the port service's stable order. */
const TABLE_NAMES = [
  "activities",
  "planned",
  "goals",
  "weeklyGoals",
  "templates",
  "shared",
] as const;

/** Known sports accepted as activity/goal sports; custom sports pass as text. */
const KNOWN_SPORTS = new Set(["strength", "running", "football", "tennis"]);

/** Allowed run types for a running payload. */
const RUN_TYPES = new Set<RunType>(["base", "tempo", "interval"]);

/** Allowed session natures for a simple payload. */
const SESSION_NATURES = new Set<SessionNature>(["training", "match"]);

/** Allowed goal visibilities. */
const VISIBILITIES = new Set<Visibility>(["private", "shared"]);

/** Allowed goal statuses. */
const GOAL_STATUSES = new Set<GoalStatus>(["in_progress", "completed"]);

// Re-exported so callers can import the error alongside the validator.
export { ImportValidationError } from "./importErrors";

/** Fail validation with a path-prefixed message. */
function fail(path: string, detail: string): never {
  throw new ImportValidationError(`${path}: ${detail}`);
}

/** True when `value` is a non-null, non-array plain object. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Strip control characters and clamp length on a free-text field.
 *
 * Removes C0/C1 control characters and the Unicode line/paragraph separators
 * (keeping ordinary printable text), trims surrounding whitespace, and caps the
 * result at {@link MAX_TEXT_LENGTH}. A non-string input fails validation.
 */
export function sanitizeText(value: unknown, path: string): string {
  if (typeof value !== "string") {
    fail(path, "expected a string.");
  }
  // Remove C0 (0x00–0x1F), DEL + C1 (0x7F–0x9F), and line/para separators.
  // eslint-disable-next-line no-control-regex
  const stripped = value.replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, "");
  const trimmed = stripped.trim();
  if (trimmed.length > MAX_TEXT_LENGTH) {
    fail(path, `text exceeds the ${MAX_TEXT_LENGTH}-character limit.`);
  }
  return trimmed;
}

/** Sanitize an optional free-text field; `undefined`/absent stays absent. */
function sanitizeOptionalText(
  value: unknown,
  path: string,
): string | undefined {
  if (value === undefined) return undefined;
  return sanitizeText(value, path);
}

/** Validate a required non-empty string id. */
function requireId(value: unknown, path: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    fail(path, "every record must have a non-empty string `id`.");
  }
  return value;
}

/** Validate a required ISO date-ish string (non-empty). */
function requireDateString(value: unknown, path: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    fail(path, "expected a non-empty date string.");
  }
  return value;
}

/** Validate a finite number within `[min, max]`. */
function requireNumberInRange(
  value: unknown,
  path: string,
  min: number,
  max: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail(path, "expected a finite number.");
  }
  if (value < min || value > max) {
    fail(path, `must be between ${min} and ${max}.`);
  }
  return value;
}

/** Validate an integer within `[min, max]`. */
function requireIntInRange(
  value: unknown,
  path: string,
  min: number,
  max: number,
): number {
  const n = requireNumberInRange(value, path, min, max);
  if (!Number.isInteger(n)) {
    fail(path, "expected a whole number.");
  }
  return n;
}

/** Validate an optional RPE: `null`, absent, or an integer in 1–10. */
function requireRpe(value: unknown, path: string): number | null {
  if (value === null || value === undefined) return null;
  return requireIntInRange(value, path, 1, 10);
}

/** Validate the owner fields shared by every persisted record. */
function requireOwner(
  row: Record<string, unknown>,
  path: string,
): { id: string; userId: string; userName: string; createdAt: string } {
  return {
    id: requireId(row.id, `${path}.id`),
    userId: requireId(row.userId, `${path}.userId`),
    userName: sanitizeText(row.userName, `${path}.userName`),
    createdAt: requireDateString(row.createdAt, `${path}.createdAt`),
  };
}

/** Validate and sanitize a sport value (known or custom free text). */
function requireSport(value: unknown, path: string): string {
  const text = sanitizeText(value, path);
  if (text === "") {
    fail(path, "sport must not be empty.");
  }
  // Known sports pass through verbatim; custom sports are already sanitized.
  return KNOWN_SPORTS.has(text) ? text : text;
}

/** Validate a participant ref. */
function validateParticipant(value: unknown, path: string): UserRef {
  if (!isRecord(value)) {
    fail(path, "expected a participant object.");
  }
  return {
    userId: requireId(value.userId, `${path}.userId`),
    userName: sanitizeText(value.userName, `${path}.userName`),
  };
}

/** Validate a participant array with a length cap. */
function validateParticipants(value: unknown, path: string): UserRef[] {
  if (!Array.isArray(value)) {
    fail(path, "expected an array of participants.");
  }
  if (value.length > MAX_PARTICIPANTS) {
    fail(path, `too many participants (max ${MAX_PARTICIPANTS}).`);
  }
  return value.map((p, i) => validateParticipant(p, `${path}[${i}]`));
}

/** Validate one logged set. */
function validateSet(value: unknown, path: string): SetEntry {
  if (!isRecord(value)) {
    fail(path, "expected a set object.");
  }
  return {
    weightKg: requireNumberInRange(value.weightKg, `${path}.weightKg`, 0, MAX_NUMERIC),
    reps: requireIntInRange(value.reps, `${path}.reps`, 0, 10_000),
  };
}

/** Validate one logged exercise with its sets. */
function validateExerciseLog(value: unknown, path: string): ExerciseLog {
  if (!isRecord(value)) {
    fail(path, "expected an exercise object.");
  }
  if (!Array.isArray(value.sets)) {
    fail(`${path}.sets`, "expected an array of sets.");
  }
  if (value.sets.length > MAX_SETS_PER_EXERCISE) {
    fail(`${path}.sets`, `too many sets (max ${MAX_SETS_PER_EXERCISE}).`);
  }
  const exercise = sanitizeText(value.exercise, `${path}.exercise`);
  if (exercise === "") {
    fail(`${path}.exercise`, "exercise name must not be empty.");
  }
  return {
    exercise,
    sets: value.sets.map((s, i) => validateSet(s, `${path}.sets[${i}]`)),
  };
}

/** Validate a planned exercise (name + planned set/rep counts). */
function validatePlannedExercise(value: unknown, path: string): PlannedExercise {
  if (!isRecord(value)) {
    fail(path, "expected a planned-exercise object.");
  }
  const exercise = sanitizeText(value.exercise, `${path}.exercise`);
  if (exercise === "") {
    fail(`${path}.exercise`, "exercise name must not be empty.");
  }
  return {
    exercise,
    plannedSets: requireIntInRange(value.plannedSets, `${path}.plannedSets`, 0, 10_000),
    plannedReps: requireIntInRange(value.plannedReps, `${path}.plannedReps`, 0, 10_000),
  };
}

/** Validate a template exercise. */
function validateTemplateExercise(value: unknown, path: string): TemplateExercise {
  if (!isRecord(value)) {
    fail(path, "expected a template-exercise object.");
  }
  const exerciseName = sanitizeText(value.exerciseName, `${path}.exerciseName`);
  if (exerciseName === "") {
    fail(`${path}.exerciseName`, "exercise name must not be empty.");
  }
  const notes = sanitizeOptionalText(value.notes, `${path}.notes`);
  return {
    exerciseName,
    defaultSets: requireIntInRange(value.defaultSets, `${path}.defaultSets`, 0, 10_000),
    targetReps: requireIntInRange(value.targetReps, `${path}.targetReps`, 0, 10_000),
    ...(notes !== undefined ? { notes } : {}),
  };
}

/** Validate and sanitize an activity's discriminated payload. */
function validatePayload(value: unknown, path: string): ActivityPayload {
  if (!isRecord(value)) {
    fail(path, "expected a payload object.");
  }
  const kind = value.kind;
  switch (kind) {
    case "strength": {
      if (!Array.isArray(value.exercises)) {
        fail(`${path}.exercises`, "expected an array of exercises.");
      }
      if (value.exercises.length > MAX_EXERCISES_PER_RECORD) {
        fail(`${path}.exercises`, `too many exercises (max ${MAX_EXERCISES_PER_RECORD}).`);
      }
      return {
        kind: "strength",
        exercises: value.exercises.map((ex, i) =>
          validateExerciseLog(ex, `${path}.exercises[${i}]`),
        ),
      };
    }
    case "running": {
      if (!RUN_TYPES.has(value.runType as RunType)) {
        fail(`${path}.runType`, "must be one of base, tempo, interval.");
      }
      return {
        kind: "running",
        distanceKm: requireNumberInRange(value.distanceKm, `${path}.distanceKm`, 0, MAX_NUMERIC),
        durationSec: requireNumberInRange(value.durationSec, `${path}.durationSec`, 0, MAX_NUMERIC),
        runType: value.runType as RunType,
      };
    }
    case "simple": {
      if (!SESSION_NATURES.has(value.nature as SessionNature)) {
        fail(`${path}.nature`, "must be one of training, match.");
      }
      const note = sanitizeOptionalText(value.note, `${path}.note`);
      return {
        kind: "simple",
        nature: value.nature as SessionNature,
        ...(note !== undefined ? { note } : {}),
      };
    }
    default:
      fail(`${path}.kind`, "must be one of strength, running, simple.");
  }
}

/** Validate one activity record. */
function validateActivity(value: unknown, path: string): ActivityRecord {
  if (!isRecord(value)) {
    fail(path, "expected an activity object.");
  }
  const owner = requireOwner(value, path);
  const templateName = sanitizeOptionalText(value.templateName, `${path}.templateName`);
  return {
    ...owner,
    date: requireDateString(value.date, `${path}.date`),
    sport: requireSport(value.sport, `${path}.sport`),
    durationMin: requireNumberInRange(value.durationMin, `${path}.durationMin`, 0, MAX_NUMERIC),
    rpe: requireRpe(value.rpe, `${path}.rpe`),
    payload: validatePayload(value.payload, `${path}.payload`),
    ...(value.sourcePlannedId !== undefined
      ? { sourcePlannedId: requireId(value.sourcePlannedId, `${path}.sourcePlannedId`) }
      : {}),
    ...(value.templateId !== undefined
      ? { templateId: requireId(value.templateId, `${path}.templateId`) }
      : {}),
    ...(templateName !== undefined ? { templateName } : {}),
  };
}

/** Validate one planned-session record. */
function validatePlanned(value: unknown, path: string): PlannedSession {
  if (!isRecord(value)) {
    fail(path, "expected a planned-session object.");
  }
  const owner = requireOwner(value, path);
  const templateName = sanitizeOptionalText(value.templateName, `${path}.templateName`);

  let plannedExercises: PlannedExercise[] | undefined;
  if (value.plannedExercises !== undefined) {
    if (!Array.isArray(value.plannedExercises)) {
      fail(`${path}.plannedExercises`, "expected an array of planned exercises.");
    }
    if (value.plannedExercises.length > MAX_EXERCISES_PER_RECORD) {
      fail(`${path}.plannedExercises`, `too many exercises (max ${MAX_EXERCISES_PER_RECORD}).`);
    }
    plannedExercises = value.plannedExercises.map((ex, i) =>
      validatePlannedExercise(ex, `${path}.plannedExercises[${i}]`),
    );
  }

  return {
    ...owner,
    date: requireDateString(value.date, `${path}.date`),
    time: sanitizeText(value.time, `${path}.time`),
    sport: requireSport(value.sport, `${path}.sport`),
    participants: validateParticipants(value.participants, `${path}.participants`),
    ...(plannedExercises !== undefined ? { plannedExercises } : {}),
    ...(value.templateId !== undefined
      ? { templateId: requireId(value.templateId, `${path}.templateId`) }
      : {}),
    ...(templateName !== undefined ? { templateName } : {}),
  };
}

/** Validate one calendar-goal record. */
function validateGoal(value: unknown, path: string): CalendarGoal {
  if (!isRecord(value)) {
    fail(path, "expected a goal object.");
  }
  const owner = requireOwner(value, path);
  if (!VISIBILITIES.has(value.visibility as Visibility)) {
    fail(`${path}.visibility`, "must be one of private, shared.");
  }
  if (!GOAL_STATUSES.has(value.status as GoalStatus)) {
    fail(`${path}.status`, "must be one of in_progress, completed.");
  }
  return {
    ...owner,
    title: sanitizeText(value.title, `${path}.title`),
    description: sanitizeText(value.description, `${path}.description`),
    targetDate: requireDateString(value.targetDate, `${path}.targetDate`),
    sport: requireSport(value.sport, `${path}.sport`),
    visibility: value.visibility as Visibility,
    participants: validateParticipants(value.participants, `${path}.participants`),
    status: value.status as GoalStatus,
  };
}

/** Validate one weekly-goal record. */
function validateWeeklyGoal(value: unknown, path: string): WeeklyGoal {
  if (!isRecord(value)) {
    fail(path, "expected a weekly-goal object.");
  }
  const owner = requireOwner(value, path);
  if (!isRecord(value.targetsBySport)) {
    fail(`${path}.targetsBySport`, "expected an object of sport → count.");
  }
  const targetsBySport: Record<string, number> = {};
  for (const [sport, count] of Object.entries(value.targetsBySport)) {
    const sportKey = sanitizeText(sport, `${path}.targetsBySport (key)`);
    if (sportKey === "") {
      fail(`${path}.targetsBySport`, "sport key must not be empty.");
    }
    targetsBySport[sportKey] = requireIntInRange(
      count,
      `${path}.targetsBySport.${sportKey}`,
      0,
      10_000,
    );
  }
  return {
    ...owner,
    isoWeek: sanitizeText(value.isoWeek, `${path}.isoWeek`),
    targetsBySport,
  };
}

/** Validate one workout-template record. */
function validateTemplate(value: unknown, path: string): WorkoutTemplate {
  if (!isRecord(value)) {
    fail(path, "expected a template object.");
  }
  const owner = requireOwner(value, path);
  if (!Array.isArray(value.exercises)) {
    fail(`${path}.exercises`, "expected an array of exercises.");
  }
  if (value.exercises.length > MAX_EXERCISES_PER_RECORD) {
    fail(`${path}.exercises`, `too many exercises (max ${MAX_EXERCISES_PER_RECORD}).`);
  }
  const name = sanitizeText(value.name, `${path}.name`);
  if (name === "") {
    fail(`${path}.name`, "template name must not be empty.");
  }
  return {
    ...owner,
    name,
    exercises: value.exercises.map((ex, i) =>
      validateTemplateExercise(ex, `${path}.exercises[${i}]`),
    ),
    updatedAt: requireDateString(value.updatedAt, `${path}.updatedAt`),
  };
}

/** Validate one shared-workout-session record. */
function validateShared(value: unknown, path: string): SharedWorkoutSession {
  if (!isRecord(value)) {
    fail(path, "expected a shared-session object.");
  }
  const owner = requireOwner(value, path);
  if (!Array.isArray(value.exerciseList)) {
    fail(`${path}.exerciseList`, "expected an array of planned exercises.");
  }
  if (value.exerciseList.length > MAX_EXERCISES_PER_RECORD) {
    fail(`${path}.exerciseList`, `too many exercises (max ${MAX_EXERCISES_PER_RECORD}).`);
  }
  if (!Array.isArray(value.participantLogs)) {
    fail(`${path}.participantLogs`, "expected an array of participant logs.");
  }
  if (value.participantLogs.length > MAX_PARTICIPANTS) {
    fail(`${path}.participantLogs`, `too many participant logs (max ${MAX_PARTICIPANTS}).`);
  }
  return {
    ...owner,
    plannedId: requireId(value.plannedId, `${path}.plannedId`),
    exerciseList: value.exerciseList.map((ex, i) =>
      validatePlannedExercise(ex, `${path}.exerciseList[${i}]`),
    ),
    participantLogs: value.participantLogs.map((log, i) => {
      const logPath = `${path}.participantLogs[${i}]`;
      if (!isRecord(log)) {
        fail(logPath, "expected a participant-log object.");
      }
      if (!Array.isArray(log.exercises)) {
        fail(`${logPath}.exercises`, "expected an array of exercises.");
      }
      if (log.exercises.length > MAX_EXERCISES_PER_RECORD) {
        fail(`${logPath}.exercises`, `too many exercises (max ${MAX_EXERCISES_PER_RECORD}).`);
      }
      return {
        user: validateParticipant(log.user, `${logPath}.user`),
        exercises: log.exercises.map((ex, j) =>
          validateExerciseLog(ex, `${logPath}.exercises[${j}]`),
        ),
      };
    }),
  };
}

/** Per-table validator functions, keyed by table name. */
const TABLE_VALIDATORS = {
  activities: validateActivity,
  planned: validatePlanned,
  goals: validateGoal,
  weeklyGoals: validateWeeklyGoal,
  templates: validateTemplate,
  shared: validateShared,
} as const;

/**
 * Validate and sanitize a parsed import envelope, returning typed export data.
 *
 * Checks the envelope shape (`version`, `exportedAt`, the six table arrays),
 * then validates and sanitizes every record of every table. Performs no writes;
 * throws {@link ImportValidationError} on the first violation.
 *
 * @param parsed - The already-`JSON.parse`d import document.
 * @returns A fully-typed, sanitized {@link ExportData}.
 */
export function validateImportEnvelope(parsed: unknown): ExportData {
  if (!isRecord(parsed)) {
    fail("root", "import is not an export-envelope object.");
  }
  if (parsed.version !== SUPPORTED_EXPORT_VERSION) {
    fail(
      "version",
      `unsupported export version ${String(parsed.version)} (expected ${SUPPORTED_EXPORT_VERSION}).`,
    );
  }
  if (typeof parsed.exportedAt !== "string" || parsed.exportedAt.trim() === "") {
    fail("exportedAt", "missing or invalid timestamp.");
  }
  if (!isRecord(parsed.data)) {
    fail("data", "missing or invalid data section.");
  }

  const data = parsed.data;
  const result: Partial<ExportData> = {};

  for (const name of TABLE_NAMES) {
    const table = data[name];
    if (!Array.isArray(table)) {
      fail(`data.${name}`, "expected an array.");
    }
    if (table.length > MAX_ROWS_PER_TABLE) {
      fail(`data.${name}`, `too many rows (max ${MAX_ROWS_PER_TABLE}).`);
    }
    const validate = TABLE_VALIDATORS[name];
    // Each branch is typed by its own validator; the assembled object below
    // is the fully-typed ExportData.
    (result as Record<string, unknown[]>)[name] = table.map((row, i) =>
      validate(row, `data.${name}[${i}]`),
    );
  }

  return result as ExportData;
}

/**
 * Parse, size-check, validate, and sanitize raw import text.
 *
 * This is the single entry point the port service calls before restoring a
 * backup. It rejects oversized input before parsing, rejects non-JSON text, and
 * then runs the full schema validation. On success it returns typed, sanitized
 * {@link ExportData}; on any failure it throws {@link ImportValidationError}.
 *
 * @param text - The raw import document text.
 * @returns The validated, sanitized export data.
 */
export function parseAndValidateImport(text: string): ExportData {
  if (typeof text !== "string") {
    fail("root", "import text must be a string.");
  }
  if (text.length > MAX_IMPORT_BYTES) {
    fail(
      "root",
      `import exceeds the maximum size of ${MAX_IMPORT_BYTES} bytes.`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (cause) {
    fail("root", `not valid JSON: ${cause instanceof Error ? cause.message : String(cause)}`);
  }

  return validateImportEnvelope(parsed);
}
