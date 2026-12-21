/**
 * Data-access hook for {@link WeeklyGoal}s (per-week per-sport targets).
 *
 * All reads and writes go through {@link IWeeklyGoalRepository} from
 * {@link RepositoriesProvider} (Requirement 3.3). Pass `{ isoWeek }` to scope
 * the list to a single ISO week (e.g. `"2026-W51"`).
 */

import { useCallback, useMemo } from "react";
import type { WeeklyGoal } from "../domain/types";
import type { NewWeeklyGoal } from "../data/contracts";
import { useRepositories } from "./repositories";
import {
  useRepositoryQuery,
  type RepositoryQueryResult,
} from "./useRepositoryQuery";

/** Optional ISO-week filter for the weekly-goal list. */
export interface WeeklyGoalFilter {
  isoWeek?: string;
}

/** Result of {@link useWeeklyGoals}: query state plus write helpers. */
export interface UseWeeklyGoalsResult
  extends RepositoryQueryResult<WeeklyGoal[]> {
  create(input: NewWeeklyGoal): Promise<WeeklyGoal>;
  update(id: string, patch: Partial<WeeklyGoal>): Promise<WeeklyGoal>;
  remove(id: string): Promise<void>;
}

export function useWeeklyGoals(filter?: WeeklyGoalFilter): UseWeeklyGoalsResult {
  const { weeklyGoals } = useRepositories();
  const isoWeek = filter?.isoWeek;

  const query = useRepositoryQuery<WeeklyGoal[]>(
    () => weeklyGoals.list({ isoWeek }),
    [weeklyGoals, isoWeek],
  );

  const { refetch } = query;

  const create = useCallback(
    async (input: NewWeeklyGoal) => {
      const record = await weeklyGoals.create(input);
      refetch();
      return record;
    },
    [weeklyGoals, refetch],
  );

  const update = useCallback(
    async (id: string, patch: Partial<WeeklyGoal>) => {
      const record = await weeklyGoals.update(id, patch);
      refetch();
      return record;
    },
    [weeklyGoals, refetch],
  );

  const remove = useCallback(
    async (id: string) => {
      await weeklyGoals.delete(id);
      refetch();
    },
    [weeklyGoals, refetch],
  );

  return useMemo(
    () => ({ ...query, create, update, remove }),
    [query, create, update, remove],
  );
}
