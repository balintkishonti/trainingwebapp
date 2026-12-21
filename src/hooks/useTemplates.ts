/**
 * Data-access hook for reusable {@link WorkoutTemplate}s.
 *
 * All reads and writes go through {@link IWorkoutTemplateRepository} from
 * {@link RepositoriesProvider} (Requirement 3.3).
 */

import { useCallback, useMemo } from "react";
import type { WorkoutTemplate } from "../domain/types";
import type { NewWorkoutTemplate } from "../data/contracts";
import { useRepositories } from "./repositories";
import {
  useRepositoryQuery,
  type RepositoryQueryResult,
} from "./useRepositoryQuery";

/** Result of {@link useTemplates}: query state plus write helpers. */
export interface UseTemplatesResult
  extends RepositoryQueryResult<WorkoutTemplate[]> {
  create(input: NewWorkoutTemplate): Promise<WorkoutTemplate>;
  update(id: string, patch: Partial<WorkoutTemplate>): Promise<WorkoutTemplate>;
  remove(id: string): Promise<void>;
  seedDefaults(): Promise<WorkoutTemplate[]>;
}

export function useTemplates(): UseTemplatesResult {
  const { templates } = useRepositories();

  const query = useRepositoryQuery<WorkoutTemplate[]>(
    () => templates.list(),
    [templates],
  );

  const { refetch } = query;

  const create = useCallback(
    async (input: NewWorkoutTemplate) => {
      const record = await templates.create(input);
      refetch();
      return record;
    },
    [templates, refetch],
  );

  const update = useCallback(
    async (id: string, patch: Partial<WorkoutTemplate>) => {
      const record = await templates.update(id, patch);
      refetch();
      return record;
    },
    [templates, refetch],
  );

  const remove = useCallback(
    async (id: string) => {
      await templates.delete(id);
      refetch();
    },
    [templates, refetch],
  );

  const seedDefaults = useCallback(async () => {
    const created = await templates.seedDefaults();
    refetch();
    return created;
  }, [templates, refetch]);

  return useMemo(
    () => ({ ...query, create, update, remove, seedDefaults }),
    [query, create, update, remove, seedDefaults],
  );
}
