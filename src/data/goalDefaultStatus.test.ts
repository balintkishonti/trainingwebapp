/**
 * Property 18: Goal default status.
 *
 * For all goal creation inputs lacking a status, the created goal has status
 * `in_progress` (In Progress).
 *
 * The default is enforced in the data layer, not the UI: every goal `create`
 * routes through the repository, which stamps `status: "in_progress"` when the
 * caller omits it (Requirement 7.2). We verify this against both repository
 * implementations of {@link IGoalRepository} — the real Dexie-backed one (over
 * `fake-indexeddb`) and the in-memory one used in conformance/component tests —
 * so the invariant holds for every substitutable implementation.
 *
 * **Validates: Requirements 7.2**
 */

import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fc from "fast-check";

import { TrainingLogDB } from "./db";
import { DexieGoalRepository } from "./repositories";
import { LocalIdentityProvider } from "./identity";
import { InMemoryGoalRepository } from "../test/inMemoryRepositories";
import type { IGoalRepository, NewCalendarGoal } from "./contracts";

/** Run with at least the design-mandated 100 iterations. */
const RUNS = { numRuns: 100 } as const;

/**
 * Arbitrary {@link NewCalendarGoal} creation inputs that deliberately OMIT the
 * `status` field, so that each generated input exercises the data layer's
 * defaulting path. All other required creation fields are present.
 */
const goalInputWithoutStatusArb: fc.Arbitrary<NewCalendarGoal> = fc.record({
  title: fc.string({ maxLength: 30 }),
  description: fc.string({ maxLength: 50 }),
  targetDate: fc
    .date({
      min: new Date("2000-01-01T00:00:00.000Z"),
      max: new Date("2100-12-31T00:00:00.000Z"),
    })
    .map((d) => d.toISOString().slice(0, 10)),
  sport: fc.constantFrom("strength", "running", "football", "tennis", "custom-sport"),
  visibility: fc.constantFrom("private" as const, "shared" as const),
  participants: fc.constant([]),
});

/** The shared property, run against any {@link IGoalRepository} implementation. */
function assertDefaultsToInProgress(makeRepo: () => IGoalRepository): Promise<void> {
  return fc.assert(
    fc.asyncProperty(goalInputWithoutStatusArb, async (input) => {
      // Guard: the generated input must not carry a status at all.
      expect("status" in input).toBe(false);

      const created = await makeRepo().create(input);
      expect(created.status).toBe("in_progress");
    }),
    RUNS,
  );
}

describe("Property 18: goal default status", () => {
  describe("DexieGoalRepository (fake-indexeddb)", () => {
    let db: TrainingLogDB;
    let goals: DexieGoalRepository;

    beforeEach(async () => {
      db = new TrainingLogDB();
      await db.open();
      goals = new DexieGoalRepository(new LocalIdentityProvider(), db);
    });

    afterEach(async () => {
      db.close();
      await db.delete();
    });

    it("defaults an omitted status to in_progress on creation", async () => {
      await assertDefaultsToInProgress(() => goals);
    });
  });

  describe("InMemoryGoalRepository", () => {
    it("defaults an omitted status to in_progress on creation", async () => {
      const goals = new InMemoryGoalRepository(new LocalIdentityProvider());
      await assertDefaultsToInProgress(() => goals);
    });
  });
});
