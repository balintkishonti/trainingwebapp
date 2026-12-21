/**
 * Property 17: Id uniqueness.
 *
 * For all batches of created records, every generated `id` is distinct.
 *
 * Exercises the shared base factory `stampOwned` (src/data/ownership.ts),
 * which assigns `id` via `crypto.randomUUID()`. Each repository routes creation
 * through this helper, so verifying it here covers id uniqueness for every
 * owned record type.
 *
 * **Validates: Requirements 2.3**
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";

import { stampOwned, type CreationInput } from "./ownership";
import { LocalIdentityProvider } from "./identity";
import type { IdentityProvider } from "./contracts";
import type { CalendarGoal } from "../domain/types";

/** Run with at least the design-mandated 100 iterations. */
const RUNS = { numRuns: 100 } as const;

const identity: IdentityProvider = new LocalIdentityProvider();

/**
 * A concrete creation input for an owned record. We use a `CalendarGoal`
 * creation input (the owner-stamped fields removed, owner optional) as a
 * representative payload; the factory is generic and treats every record the
 * same way for id assignment.
 */
const creationInputArb: fc.Arbitrary<CreationInput<CalendarGoal>> = fc.record({
  title: fc.string({ maxLength: 20 }),
  description: fc.string({ maxLength: 20 }),
  targetDate: fc.date({
    min: new Date("2000-01-01T00:00:00.000Z"),
    max: new Date("2100-12-31T00:00:00.000Z"),
  }).map((d) => d.toISOString().slice(0, 10)),
  sport: fc.constantFrom("strength", "running", "football", "tennis"),
  visibility: fc.constantFrom("private", "shared"),
  participants: fc.constant([]),
  status: fc.constantFrom("in_progress", "completed"),
});

describe("Property 17: id uniqueness", () => {
  it("assigns a distinct id to every record in a batch", () => {
    fc.assert(
      fc.property(
        // Batch of N creation inputs, N varying across 1..100.
        fc.array(creationInputArb, { minLength: 1, maxLength: 100 }),
        (batch) => {
          const ids = batch.map((input) => stampOwned<CalendarGoal>(input, identity).id);

          // Every id is a non-empty string.
          for (const id of ids) {
            expect(typeof id).toBe("string");
            expect(id.length).toBeGreaterThan(0);
          }

          // No collisions: distinct id count equals the batch size.
          expect(new Set(ids).size).toBe(batch.length);
        },
      ),
      RUNS,
    );
  });
});
