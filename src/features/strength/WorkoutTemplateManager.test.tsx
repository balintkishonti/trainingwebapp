/**
 * Component tests for the workout template management UI (Requirement 10.1).
 *
 * The component is driven against an in-memory {@link ITemplateRepository}
 * injected through {@link RepositoriesProvider}, proving it creates, edits, and
 * deletes templates purely through the repository interface (Requirement 3.3).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
import { WorkoutTemplateManager } from "./WorkoutTemplateManager";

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

function renderManager(repositories: Repositories = makeRepositories()) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <RepositoriesProvider repositories={repositories}>
        {children}
      </RepositoriesProvider>
    );
  }
  return {
    repositories,
    ...render(<WorkoutTemplateManager />, { wrapper: Wrapper }),
  };
}

describe("WorkoutTemplateManager", () => {
  it("shows an empty state when there are no templates", async () => {
    renderManager();
    expect(await screen.findByText(/no templates yet/i)).toBeInTheDocument();
  });

  it("creates a template with a name and exercises", async () => {
    const user = userEvent.setup();
    const { repositories } = renderManager();

    await user.click(await screen.findByRole("button", { name: /new template/i }));

    await user.type(
      screen.getByLabelText(/template name/i),
      "Push day",
    );
    await user.type(screen.getByRole("textbox", { name: "Exercise 1" }), "Bench press");
    await user.click(screen.getByRole("button", { name: /add exercise/i }));
    await user.type(
      screen.getByRole("textbox", { name: "Exercise 2" }),
      "Overhead press",
    );

    await user.click(screen.getByRole("button", { name: /create template/i }));

    const item = await screen.findByText("Push day");
    expect(item).toBeInTheDocument();
    expect(
      screen.getByText(/Bench press 3×10 · Overhead press 3×10/),
    ).toBeInTheDocument();

    const stored = await repositories.templates.list();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.name).toBe("Push day");
    expect(stored[0]?.exercises).toEqual([
      { exerciseName: "Bench press", defaultSets: 3, targetReps: 10, notes: undefined },
      { exerciseName: "Overhead press", defaultSets: 3, targetReps: 10, notes: undefined },
    ]);
  });

  it("loads the factory default splits", async () => {
    const user = userEvent.setup();
    const { repositories } = renderManager();

    await user.click(
      await screen.findByRole("button", { name: /load default templates/i }),
    );

    expect(await screen.findByText("Push")).toBeInTheDocument();
    expect(screen.getByText("Pull")).toBeInTheDocument();
    expect(screen.getByText("Legs")).toBeInTheDocument();

    const stored = await repositories.templates.list();
    expect(stored.map((tpl) => tpl.name).sort()).toEqual([
      "Arms & Shoulders",
      "Legs",
      "Pull",
      "Push",
      "Upper Body",
    ]);
  });

  it("requires a name before creating", async () => {
    const user = userEvent.setup();
    const { repositories } = renderManager();

    await user.click(await screen.findByRole("button", { name: /new template/i }));
    await user.click(screen.getByRole("button", { name: /create template/i }));

    expect(screen.getByText(/a template name is required/i)).toBeInTheDocument();
    expect(await repositories.templates.list()).toHaveLength(0);
  });

  it("edits an existing template", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await repositories.templates.create({
      name: "Legs",
      exercises: [{ exerciseName: "Squat", defaultSets: 4, targetReps: 6 }],
    });
    renderManager(repositories);

    await user.click(await screen.findByRole("button", { name: /^edit$/i }));

    const nameField = screen.getByLabelText(/template name/i);
    await user.clear(nameField);
    await user.type(nameField, "Leg day");
    await user.click(screen.getByRole("button", { name: /add exercise/i }));
    await user.type(screen.getByRole("textbox", { name: "Exercise 2" }), "Lunge");

    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(await screen.findByText("Leg day")).toBeInTheDocument();
    const stored = await repositories.templates.list();
    expect(stored[0]?.name).toBe("Leg day");
    expect(stored[0]?.exercises).toEqual([
      { exerciseName: "Squat", defaultSets: 4, targetReps: 6, notes: undefined },
      { exerciseName: "Lunge", defaultSets: 3, targetReps: 10, notes: undefined },
    ]);
  });

  describe("delete", () => {
    beforeEach(() => {
      vi.spyOn(window, "confirm").mockReturnValue(true);
    });
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("deletes a template after confirmation", async () => {
      const user = userEvent.setup();
      const repositories = makeRepositories();
      await repositories.templates.create({
        name: "Pull",
        exercises: [{ exerciseName: "Row", defaultSets: 3, targetReps: 10 }],
      });
      renderManager(repositories);

      const listItem = (await screen.findByText("Pull")).closest("li");
      expect(listItem).not.toBeNull();
      await user.click(
        within(listItem as HTMLElement).getByRole("button", { name: /delete/i }),
      );

      await waitFor(async () =>
        expect(await repositories.templates.list()).toHaveLength(0),
      );
      expect(screen.getByText(/no templates yet/i)).toBeInTheDocument();
    });
  });

  it("keeps the template when deletion is not confirmed", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await repositories.templates.create({
      name: "Core",
      exercises: [{ exerciseName: "Plank", defaultSets: 3, targetReps: 30 }],
    });
    renderManager(repositories);

    await user.click(await screen.findByRole("button", { name: /delete/i }));

    expect(await repositories.templates.list()).toHaveLength(1);
    expect(screen.getByText("Core")).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});
