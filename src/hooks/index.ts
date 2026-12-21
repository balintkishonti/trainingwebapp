/**
 * Public surface of the data-access hooks.
 *
 * These hooks ({@link useActivities}, {@link usePlannedSessions},
 * {@link useGoals}, {@link useWeeklyGoals}, {@link useTemplates}) are the only
 * way the UI reads or writes persisted records, and they do so exclusively
 * through the repository interfaces supplied by {@link RepositoriesProvider}
 * (Requirement 3.3).
 */

export {
  RepositoriesProvider,
  useRepositories,
  createDexieRepositories,
  type Repositories,
  type RepositoriesProviderProps,
} from "./repositories";
export {
  useRepositoryQuery,
  type RepositoryQueryResult,
} from "./useRepositoryQuery";
export {
  useActivities,
  type ActivityFilter,
  type UseActivitiesResult,
} from "./useActivities";
export {
  usePlannedSessions,
  type PlannedSessionFilter,
  type UsePlannedSessionsResult,
} from "./usePlannedSessions";
export { useGoals, type GoalFilter, type UseGoalsResult } from "./useGoals";
export {
  useWeeklyGoals,
  type WeeklyGoalFilter,
  type UseWeeklyGoalsResult,
} from "./useWeeklyGoals";
export { useTemplates, type UseTemplatesResult } from "./useTemplates";
