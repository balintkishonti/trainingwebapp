import type { UserRef } from "../domain/types";
import type { IdentityProvider } from "./contracts";

/** Owner assigned to records created in the single-user local release. */
export const LOCAL_USER: UserRef = {
  userId: "local-user",
  userName: "Local User",
};

/**
 * Identity provider for the local release. Always reports the single
 * {@link LOCAL_USER}. A future backend swaps in a provider backed by its auth
 * session without changing the repositories or UI.
 */
export class LocalIdentityProvider implements IdentityProvider {
  current(): UserRef {
    return LOCAL_USER;
  }
}
