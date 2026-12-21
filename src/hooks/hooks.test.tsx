/**
 * Tests for the data-access hooks.
 *
 * Each hook is driven against the in-memory repository implementations injected
 * through {@link RepositoriesProvider}, proving the hooks depend only on the
 * repository interfaces (Requirement 3.3) and never on Dexie. The tests cover
 * initial loading, reads reflecting created records, filtering, mutation +
 * refetch, and error propagation.
 */

import { describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { RepositoriesProvider, type Repositories } from "./repositories";
import {
  InMemoryActivityRepository,
  InMemoryGoalRepository,
  InMemoryPlannedSessionRepository,
  InMemoryTemplateRepository,
  InMemoryWeeklyGoalRepository,
} from "../test/inMemoryRepositories";
import {
  makeActivity,
  makeGoal,
  makePlannedSession,
  makeStrengthActivity,
} from "../test/repositoryFixtures";
import { useActivities } from "./useActivities";
import { usePlannedSessions } from "./usePlannedSessions";
import { useGoals } from "./useGoals";
import { useWeeklyGoals } from "./useWeeklyGoals";
import { useTemplates } from "./useTemplates";
import type {
  IActivityRepository,
  NewWeeklyGoal,
  NewWorkoutTemplate,
} from "../data/contracts";

/** Build a fresh in-memory repository set, overriding any member. */
function makeRepositories(overrides: Partial<Repositories> = {}): Repositories {
  return {
    activities: new InMemoryActivityRepository(),
    planned: new InMemoryPlannedSessionRepository(),
    goals: new InMemoryGoalRepository(),
    weeklyGoals: new InMemoryWeeklyGoalRepository(),
    templates: new InMemoryTemplateRepository(),
    ...overrides,
  };
}

/** Wrapper that provides a specific repository set to the hooks under test. */
function makeWrapper(repositories: Repositories) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <RepositoriesProvider repositories={repositories}>
        {children}
      </RepositoriesProvider>
    );
  };
}

describe("useRepositories", () => {
  it("throws when used without a provider", () => {
    expect(() => renderHook(() => useActivities())).toThrow(
      /RepositoriesProvider/,
    );
  });
});

describe("useActivities", () => {
  it("loads activities from the repository", async () => {
    const repositories = makeRepositories();
    await repositories.activities.create(makeActivity());

    const { result } = renderHook(() => useActivities(), {
      wrapper: makeWrapper(repositories),
    });

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toHaveLength(1);
    expect(result.current.error).toBeNull();
  });

  it("creates an activity and refetches the list", async () => {
    const repositories = makeRepositories();
    const { result } = renderHook(() => useActivities(), {
      wrapper: makeWrapper(repositories),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toHaveLength(0);

    await act(async () => {
      await result.current.create(makeActivity());
    });

    await waitFor(() => expect(result.current.data).toHaveLength(1));
  });

  it("applies the sport filter and re-queries when it changes", async () => {
    const repositories = makeRepositories();
    await repositories.activities.create(makeActivity({ sport: "running" }));
    await repositories.activities.create(makeStrengthActivity());

    const { result, rerender } = renderHook(
      ({ sport }: { sport: string }) => useActivities({ sport }),
      {
        wrapper: makeWrapper(repositories),
        initialProps: { sport: "running" },
      },
    );

    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(result.current.data?.[0]?.sport).toBe("running");

    rerender({ sport: "strength" });
    await waitFor(() => expect(result.current.data?.[0]?.sport).toBe("strength"));
  });

  it("updates and removes records", async () => {
    const repositories = makeRepositories();
    const { result } = renderHook(() => useActivities(), {
      wrapper: makeWrapper(repositories),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));

    let id = "";
    await act(async () => {
      const created = await result.current.create(makeActivity());
      id = created.id;
    });
    await waitFor(() => expect(result.current.data).toHaveLength(1));

    await act(async () => {
      await result.current.update(id, { durationMin: 99 });
    });
    await waitFor(() =>
      expect(result.current.data?.[0]?.durationMin).toBe(99),
    );

    await act(async () => {
      await result.current.remove(id);
    });
    await waitFor(() => expect(result.current.data).toHaveLength(0));
  });

  it("exposes repository errors as an error state", async () => {
    const failing: IActivityRepository = {
      list: () => Promise.reject(new Error("boom")),
      get: () => Promise.resolve(undefined),
      create: () => Promise.reject(new Error("boom")),
      update: () => Promise.reject(new Error("boom")),
      delete: () => Promise.reject(new Error("boom")),
    };
    const repositories = makeRepositories({ activities: failing });

    const { result } = renderHook(() => useActivities(), {
      wrapper: makeWrapper(repositories),
    });

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.error?.message).toBe("boom");
    expect(result.current.loading).toBe(false);
  });
});

describe("usePlannedSessions", () => {
  it("loads, creates, and filters planned sessions by date range", async () => {
    const repositories = makeRepositories();
    await repositories.planned.create(makePlannedSession({ date: "2026-03-01" }));
    await repositories.planned.create(makePlannedSession({ date: "2026-03-20" }));

    const { result } = renderHook(
      () => usePlannedSessions({ from: "2026-03-10", to: "2026-03-31" }),
      { wrapper: makeWrapper(repositories) },
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data?.[0]?.date).toBe("2026-03-20");

    await act(async () => {
      await result.current.create(makePlannedSession({ date: "2026-03-15" }));
    });
    await waitFor(() => expect(result.current.data).toHaveLength(2));
  });
});

describe("useGoals", () => {
  it("loads all goals and supports the upcoming filter", async () => {
    const repositories = makeRepositories();
    const { result } = renderHook(() => useGoals(), {
      wrapper: makeWrapper(repositories),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.create(makeGoal());
    });
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    // Repository defaults status to in_progress (Requirement 7.2).
    expect(result.current.data?.[0]?.status).toBe("in_progress");
  });

  it("returns only upcoming, non-completed goals when filtered", async () => {
    const repositories = makeRepositories();
    const future = "2999-01-01";
    const past = "2000-01-01";
    await repositories.goals.create(makeGoal({ targetDate: future }));
    await repositories.goals.create(
      makeGoal({ targetDate: future, status: "completed" }),
    );
    await repositories.goals.create(makeGoal({ targetDate: past }));

    const { result } = renderHook(() => useGoals({ upcoming: true }), {
      wrapper: makeWrapper(repositories),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data?.[0]?.targetDate).toBe(future);
    expect(result.current.data?.[0]?.status).toBe("in_progress");
  });
});

describe("useWeeklyGoals", () => {
  it("loads, creates, and filters weekly goals by ISO week", async () => {
    const repositories = makeRepositories();
    const w51: NewWeeklyGoal = {
      isoWeek: "2026-W51",
      targetsBySport: { running: 3 },
    };
    const w52: NewWeeklyGoal = {
      isoWeek: "2026-W52",
      targetsBySport: { strength: 2 },
    };
    await repositories.weeklyGoals.create(w51);
    await repositories.weeklyGoals.create(w52);

    const { result } = renderHook(
      () => useWeeklyGoals({ isoWeek: "2026-W51" }),
      { wrapper: makeWrapper(repositories) },
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toHaveLength(1);
    expect(result.current.data?.[0]?.isoWeek).toBe("2026-W51");

    await act(async () => {
      await result.current.update(result.current.data![0]!.id, {
        targetsBySport: { running: 5 },
      });
    });
    await waitFor(() =>
      expect(result.current.data?.[0]?.targetsBySport.running).toBe(5),
    );
  });
});

describe("useTemplates", () => {
  it("loads, creates, and removes workout templates", async () => {
    const repositories = makeRepositories();
    const { result } = renderHook(() => useTemplates(), {
      wrapper: makeWrapper(repositories),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toHaveLength(0);

    const input: NewWorkoutTemplate = {
      name: "Push day",
      exercises: [
        { exerciseName: "Bench press", defaultSets: 4, targetReps: 8 },
        { exerciseName: "Overhead press", defaultSets: 3, targetReps: 10 },
      ],
    };
    let id = "";
    await act(async () => {
      const created = await result.current.create(input);
      id = created.id;
    });
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(result.current.data?.[0]?.name).toBe("Push day");

    await act(async () => {
      await result.current.remove(id);
    });
    await waitFor(() => expect(result.current.data).toHaveLength(0));
  });
});
