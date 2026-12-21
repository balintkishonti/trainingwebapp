import type { Owned, UserRef } from "../domain/types";
import type { IdentityProvider } from "./contracts";

/**
 * Creation input for any owned record: the full record minus the
 * owner-stamped {@link Owned} fields, with the owner (`userId`/`userName`)
 * re-added as optional so callers may supply it explicitly.
 */
export type CreationInput<T extends Owned> = Omit<T, keyof Owned> & Partial<UserRef>;

/** True when both owner fields are present and non-empty on an input. */
function hasExplicitOwner(input: Partial<UserRef>): input is UserRef {
  return (
    typeof input.userId === "string" &&
    input.userId.length > 0 &&
    typeof input.userName === "string" &&
    input.userName.length > 0
  );
}

/**
 * Shared ownership-stamping base factory. Every repository routes creation
 * through this helper so Requirements 2.1–2.3 are enforced in one place:
 *
 * - 2.1/2.2: stamps `userId`/`userName` from the input owner when supplied,
 *   otherwise from `identity.current()` (the local default is `local-user`).
 * - 2.3: assigns a fresh unique `id` via `crypto.randomUUID()`.
 *
 * Also stamps `createdAt` with the current time as an ISO timestamp.
 *
 * Generic over the concrete record type `T` so a single implementation serves
 * activities, planned sessions, goals, and every other owned record.
 */
export function stampOwned<T extends Owned>(
  input: CreationInput<T>,
  identity: IdentityProvider,
): T {
  const owner: UserRef = hasExplicitOwner(input)
    ? { userId: input.userId, userName: input.userName }
    : identity.current();

  return {
    ...(input as object),
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    userId: owner.userId,
    userName: owner.userName,
  } as T;
}
