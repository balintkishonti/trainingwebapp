/**
 * Data-access hook for completed {@link ActivityRecord}s.
 *
 * Reads and writes go exclusively through {@link IActivityRepository} obtained
 * from {@link RepositoriesProvider} (Requirement 3.3); this hook never touches
 * Dexie or IndexedDB. The returned mutations create/update/delete and then
 * refetch so the list stays current.
 */

import { useCallback, useMemo } from "react";
import type { ActivityRecord } from "../domain/types";
import type { NewActivity } from "../data/contracts";
import { useRepositories } from "./repositories";
import {
  useRepositoryQuery,
  type RepositoryQueryResult,
} from "./useRepositoryQuery";

/** Optional date-range / sport filter for the activity list. */
export interface ActivityFilter {
  from?: string;
  to?: string;
  sport?: string;
}

/** Result of {@link useActivities}: the query state plus write helpers. */
export interface UseActivitiesResult
  extends RepositoryQueryResult<ActivityRecord[]> {
  create(input: NewActivity): Promise<ActivityRecord>;
  update(id: string, patch: Partial<ActivityRecord>): Promise<ActivityRecord>;
  remove(id: string): Promise<void>;
}

export function useActivities(filter?: ActivityFilter): UseActivitiesResult {
  const { activities } = useRepositories();
  const { from, to, sport } = filter ?? {};

  const query = useRepositoryQuery<ActivityRecord[]>(
    () => activities.list({ from, to, sport }),
    [activities, from, to, sport],
  );

  const { refetch } = query;

  const create = useCallback(
    async (input: NewActivity) => {
      const record = await activities.create(input);
      refetch();
      return record;
    },
    [activities, refetch],
  );

  const update = useCallback(
    async (id: string, patch: Partial<ActivityRecord>) => {
      const record = await activities.update(id, patch);
      refetch();
      return record;
    },
    [activities, refetch],
  );

  const remove = useCallback(
    async (id: string) => {
      await activities.delete(id);
      refetch();
    },
    [activities, refetch],
  );

  return useMemo(
    () => ({ ...query, create, update, remove }),
    [query, create, update, remove],
  );
}
