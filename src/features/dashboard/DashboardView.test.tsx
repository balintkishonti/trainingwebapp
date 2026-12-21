/**
 * Tests for the action-focused dashboard pieces.
 *
 * Each panel is driven against in-memory repositories injected through
 * {@link RepositoriesProvider}, exercising the real read/write paths through
 * the data-access hooks without touching Dexie (Requirement 3.3).
 */

import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { RepositoriesProvider, type Repositories } from "../../hooks";
import {
  InMemoryActivityRepository,
  InMemoryGoalRepository,
  InMemoryPlannedSessionRepository,
  InMemoryTemplateRepository,
  InMemoryWeeklyGoalRepository,
} from "../../test/inMemoryRepositories";
import { QuickLog } from "./QuickLog";
import { TodaySessions } from "./TodaySessions";
import { RecentActivities } from "./RecentActivities";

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

function wrap(repositories: Repositories) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <RepositoriesProvider repositories={repositories}>
        {children}
      </RepositoriesProvider>
    );
  };
}

const NOW = new Date("2026-03-15T12:00:00Z");

describe("QuickLog", () => {
  it("navigates to each logger and the planner", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<QuickLog onNavigate={onNavigate} />);

    await user.click(screen.getByRole("button", { name: /Strength workout/ }));
    await user.click(screen.getByRole("button", { name: /Run/ }));
    await user.click(screen.getByRole("button", { name: /Football \/ Tennis/ }));
    await user.click(screen.getByRole("button", { name: /Plan a session/ }));

    expect(onNavigate.mock.calls.map((c) => c[0])).toEqual([
      "strength",
      "running",
      "simple",
      "calendar",
    ]);
  });
});

describe("TodaySessions", () => {
  it("lists only sessions within today..+7 days, date-then-time ordered", async () => {
    const repositories = makeRepositories();
    // In range.
    await repositories.planned.create({
      date: "2026-03-15",
      time: "18:00",
      sport: "strength",
      participants: [],
    });
    await repositories.planned.create({
      date: "2026-03-15",
      time: "07:00",
      sport: "running",
      participants: [],
    });
    await repositories.planned.create({
      date: "2026-03-20",
      time: "09:00",
      sport: "tennis",
      participants: [],
    });
    // Out of range (past and beyond the 7-day horizon).
    await repositories.planned.create({
      date: "2026-03-10",
      time: "08:00",
      sport: "football",
      participants: [],
    });
    await repositories.planned.create({
      date: "2026-03-30",
      time: "08:00",
      sport: "football",
      participants: [],
    });

    render(<TodaySessions now={NOW} />, { wrapper: wrap(repositories) });

    await waitFor(() =>
      expect(screen.getAllByTestId("today-session")).toHaveLength(3),
    );
    const rows = screen.getAllByTestId("today-session");
    // Same-day sessions ordered by time: running 07:00 before strength 18:00.
    expect(rows[0]).toHaveTextContent("Running");
    expect(rows[1]).toHaveTextContent("Strength");
    expect(rows[2]).toHaveTextContent("Tennis");
  });

  it("marks a session complete: creates an activity and removes the plan", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await repositories.planned.create({
      date: "2026-03-16",
      time: "18:00",
      sport: "strength",
      participants: [],
      plannedExercises: [{ exercise: "Squat", plannedSets: 3, plannedReps: 5 }],
    });

    render(<TodaySessions now={NOW} />, { wrapper: wrap(repositories) });

    const row = await screen.findByTestId("today-session");
    await user.click(
      within(row).getByRole("button", { name: "Mark as Completed" }),
    );

    await waitFor(async () => {
      expect(await repositories.planned.list()).toHaveLength(0);
    });
    const activities = await repositories.activities.list();
    expect(activities).toHaveLength(1);
    expect(activities[0].sport).toBe("strength");
    expect(activities[0].durationMin).toBe(60);
    expect(activities[0].payload.kind).toBe("strength");
  });

  it("shows an empty state when nothing is scheduled this week", async () => {
    const repositories = makeRepositories();
    render(<TodaySessions now={NOW} />, { wrapper: wrap(repositories) });
    expect(
      await screen.findByText(/nothing scheduled this week/i),
    ).toBeInTheDocument();
  });
});

describe("RecentActivities", () => {
  it("shows the five most recent activities, newest first", async () => {
    const repositories = makeRepositories();
    for (const date of [
      "2026-03-01",
      "2026-03-05",
      "2026-03-09",
      "2026-03-11",
      "2026-03-13",
      "2026-03-15",
    ]) {
      await repositories.activities.create({
        date,
        sport: "running",
        durationMin: 30,
        rpe: 5,
        payload: { kind: "running", distanceKm: 5, durationSec: 1800, runType: "base" },
      });
    }

    render(<RecentActivities />, { wrapper: wrap(repositories) });

    await waitFor(() =>
      expect(screen.getAllByTestId("recent-activity")).toHaveLength(5),
    );
    // Exactly five rows are shown (the sixth-oldest, 2026-03-01, is dropped).
    const rows = screen.getAllByTestId("recent-activity");
    expect(rows).toHaveLength(5);
    // The newest (day 15) is first and the fifth is day 5, both locale-formatted.
    expect(rows[0].textContent).toMatch(/15/);
    expect(rows[4].textContent).toMatch(/\b5\b/);
  });
});
