/**
 * Property 21: Export/import round trip.
 *
 * For all in-memory stores, importing the JSON produced by exporting that store
 * yields a store equal to the original (record-for-record).
 *
 * Exercises {@link DexiePortService.exportJson} and
 * {@link DexiePortService.importJson} (src/data/portService.ts, task 14.1)
 * against a real (faked) IndexedDB via `fake-indexeddb`. Each iteration seeds a
 * fresh {@link TrainingLogDB} with arbitrary valid records across all six
 * tables, exports to JSON, clears the store, imports the exported text, and
 * asserts every table's contents match the originals keyed by `id`.
 *
 * **Validates: Requirements 15.1, 15.2**
 */

import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fc from "fast-check";

import { TrainingLogDB } from "./db";
import { DexiePortService } from "./portService";
import type {
  ActivityRecord,
  CalendarGoal,
  ExerciseLog,
  PlannedExercise,
  PlannedSession,
  SetEntry,
  SharedWorkoutSession,
  UserRef,
  WeeklyGoal,
  WorkoutTemplate,
} from "../domain/types";

/** Run with at least the design-mandated 100 iterations. */
const RUNS = { numRuns: 100 } as const;

// --- Generators -------------------------------------------------------------
//
// These build full persisted records (including the owner-stamped `Owned`
// fields) so they can be written straight into Dexie. The round-trip property
// is about faithful serialization of whatever is stored, so records need only
// be structurally valid, not semantically typical.

/** Finite, non-NaN double in a sensible training range. */
const finite = (min: number, max: number): fc.Arbitrary<number> =>
  fc.double({ min, max, noNaN: true, noDefaultInfinity: true });

/**
 * A "clean" free-text string: printable, trimmed, and free of the control
 * characters the import sanitizer strips. The import path deliberately
 * normalizes free text, so the round-trip identity property only holds for
 * already-sanitized text — exactly the text a real export of a sanitized store
 * contains. Using raw `fc.string()` here would (correctly) be altered by the
 * sanitizer and break byte-for-byte equality.
 */
const cleanText = (min: number, max: number): fc.Arbitrary<string> =>
  fc
    .string({ minLength: min, maxLength: max })
    // Drop control chars / separators the sanitizer removes, then trim.
    // eslint-disable-next-line no-control-regex
    .map((s) => s.replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, "").trim())
    .filter((s) => s.length >= min);

/** ISO date key (YYYY-MM-DD) within a bounded window. */
const isoDateArb: fc.Arbitrary<string> = fc
  .date({
    min: new Date("2000-01-01T00:00:00.000Z"),
    max: new Date("2100-12-31T00:00:00.000Z"),
  })
  .map((d) => d.toISOString().slice(0, 10));

/** ISO timestamp within a bounded window. */
const isoTimestampArb: fc.Arbitrary<string> = fc
  .date({
    min: new Date("2000-01-01T00:00:00.000Z"),
    max: new Date("2100-12-31T00:00:00.000Z"),
  })
  .map((d) => d.toISOString());

const userRefArb: fc.Arbitrary<UserRef> = fc.record({
  userId: cleanText(1, 8),
  userName: cleanText(1, 12),
});

const sportArb: fc.Arbitrary<string> = fc.constantFrom(
  "strength",
  "running",
  "football",
  "tennis",
  "swimming",
);

const setEntryArb: fc.Arbitrary<SetEntry> = fc.record({
  weightKg: finite(0, 500),
  reps: fc.integer({ min: 0, max: 50 }),
});

const exerciseLogArb: fc.Arbitrary<ExerciseLog> = fc.record({
  exercise: cleanText(1, 16),
  sets: fc.array(setEntryArb, { maxLength: 5 }),
});

const plannedExerciseArb: fc.Arbitrary<PlannedExercise> = fc.record({
  exercise: cleanText(1, 16),
  plannedSets: fc.integer({ min: 1, max: 10 }),
  plannedReps: fc.integer({ min: 1, max: 20 }),
});

/** A non-empty id, since every table keys on `id`. */
const idArb: fc.Arbitrary<string> = fc.uuid();

/** Owner-stamped base fields shared by every persisted record. */
const ownedArb = fc.record({
  id: idArb,
  createdAt: isoTimestampArb,
  userId: cleanText(1, 8),
  userName: cleanText(1, 12),
});

const activityArb: fc.Arbitrary<ActivityRecord> = fc
  .tuple(
    ownedArb,
    fc.record({
      date: isoDateArb,
      sport: sportArb,
      durationMin: finite(0, 600),
      rpe: fc.option(fc.integer({ min: 1, max: 10 }), { nil: null }),
      payload: fc.oneof(
        fc.record({
          kind: fc.constant("strength" as const),
          exercises: fc.array(exerciseLogArb, { maxLength: 5 }),
        }),
        fc.record({
          kind: fc.constant("running" as const),
          distanceKm: finite(0, 100),
          durationSec: fc.integer({ min: 0, max: 36_000 }),
          runType: fc.constantFrom("base" as const, "tempo" as const, "interval" as const),
        }),
        fc.record({
          kind: fc.constant("simple" as const),
          nature: fc.constantFrom("training" as const, "match" as const),
          note: fc.option(cleanText(1, 40), { nil: undefined }),
        }),
      ),
      sourcePlannedId: fc.option(idArb, { nil: undefined }),
    }),
  )
  .map(([owned, body]) => ({ ...owned, ...body }));

const plannedArb: fc.Arbitrary<PlannedSession> = fc
  .tuple(
    ownedArb,
    fc.record({
      date: isoDateArb,
      time: fc.constantFrom("06:00", "07:30", "12:00", "18:00", "20:15"),
      sport: sportArb,
      participants: fc.array(userRefArb, { maxLength: 4 }),
      plannedExercises: fc.option(fc.array(plannedExerciseArb, { maxLength: 5 }), {
        nil: undefined,
      }),
    }),
  )
  .map(([owned, body]) => ({ ...owned, ...body }));

const goalArb: fc.Arbitrary<CalendarGoal> = fc
  .tuple(
    ownedArb,
    fc.record({
      title: cleanText(0, 30),
      description: cleanText(0, 60),
      targetDate: isoDateArb,
      sport: sportArb,
      visibility: fc.constantFrom("private" as const, "shared" as const),
      participants: fc.array(userRefArb, { maxLength: 4 }),
      status: fc.constantFrom("in_progress" as const, "completed" as const),
    }),
  )
  .map(([owned, body]) => ({ ...owned, ...body }));

const weeklyGoalArb: fc.Arbitrary<WeeklyGoal> = fc
  .tuple(
    ownedArb,
    fc.record({
      isoWeek: fc
        .tuple(fc.integer({ min: 2000, max: 2100 }), fc.integer({ min: 1, max: 53 }))
        .map(([y, w]) => `${y}-W${String(w).padStart(2, "0")}`),
      targetsBySport: fc.dictionary(sportArb, fc.integer({ min: 0, max: 14 }), {
        maxKeys: 5,
      }),
    }),
  )
  .map(([owned, body]) => ({ ...owned, ...body }));

const templateExerciseArb = fc.record({
  exerciseName: cleanText(1, 16),
  defaultSets: fc.integer({ min: 1, max: 8 }),
  targetReps: fc.integer({ min: 1, max: 20 }),
  notes: fc.option(cleanText(1, 24), { nil: undefined }),
});

const templateArb: fc.Arbitrary<WorkoutTemplate> = fc
  .tuple(
    ownedArb,
    fc.record({
      name: cleanText(1, 24),
      exercises: fc.array(templateExerciseArb, { maxLength: 8 }),
      updatedAt: isoTimestampArb,
    }),
  )
  .map(([owned, body]) => ({ ...owned, ...body }));

const sharedArb: fc.Arbitrary<SharedWorkoutSession> = fc
  .tuple(
    ownedArb,
    fc.record({
      plannedId: idArb,
      exerciseList: fc.array(plannedExerciseArb, { maxLength: 5 }),
      participantLogs: fc.array(
        fc.record({
          user: userRefArb,
          exercises: fc.array(exerciseLogArb, { maxLength: 4 }),
        }),
        { maxLength: 4 },
      ),
    }),
  )
  .map(([owned, body]) => ({ ...owned, ...body }));

/** Deduplicate a record array by `id`, keeping the last occurrence. */
function uniqueById<T extends { id: string }>(rows: T[]): T[] {
  const byId = new Map<string, T>();
  for (const row of rows) byId.set(row.id, row);
  return [...byId.values()];
}

/** A whole store: arbitrary records across all six tables, id-unique per table. */
interface StoreData {
  activities: ActivityRecord[];
  planned: PlannedSession[];
  goals: CalendarGoal[];
  weeklyGoals: WeeklyGoal[];
  templates: WorkoutTemplate[];
  shared: SharedWorkoutSession[];
}

const storeArb: fc.Arbitrary<StoreData> = fc
  .record({
    activities: fc.array(activityArb, { maxLength: 8 }),
    planned: fc.array(plannedArb, { maxLength: 6 }),
    goals: fc.array(goalArb, { maxLength: 6 }),
    weeklyGoals: fc.array(weeklyGoalArb, { maxLength: 4 }),
    templates: fc.array(templateArb, { maxLength: 4 }),
    shared: fc.array(sharedArb, { maxLength: 4 }),
  })
  .map((store) => ({
    activities: uniqueById(store.activities),
    planned: uniqueById(store.planned),
    goals: uniqueById(store.goals),
    weeklyGoals: uniqueById(store.weeklyGoals),
    templates: uniqueById(store.templates),
    shared: uniqueById(store.shared),
  }));

// --- Helpers ----------------------------------------------------------------

/** Index a record array by id for order-independent, record-for-record comparison. */
function indexById<T extends { id: string }>(rows: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const row of rows) out[row.id] = row;
  return out;
}

async function readStore(db: TrainingLogDB): Promise<StoreData> {
  const [activities, planned, goals, weeklyGoals, templates, shared] = await Promise.all([
    db.activities.toArray(),
    db.planned.toArray(),
    db.goals.toArray(),
    db.weeklyGoals.toArray(),
    db.templates.toArray(),
    db.shared.toArray(),
  ]);
  return { activities, planned, goals, weeklyGoals, templates, shared };
}

// --- Property ---------------------------------------------------------------

describe("Property 21: export/import round trip", () => {
  let db: TrainingLogDB;
  let port: DexiePortService;

  beforeEach(async () => {
    db = new TrainingLogDB();
    await db.open();
    port = new DexiePortService(db);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it("re-importing an export yields a store equal to the original, record-for-record", async () => {
    await fc.assert(
      fc.asyncProperty(storeArb, async (store) => {
        // Start each iteration from a clean store.
        await db.transaction(
          "rw",
          [db.activities, db.planned, db.goals, db.weeklyGoals, db.templates, db.shared],
          async () => {
            await Promise.all([
              db.activities.clear(),
              db.planned.clear(),
              db.goals.clear(),
              db.weeklyGoals.clear(),
              db.templates.clear(),
              db.shared.clear(),
            ]);
            await Promise.all([
              db.activities.bulkPut(store.activities),
              db.planned.bulkPut(store.planned),
              db.goals.bulkPut(store.goals),
              db.weeklyGoals.bulkPut(store.weeklyGoals),
              db.templates.bulkPut(store.templates),
              db.shared.bulkPut(store.shared),
            ]);
          },
        );

        // Capture the exact stored state (the oracle for the round trip).
        const original = await readStore(db);

        // Export, wipe, then import the exported text.
        const json = await port.exportJson();
        await db.transaction(
          "rw",
          [db.activities, db.planned, db.goals, db.weeklyGoals, db.templates, db.shared],
          async () => {
            await Promise.all([
              db.activities.clear(),
              db.planned.clear(),
              db.goals.clear(),
              db.weeklyGoals.clear(),
              db.templates.clear(),
              db.shared.clear(),
            ]);
          },
        );
        await port.importJson(json);

        // The restored store must equal the original, table by table, keyed by id.
        const restored = await readStore(db);
        expect(indexById(restored.activities)).toEqual(indexById(original.activities));
        expect(indexById(restored.planned)).toEqual(indexById(original.planned));
        expect(indexById(restored.goals)).toEqual(indexById(original.goals));
        expect(indexById(restored.weeklyGoals)).toEqual(indexById(original.weeklyGoals));
        expect(indexById(restored.templates)).toEqual(indexById(original.templates));
        expect(indexById(restored.shared)).toEqual(indexById(original.shared));
      }),
      RUNS,
    );
  });
});
