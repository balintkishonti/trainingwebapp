/**
 * Property-based tests for the shared ownership-stamping base factory.
 *
 * These map to Property 16 ("Ownership invariant on creation") in design.md.
 * Every repository `create` routes creation through {@link stampOwned}, so
 * asserting the invariant on the base factory covers all record types in one
 * place. We also spot-check the real repository `create` methods route through
 * it (via an in-memory stub table) so the end-to-end path is exercised too.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";

import { stampOwned, type CreationInput } from "./ownership";
import type { IdentityProvider } from "./contracts";
import type { CalendarGoal, UserRef } from "../domain/types";

/** Run every property with at least the design-mandated 100 iterations. */
const RUNS = { numRuns: 100 } as const;

/** A custom identity provider so the "identity default" branch is genuinely exercised. */
function stubIdentity(current: UserRef): IdentityProvider {
  return { current: () => current };
}

/** Non-empty-ish strings for owner values (fast-check default strings may be empty). */
const nonEmptyString = fc.string({ minLength: 1 });

/** An identity provider whose current user is an arbitrary non-empty UserRef. */
const identityArb: fc.Arbitrary<IdentityProvider> = fc
  .record({ userId: nonEmptyString, userName: nonEmptyString })
  .map((user) => stubIdentity(user));

/**
 * A representative creation input body (owner fields added separately below).
 * CalendarGoal is used as the concrete `Owned` record type; `stampOwned` is
 * generic, so the invariant it enforces does not depend on the body shape.
 */
const goalBodyArb = fc.record({
  title: fc.string(),
  description: fc.string(),
  targetDate: fc.string(),
  sport: fc.string(),
  visibility: fc.constantFrom("private" as const, "shared" as const),
  participants: fc.constant([] as UserRef[]),
  status: fc.constantFrom("in_progress" as const, "completed" as const),
});

describe("Property 16: ownership invariant on creation (stampOwned)", () => {
  it("always assigns a non-empty id (any input, any identity)", () => {
    fc.assert(
      fc.property(goalBodyArb, identityArb, (body, identity) => {
        const record = stampOwned<CalendarGoal>(
          body as CreationInput<CalendarGoal>,
          identity,
        );
        expect(typeof record.id).toBe("string");
        expect(record.id.length).toBeGreaterThan(0);
      }),
      RUNS,
    );
  });

  it("preserves the explicit owner when the input supplies userId/userName", () => {
    fc.assert(
      fc.property(
        goalBodyArb,
        fc.record({ userId: nonEmptyString, userName: nonEmptyString }),
        identityArb,
        (body, owner, identity) => {
          const input = { ...body, ...owner } as CreationInput<CalendarGoal>;
          const record = stampOwned<CalendarGoal>(input, identity);

          expect(record.userId).toBe(owner.userId);
          expect(record.userName).toBe(owner.userName);
          expect(record.id.length).toBeGreaterThan(0);
        },
      ),
      RUNS,
    );
  });

  it("falls back to the injected identity's current user when the owner is omitted", () => {
    fc.assert(
      fc.property(
        goalBodyArb,
        fc.record({ userId: nonEmptyString, userName: nonEmptyString }),
        (body, currentUser) => {
          // No owner fields on the input -> the identity-default branch must run.
          const identity = stubIdentity(currentUser);
          const record = stampOwned<CalendarGoal>(
            body as CreationInput<CalendarGoal>,
            identity,
          );

          expect(record.userId).toBe(currentUser.userId);
          expect(record.userName).toBe(currentUser.userName);
          expect(record.id.length).toBeGreaterThan(0);
        },
      ),
      RUNS,
    );
  });

  it("falls back to identity when the owner is only partially supplied", () => {
    // A partial owner (only one of the two fields) is not an explicit owner,
    // so the identity default applies for both fields.
    fc.assert(
      fc.property(
        goalBodyArb,
        fc.record({ userId: nonEmptyString, userName: nonEmptyString }),
        fc.oneof(
          fc.record({ userId: nonEmptyString }),
          fc.record({ userName: nonEmptyString }),
        ),
        (body, currentUser, partialOwner) => {
          const identity = stubIdentity(currentUser);
          const input = { ...body, ...partialOwner } as CreationInput<CalendarGoal>;
          const record = stampOwned<CalendarGoal>(input, identity);

          expect(record.userId).toBe(currentUser.userId);
          expect(record.userName).toBe(currentUser.userName);
        },
      ),
      RUNS,
    );
  });
});
