/**
 * Data-access hook for {@link CalendarGoal}s.
 *
 * All reads and writes go through {@link IGoalRepository} from
 * {@link RepositoriesProvider} (Requirement 3.3). Pass `{ upcoming: true }` to
 * list not-yet-completed goals from today onward, ordered by target date.
 */

import { useCallback, useMemo } from "react";
import type { CalendarGoal } from "../domain/types";
import type { NewCalendarGoal } from "../data/contracts";
import { useRepositories } from "./repositories";
import {
  useRepositoryQuery,
  type RepositoryQueryResult,
} from "./useRepositoryQuery";

/** Optional filter for the goal list. */
export interface GoalFilter {
  upcoming?: boolean;
}

/** Result of {@link useGoals}: query state plus write helpers. */
export interface UseGoalsResult extends RepositoryQueryResult<CalendarGoal[]> {
  create(input: NewCalendarGoal): Promise<CalendarGoal>;
  update(id: string, patch: Partial<CalendarGoal>): Promise<CalendarGoal>;
  remove(id: string): Promise<void>;
}

export function useGoals(filter?: GoalFilter): UseGoalsResult {
  const { goals } = useRepositories();
  const upcoming = filter?.upcoming;

  const query = useRepositoryQuery<CalendarGoal[]>(
    () => goals.list({ upcoming }),
    [goals, upcoming],
  );

  const { refetch } = query;

  const create = useCallback(
    async (input: NewCalendarGoal) => {
      const record = await goals.create(input);
      refetch();
      return record;
    },
    [goals, refetch],
  );

  const update = useCallback(
    async (id: string, patch: Partial<CalendarGoal>) => {
      const record = await goals.update(id, patch);
      refetch();
      return record;
    },
    [goals, refetch],
  );

  const remove = useCallback(
    async (id: string) => {
      await goals.delete(id);
      refetch();
    },
    [goals, refetch],
  );

  return useMemo(
    () => ({ ...query, create, update, remove }),
    [query, create, update, remove],
  );
}
