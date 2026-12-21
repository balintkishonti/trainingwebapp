/**
 * Data-access hook for {@link PlannedSession}s.
 *
 * All reads and writes go through {@link IPlannedSessionRepository} from
 * {@link RepositoriesProvider} (Requirement 3.3).
 */

import { useCallback, useMemo } from "react";
import type { PlannedSession } from "../domain/types";
import type { NewPlannedSession } from "../data/contracts";
import { useRepositories } from "./repositories";
import {
  useRepositoryQuery,
  type RepositoryQueryResult,
} from "./useRepositoryQuery";

/** Optional date-range filter for the planned-session list. */
export interface PlannedSessionFilter {
  from?: string;
  to?: string;
}

/** Result of {@link usePlannedSessions}: query state plus write helpers. */
export interface UsePlannedSessionsResult
  extends RepositoryQueryResult<PlannedSession[]> {
  create(input: NewPlannedSession): Promise<PlannedSession>;
  update(id: string, patch: Partial<PlannedSession>): Promise<PlannedSession>;
  remove(id: string): Promise<void>;
}

export function usePlannedSessions(
  filter?: PlannedSessionFilter,
): UsePlannedSessionsResult {
  const { planned } = useRepositories();
  const { from, to } = filter ?? {};

  const query = useRepositoryQuery<PlannedSession[]>(
    () => planned.list({ from, to }),
    [planned, from, to],
  );

  const { refetch } = query;

  const create = useCallback(
    async (input: NewPlannedSession) => {
      const record = await planned.create(input);
      refetch();
      return record;
    },
    [planned, refetch],
  );

  const update = useCallback(
    async (id: string, patch: Partial<PlannedSession>) => {
      const record = await planned.update(id, patch);
      refetch();
      return record;
    },
    [planned, refetch],
  );

  const remove = useCallback(
    async (id: string) => {
      await planned.delete(id);
      refetch();
    },
    [planned, refetch],
  );

  return useMemo(
    () => ({ ...query, create, update, remove }),
    [query, create, update, remove],
  );
}
