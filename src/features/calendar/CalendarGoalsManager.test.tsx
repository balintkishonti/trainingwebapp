/**
 * Component tests for the calendar goals manager (Requirements 7.1–7.5).
 *
 * The manager is driven against an in-memory {@link IGoalRepository} injected
 * through {@link RepositoriesProvider}, exercising the real read/write path via
 * {@link useGoals} without touching Dexie (Requirement 3.3). The tests cover
 * creating a goal with all its fields (7.1), the In-Progress default enforced
 * by the data layer (7.2), marking a goal Completed (7.3), showing participants
 * for shared goals (7.4), and editing and deleting a goal (7.5).
 */

import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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
import { CalendarGoalsManager } from "./CalendarGoalsManager";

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

function renderManager(repositories: Repositories) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <RepositoriesProvider repositories={repositories}>
        {children}
      </RepositoriesProvider>
    );
  }
  return render(<CalendarGoalsManager />, { wrapper: Wrapper });
}

describe("CalendarGoalsManager", () => {
  it("creates a private goal defaulting its status to In Progress", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderManager(repositories);

    await user.click(screen.getByRole("button", { name: /new goal/i }));
    await user.type(screen.getByLabelText(/^title$/i), "Run a 10K");
    await user.type(
      screen.getByLabelText(/description or target/i),
      "Finish under 45 minutes",
    );
    await user.clear(screen.getByLabelText(/target date/i));
    await user.type(screen.getByLabelText(/target date/i), "2026-06-01");
    await user.selectOptions(screen.getByLabelText(/^sport$/i), "running");

    await user.click(screen.getByRole("button", { name: /create goal/i }));

    await waitFor(async () => {
      const saved = await repositories.goals.list();
      expect(saved).toHaveLength(1);
    });

    const saved = await repositories.goals.list();
    const goal = saved[0]!;
    expect(goal.title).toBe("Run a 10K");
    expect(goal.description).toBe("Finish under 45 minutes");
    expect(goal.targetDate).toBe("2026-06-01");
    expect(goal.sport).toBe("running");
    expect(goal.visibility).toBe("private");
    expect(goal.status).toBe("in_progress");
    expect(goal.participants).toEqual([]);
  });

  it("creates a shared goal with participants and displays them", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderManager(repositories);

    await user.click(screen.getByRole("button", { name: /new goal/i }));
    await user.type(screen.getByLabelText(/^title$/i), "Team marathon");
    await user.selectOptions(screen.getByLabelText(/visibility/i), "shared");
    await user.click(screen.getByRole("button", { name: /add participant/i }));
    await user.type(
      screen.getByLabelText(/participant 1 name/i),
      "Alex",
    );

    await user.click(screen.getByRole("button", { name: /create goal/i }));

    await waitFor(() =>
      expect(screen.getByText(/participants:/i)).toBeInTheDocument(),
    );
    expect(screen.getByText(/alex/i)).toBeInTheDocument();

    const saved = await repositories.goals.list();
    expect(saved[0]!.visibility).toBe("shared");
    expect(saved[0]!.participants).toEqual([
      { userId: "Alex", userName: "Alex" },
    ]);
  });

  it("marks a goal as completed", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await repositories.goals.create({
      title: "Deadlift 180kg",
      description: "",
      targetDate: "2026-09-01",
      sport: "strength",
      visibility: "private",
      participants: [],
    });
    renderManager(repositories);

    await user.click(
      await screen.findByRole("button", { name: /mark completed/i }),
    );

    await waitFor(async () => {
      const saved = await repositories.goals.list();
      expect(saved[0]!.status).toBe("completed");
    });
    expect(
      screen.queryByRole("button", { name: /mark completed/i }),
    ).not.toBeInTheDocument();
  });

  it("edits an existing goal", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await repositories.goals.create({
      title: "Old title",
      description: "",
      targetDate: "2026-09-01",
      sport: "strength",
      visibility: "private",
      participants: [],
    });
    renderManager(repositories);

    await user.click(await screen.findByRole("button", { name: /^edit$/i }));
    const titleInput = screen.getByLabelText(/^title$/i);
    await user.clear(titleInput);
    await user.type(titleInput, "New title");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(async () => {
      const saved = await repositories.goals.list();
      expect(saved[0]!.title).toBe("New title");
    });
  });

  it("deletes a goal after confirmation", async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    try {
      const repositories = makeRepositories();
      await repositories.goals.create({
        title: "Removable",
        description: "",
        targetDate: "2026-09-01",
        sport: "tennis",
        visibility: "private",
        participants: [],
      });
      renderManager(repositories);

      await user.click(await screen.findByRole("button", { name: /delete/i }));

      await waitFor(async () => {
        const saved = await repositories.goals.list();
        expect(saved).toHaveLength(0);
      });
    } finally {
      confirmSpy.mockRestore();
    }
  });

  it("does not delete when the confirmation is dismissed", async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    try {
      const repositories = makeRepositories();
      await repositories.goals.create({
        title: "Keep me",
        description: "",
        targetDate: "2026-09-01",
        sport: "tennis",
        visibility: "private",
        participants: [],
      });
      renderManager(repositories);

      await user.click(await screen.findByRole("button", { name: /delete/i }));

      const saved = await repositories.goals.list();
      expect(saved).toHaveLength(1);
    } finally {
      confirmSpy.mockRestore();
    }
  });
});
