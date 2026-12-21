/**
 * Property 22: Malformed import is rejected and non-destructive.
 *
 * For all inputs that are NOT a valid export envelope, {@link DexiePortService.importJson}
 * rejects with a format error ({@link ImportFormatError}) and leaves the existing
 * stored records byte-for-byte unchanged — no clears, no partial writes.
 *
 * The validation runs before any Dexie transaction opens, so a malformed
 * document can never mutate the store (design.md "Error Handling",
 * Requirement 15.4).
 *
 * Uses a fresh {@link TrainingLogDB} backed by `fake-indexeddb` per iteration
 * batch: the store is seeded with known records once, then every generated
 * malformed input is checked against the same seeded snapshot. Matches the
 * fake-indexeddb setup/teardown convention of the repository integration tests.
 *
 * **Validates: Requirements 15.4**
 */

import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fc from "fast-check";

import { TrainingLogDB } from "./db";
import { DexiePortService, ImportFormatError, EXPORT_VERSION } from "./portService";
import type {
  ActivityRecord,
  CalendarGoal,
  PlannedSession,
  SharedWorkoutSession,
  WeeklyGoal,
  WorkoutTemplate,
} from "../domain/types";

/** Run with at least the design-mandated 100 iterations. */
const RUNS = { numRuns: 200 } as const;

/** The six persisted tables, in the order the port service uses. */
const TABLE_NAMES = [
  "activities",
  "planned",
  "goals",
  "weeklyGoals",
  "templates",
  "shared",
] as const;

/** A known, non-trivial set of seed records so "unchanged" is meaningful. */
function seedRecords(): {
  activities: ActivityRecord[];
  planned: PlannedSession[];
  goals: CalendarGoal[];
  weeklyGoals: WeeklyGoal[];
  templates: WorkoutTemplate[];
  shared: SharedWorkoutSession[];
} {
  const owner = { userId: "local-user", userName: "Local User" };
  const createdAt = "2026-03-01T00:00:00.000Z";
  return {
    activities: [
      {
        id: "act-1",
        ...owner,
        createdAt,
        date: "2026-03-10",
        sport: "running",
        durationMin: 30,
        rpe: 6,
        payload: { kind: "running", distanceKm: 6, durationSec: 1800, runType: "base" },
      },
      {
        id: "act-2",
        ...owner,
        createdAt,
        date: "2026-03-12",
        sport: "strength",
        durationMin: 45,
        rpe: 8,
        payload: {
          kind: "strength",
          exercises: [{ exercise: "Squat", sets: [{ weightKg: 100, reps: 5 }] }],
        },
      },
    ],
    planned: [
      {
        id: "pln-1",
        ...owner,
        createdAt,
        date: "2026-03-14",
        time: "18:00",
        sport: "strength",
        participants: [],
      },
    ],
    goals: [
      {
        id: "goal-1",
        ...owner,
        createdAt,
        title: "Run a 10k",
        description: "Finish a 10k race",
        targetDate: "2026-06-01",
        sport: "running",
        visibility: "private",
        participants: [],
        status: "in_progress",
      },
    ],
    weeklyGoals: [
      {
        id: "wg-1",
        ...owner,
        createdAt,
        isoWeek: "2026-W11",
        targetsBySport: { strength: 2, running: 3, football: 0, tennis: 0 },
      },
    ],
    templates: [
      {
        id: "tpl-1",
        ...owner,
        createdAt,
        name: "Lower body",
        exercises: [
          { exerciseName: "Squat", defaultSets: 4, targetReps: 6 },
          { exerciseName: "Deadlift", defaultSets: 3, targetReps: 5 },
        ],
        updatedAt: createdAt,
      },
    ],
    shared: [],
  };
}

/** Read every table into a plain structural snapshot for equality comparison. */
async function snapshot(db: TrainingLogDB): Promise<Record<string, unknown[]>> {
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

/**
 * Generators for inputs that CANNOT be a valid export envelope.
 *
 * Each branch is constructed so it is impossible to accidentally produce the
 * `{ version: EXPORT_VERSION, exportedAt: string, data: { <6 arrays of {id:string}> } }`
 * shape that `validateEnvelope` accepts; no filtering is needed.
 */

/** A JSON-serializable value that is not a plain object (string/number/bool/null/array). */
const nonObjectJsonValue: fc.Arbitrary<unknown> = fc.oneof(
  fc.string(),
  fc.integer(),
  fc.double({ noNaN: true, noDefaultInfinity: true }),
  fc.boolean(),
  fc.constant(null),
  fc.array(fc.jsonValue(), { maxLength: 4 }),
);

/** 1. Text that does not parse as JSON at all. */
const notJsonArb: fc.Arbitrary<string> = fc
  .string()
  .filter((s) => {
    try {
      JSON.parse(s);
      return false;
    } catch {
      return true;
    }
  });

/** 2. Valid JSON whose top-level value is not an object. */
const nonObjectEnvelopeArb: fc.Arbitrary<string> = nonObjectJsonValue.map((v) =>
  JSON.stringify(v),
);

/** A version value that is never the accepted EXPORT_VERSION. */
const wrongVersionArb: fc.Arbitrary<unknown> = fc.oneof(
  fc.integer().filter((n) => n !== EXPORT_VERSION),
  fc.string(),
  fc.constant(null),
  fc.constant(undefined),
  fc.boolean(),
);

/** A well-typed `data` section (so only the version is wrong in branch 3). */
const validDataSection = {
  activities: [],
  planned: [],
  goals: [],
  weeklyGoals: [],
  templates: [],
  shared: [],
};

/** 3. Object with a wrong/missing version. */
const wrongVersionEnvelopeArb: fc.Arbitrary<string> = wrongVersionArb.map((version) =>
  JSON.stringify({ version, exportedAt: "2026-03-01T00:00:00.000Z", data: validDataSection }),
);

/** 4. Correct version but `exportedAt` missing or not a string. */
const badExportedAtArb: fc.Arbitrary<string> = fc
  .oneof(fc.integer(), fc.constant(null), fc.boolean(), fc.constant(undefined))
  .map((exportedAt) =>
    JSON.stringify({ version: EXPORT_VERSION, exportedAt, data: validDataSection }),
  );

/** 5. Correct version/exportedAt but `data` missing or not an object. */
const badDataSectionArb: fc.Arbitrary<string> = nonObjectJsonValue.map((data) =>
  JSON.stringify({ version: EXPORT_VERSION, exportedAt: "2026-03-01T00:00:00.000Z", data }),
);

/** 6. Well-formed envelope except one named table is not an array. */
const nonArrayTableEnvelopeArb: fc.Arbitrary<string> = fc
  .record({
    table: fc.constantFrom(...TABLE_NAMES),
    value: fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null), fc.object()),
  })
  .map(({ table, value }) =>
    JSON.stringify({
      version: EXPORT_VERSION,
      exportedAt: "2026-03-01T00:00:00.000Z",
      data: { ...validDataSection, [table]: value },
    }),
  );

/** 7. Well-formed envelope but one table array contains a row without a string `id`. */
const badRowEnvelopeArb: fc.Arbitrary<string> = fc
  .record({
    table: fc.constantFrom(...TABLE_NAMES),
    // A "row" that is not a plain object with a string `id`.
    row: fc.oneof(
      fc.string(),
      fc.integer(),
      fc.constant(null),
      fc.array(fc.jsonValue(), { maxLength: 2 }),
      // Object missing `id`, or with a non-string `id`.
      fc.record({ notId: fc.string() }),
      fc.record({ id: fc.oneof(fc.integer(), fc.constant(null), fc.boolean()) }),
    ),
  })
  .map(({ table, row }) =>
    JSON.stringify({
      version: EXPORT_VERSION,
      exportedAt: "2026-03-01T00:00:00.000Z",
      data: { ...validDataSection, [table]: [row] },
    }),
  );

/** The union of all malformed-input generators. */
const malformedInputArb: fc.Arbitrary<string> = fc.oneof(
  notJsonArb,
  nonObjectEnvelopeArb,
  wrongVersionEnvelopeArb,
  badExportedAtArb,
  badDataSectionArb,
  nonArrayTableEnvelopeArb,
  badRowEnvelopeArb,
);

describe("Property 22: malformed import is rejected and non-destructive", () => {
  let db: TrainingLogDB;
  let port: DexiePortService;
  let seeded: Record<string, unknown[]>;

  beforeEach(async () => {
    // Fresh fake-indexeddb-backed database per test so state never leaks.
    db = new TrainingLogDB();
    await db.open();
    port = new DexiePortService(db);

    // Seed known records across every table.
    const records = seedRecords();
    await Promise.all([
      db.activities.bulkPut(records.activities),
      db.planned.bulkPut(records.planned),
      db.goals.bulkPut(records.goals),
      db.weeklyGoals.bulkPut(records.weeklyGoals),
      db.templates.bulkPut(records.templates),
      db.shared.bulkPut(records.shared),
    ]);

    // Snapshot the seeded store as the baseline every iteration must preserve.
    seeded = await snapshot(db);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it("rejects every malformed input with an ImportFormatError and leaves the store unchanged", async () => {
    await fc.assert(
      fc.asyncProperty(malformedInputArb, async (text) => {
        // importJson must reject, and specifically with the typed format error.
        let threw: unknown;
        try {
          await port.importJson(text);
        } catch (err) {
          threw = err;
        }
        expect(threw, `expected rejection for input: ${text}`).toBeInstanceOf(ImportFormatError);

        // The store must be byte-for-byte identical to the seeded baseline:
        // no clears and no partial writes occurred.
        const after = await snapshot(db);
        expect(after).toEqual(seeded);
      }),
      RUNS,
    );
  });
});
