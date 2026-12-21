/**
 * Component tests for the dashboard weekly planner
 * (Requirements 4.1, 4.2, 4.3, 4.4, 4.5).
 *
 * The panel is driven against in-memory {@link IWeeklyGoalRepository} and
 * {@link IActivityRepository} implementations injected through
 * {@link RepositoriesProvider}, exercising the real read/write path through
 * {@link useWeeklyGoals} and {@link useActivities} without touching Dexie
 * (Requirement 3.3). A fixed `now` selects a known ISO week so counting is
 * deterministic.
 */

import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import type { NewActivity, NewWeeklyGoal } from "../../data/contracts";
import { formatIsoWeek, isoWeekOf } from "../../domain/dates";
import { RepositoriesProvider, type Repositories } from "../../hooks";
import {
  InMemoryActivityRepository,
  InMemoryGoalRepository,
  InMemoryPlannedSessionRepository,
  InMemoryTemplateRepository,
  InMemoryWeeklyGoalRepository,
} from "../../test/inMemoryRepositories";
import { WeeklyPlanner } from "./WeeklyPlanner";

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

function renderPlanner(repositories: Repositories, now: Date) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <RepositoriesProvider repositories={repositories}>
        {children}
      </RepositoriesProvider>
    );
  }
  return render(<WeeklyPlanner now={now} />, { wrapper: Wrapper });
}

// 2026-06-08 (Mon) .. 2026-06-14 (Sun) is one ISO week; `now` sits inside it.
const NOW = new Date("2026-06-10T12:00:00Z");
const WEEK_KEY = formatIsoWeek(isoWeekOf(NOW));

/** A running activity on the given in-week date. */
function runOn(date: string): NewActivity {
  return {
    date,
    sport: "running",
    durationMin: 30,
    rpe: 6,
    payload: { kind: "running", distanceKm: 5, durationSec: 1800, runType: "base" },
  };
}

describe("WeeklyPlanner", () => {
  it("shows an empty state when no weekly targets are set", async () => {
    renderPlanner(makeRepositories(), NOW);
    expect(await screen.findByText(/no weekly targets yet/i)).toBeInTheDocument();
    expect(screen.getByText(WEEK_KEY)).toBeInTheDocument();
  });

  it("sets a per-sport target for the current ISO week (4.1)", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    const { weeklyGoals } = repositories;
    renderPlanner(repositories, NOW);

    await screen.findByLabelText(/new target sport/i);
    await user.selectOptions(screen.getByLabelText(/new target sport/i), "running");
    const targetInput = screen.getByLabelText(/new target sessions/i);
    await user.clear(targetInput);
    await user.type(targetInput, "3");
    await user.click(screen.getByRole("button", { name: /set target/i }));

    await waitFor(async () => {
      const stored = await weeklyGoals.list({ isoWeek: WEEK_KEY });
      expect(stored).toHaveLength(1);
      expect(stored[0]?.targetsBySport).toEqual({ running: 3 });
    });
  });

  it("shows completed-vs-target and marks the target met (4.2, 4.3)", async () => {
    const seed: NewWeeklyGoal = {
      isoWeek: WEEK_KEY,
      targetsBySport: { running: 2 },
    };
    const repositories = makeRepositories();
    await repositories.weeklyGoals.create(seed);
    // Two completed runs this week => target of 2 is met.
    await repositories.activities.create(runOn("2026-06-09"));
    await repositories.activities.create(runOn("2026-06-11"));
    // A run outside the week must not count toward the target.
    await repositories.activities.create(runOn("2026-06-01"));

    renderPlanner(repositories, NOW);

    expect(
      await screen.findByLabelText(/running completed versus target/i),
    ).toHaveTextContent("2 / 2 done");
    expect(screen.getByTestId("met-running")).toHaveTextContent(/met/i);
  });

  it("shows remaining sessions when the target is not yet met (4.4)", async () => {
    const repositories = makeRepositories();
    await repositories.weeklyGoals.create({
      isoWeek: WEEK_KEY,
      targetsBySport: { running: 3 },
    });
    await repositories.activities.create(runOn("2026-06-09"));

    renderPlanner(repositories, NOW);

    expect(await screen.findByTestId("remaining-running")).toHaveTextContent(
      "2 to go",
    );
    expect(
      screen.getByLabelText(/running completed versus target/i),
    ).toHaveTextContent("1 / 3 done");
  });

  it("reports zero remaining when the target is exceeded (4.5)", async () => {
    const repositories = makeRepositories();
    await repositories.weeklyGoals.create({
      isoWeek: WEEK_KEY,
      targetsBySport: { running: 1 },
    });
    await repositories.activities.create(runOn("2026-06-09"));
    await repositories.activities.create(runOn("2026-06-10"));
    await repositories.activities.create(runOn("2026-06-11"));

    renderPlanner(repositories, NOW);

    // Over-achievement => target met, remaining reported as zero (no "to go").
    expect(
      await screen.findByLabelText(/running completed versus target/i),
    ).toHaveTextContent("3 / 1 done");
    expect(screen.getByTestId("met-running")).toBeInTheDocument();
    expect(screen.queryByTestId("remaining-running")).not.toBeInTheDocument();
  });

  it("rejects an empty custom sport without writing", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderPlanner(repositories, NOW);

    await screen.findByLabelText(/new target sport/i);
    await user.selectOptions(
      screen.getByLabelText(/new target sport/i),
      "__custom__",
    );
    // Leave the custom sport name blank, then try to set a target.
    await user.click(screen.getByRole("button", { name: /set target/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /choose or enter a sport/i,
    );
    expect(
      await repositories.weeklyGoals.list({ isoWeek: WEEK_KEY }),
    ).toHaveLength(0);
  });

  it("supports adding a custom sport target", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    const { weeklyGoals } = repositories;
    renderPlanner(repositories, NOW);

    await screen.findByLabelText(/new target sport/i);
    await user.selectOptions(
      screen.getByLabelText(/new target sport/i),
      "__custom__",
    );
    await user.type(screen.getByLabelText(/custom sport name/i), "swimming");
    const targetInput = screen.getByLabelText(/new target sessions/i);
    await user.clear(targetInput);
    await user.type(targetInput, "2");
    await user.click(screen.getByRole("button", { name: /set target/i }));

    await waitFor(async () => {
      const stored = await weeklyGoals.list({ isoWeek: WEEK_KEY });
      expect(stored[0]?.targetsBySport).toEqual({ swimming: 2 });
    });
  });
});
