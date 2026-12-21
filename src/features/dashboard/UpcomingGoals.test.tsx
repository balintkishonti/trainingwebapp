/**
 * Component tests for the dashboard upcoming-goals list (Requirements 5.1–5.3).
 *
 * The list is driven against an in-memory {@link IGoalRepository} injected via
 * {@link RepositoriesProvider}, exercising the real read path through
 * {@link useGoals} without touching Dexie (Requirement 3.3). A fixed `now` is
 * supplied so countdown and overdue assertions are deterministic.
 */

import { describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { RepositoriesProvider, type Repositories } from "../../hooks";
import {
  InMemoryActivityRepository,
  InMemoryGoalRepository,
  InMemoryPlannedSessionRepository,
  InMemoryTemplateRepository,
  InMemoryWeeklyGoalRepository,
} from "../../test/inMemoryRepositories";
import { UpcomingGoals } from "./UpcomingGoals";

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

function renderList(repositories: Repositories, now: Date) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <RepositoriesProvider repositories={repositories}>
        {children}
      </RepositoriesProvider>
    );
  }
  return render(<UpcomingGoals now={now} />, { wrapper: Wrapper });
}

const NOW = new Date("2026-06-10T12:00:00Z");

describe("UpcomingGoals", () => {
  it("shows an empty state when there are no open goals", async () => {
    const repositories = makeRepositories();
    renderList(repositories, NOW);
    expect(
      await screen.findByText(/no upcoming goals/i),
    ).toBeInTheDocument();
  });

  it("orders open goals by ascending target date (5.1)", async () => {
    const repositories = makeRepositories();
    await repositories.goals.create({
      title: "Later goal",
      description: "",
      targetDate: "2026-07-01",
      sport: "running",
      visibility: "private",
      participants: [],
    });
    await repositories.goals.create({
      title: "Sooner goal",
      description: "",
      targetDate: "2026-06-15",
      sport: "strength",
      visibility: "private",
      participants: [],
    });
    renderList(repositories, NOW);

    await screen.findByText("Sooner goal");
    const items = screen.getAllByRole("listitem");
    expect(within(items[0]!).getByText("Sooner goal")).toBeInTheDocument();
    expect(within(items[1]!).getByText("Later goal")).toBeInTheDocument();
  });

  it("shows a whole-day countdown for a future goal (5.2)", async () => {
    const repositories = makeRepositories();
    await repositories.goals.create({
      title: "Future goal",
      description: "",
      targetDate: "2026-06-13",
      sport: "running",
      visibility: "private",
      participants: [],
    });
    renderList(repositories, NOW);

    const item = await screen.findByRole("listitem");
    // 2026-06-10 -> 2026-06-13 is 3 whole days.
    expect(within(item).getByText("in 3 days")).toBeInTheDocument();
    expect(within(item).getByText(/^3\s+days$/)).toBeInTheDocument();
    expect(within(item).queryByText(/overdue/i)).not.toBeInTheDocument();
  });

  it("flags a past, not-completed goal as overdue (5.3)", async () => {
    const repositories = makeRepositories();
    await repositories.goals.create({
      title: "Past goal",
      description: "",
      targetDate: "2026-06-05",
      sport: "tennis",
      visibility: "private",
      participants: [],
    });
    renderList(repositories, NOW);

    const item = await screen.findByRole("listitem");
    expect(within(item).getByText(/overdue/i)).toBeInTheDocument();
    expect(within(item).getByText(/5 days ago/i)).toBeInTheDocument();
  });

  it("omits completed goals", async () => {
    const repositories = makeRepositories();
    const open = await repositories.goals.create({
      title: "Open goal",
      description: "",
      targetDate: "2026-06-20",
      sport: "running",
      visibility: "private",
      participants: [],
    });
    const done = await repositories.goals.create({
      title: "Done goal",
      description: "",
      targetDate: "2026-06-18",
      sport: "strength",
      visibility: "private",
      participants: [],
    });
    await repositories.goals.update(done.id, { status: "completed" });
    expect(open.status).toBe("in_progress");

    renderList(repositories, NOW);

    await screen.findByText("Open goal");
    await waitFor(() =>
      expect(screen.queryByText("Done goal")).not.toBeInTheDocument(),
    );
  });
});
