/**
 * Repository dependency-injection context.
 *
 * The data-access hooks ({@link file://./useActivities.ts} and siblings) read
 * their repositories from this context rather than importing concrete classes,
 * so the UI depends only on the repository interfaces in
 * {@link file://../data/contracts.ts} (Requirement 3.3). The production app
 * provides Dexie-backed implementations; tests provide in-memory ones. A future
 * backend swaps the provided implementations with no change to the hooks or UI.
 */

import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import type {
  IActivityRepository,
  IGoalRepository,
  IPlannedSessionRepository,
  IWeeklyGoalRepository,
  IWorkoutTemplateRepository,
} from "../data/contracts";
import {
  DexieActivityRepository,
  DexieGoalRepository,
  DexiePlannedSessionRepository,
  DexieTemplateRepository,
  DexieWeeklyGoalRepository,
} from "../data/repositories";

/** The set of repository interfaces the hooks depend on. */
export interface Repositories {
  activities: IActivityRepository;
  planned: IPlannedSessionRepository;
  goals: IGoalRepository;
  weeklyGoals: IWeeklyGoalRepository;
  templates: IWorkoutTemplateRepository;
}

/**
 * Build the default Dexie-backed repository set. Created lazily so importing
 * this module (e.g. in a non-browser test) does not instantiate Dexie unless a
 * provider actually asks for the defaults.
 */
export function createDexieRepositories(): Repositories {
  return {
    activities: new DexieActivityRepository(),
    planned: new DexiePlannedSessionRepository(),
    goals: new DexieGoalRepository(),
    weeklyGoals: new DexieWeeklyGoalRepository(),
    templates: new DexieTemplateRepository(),
  };
}

const RepositoriesContext = createContext<Repositories | null>(null);

export interface RepositoriesProviderProps {
  /** Override the repository set (tests inject in-memory implementations). */
  repositories?: Repositories;
  children: ReactNode;
}

/**
 * Provides the repository set to the data-access hooks. When `repositories`
 * is omitted, the Dexie-backed defaults are created once and reused.
 */
export function RepositoriesProvider({
  repositories,
  children,
}: RepositoriesProviderProps) {
  const value = useMemo(
    () => repositories ?? createDexieRepositories(),
    [repositories],
  );
  return (
    <RepositoriesContext.Provider value={value}>
      {children}
    </RepositoriesContext.Provider>
  );
}

/** Access the full repository set. Throws when used outside a provider. */
export function useRepositories(): Repositories {
  const value = useContext(RepositoriesContext);
  if (value === null) {
    throw new Error(
      "useRepositories must be used within a <RepositoriesProvider>",
    );
  }
  return value;
}
