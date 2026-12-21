/**
 * Component tests for the planned-session management UI
 * (Requirements 8.1, 8.2, 8.3, 8.4).
 *
 * The component is driven against an in-memory {@link IPlannedSessionRepository}
 * injected through {@link RepositoriesProvider}, proving it creates, edits, and
 * deletes planned sessions purely through the repository interface
 * (Requirement 3.3).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
import { PlannedSessionManager } from "./PlannedSessionManager";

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
    ...render(<PlannedSessionManager />, { wrapper: Wrapper }),
  };
}

describe("PlannedSessionManager", () => {
  it("shows an empty state when there are no planned sessions", async () => {
    renderManager();
    expect(
      await screen.findByText(/no planned sessions yet/i),
    ).toBeInTheDocument();
  });

  it("creates a planned session with date, time, sport, and participants", async () => {
    const user = userEvent.setup();
    const { repositories } = renderManager();

    await user.click(
      await screen.findByRole("button", { name: /new planned session/i }),
    );

    await user.type(screen.getByLabelText("Date"), "2026-03-12");
    await user.type(screen.getByLabelText("Time"), "18:00");
    await user.selectOptions(screen.getByLabelText("Sport"), "running");

    await user.type(
      screen.getByLabelText(/new participant name/i),
      "Alex",
    );
    await user.click(screen.getByRole("button", { name: /^add$/i }));

    await user.click(
      screen.getByRole("button", { name: /create planned session/i }),
    );

    const stored = await repositories.planned.list();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.date).toBe("2026-03-12");
    expect(stored[0]?.time).toBe("18:00");
    expect(stored[0]?.sport).toBe("running");
    expect(stored[0]?.participants).toEqual([
      { userId: "Alex", userName: "Alex" },
    ]);
    expect(stored[0]?.plannedExercises).toBeUndefined();
  });

  it("creates one session per week when weekly repeat is enabled", async () => {
    const user = userEvent.setup();
    const { repositories } = renderManager();

    await user.click(
      await screen.findByRole("button", { name: /new planned session/i }),
    );

    await user.type(screen.getByLabelText("Date"), "2026-03-02"); // a Monday
    await user.type(screen.getByLabelText("Time"), "18:00");
    await user.selectOptions(screen.getByLabelText("Sport"), "running");

    await user.click(screen.getByRole("checkbox", { name: /repeat weekly/i }));
    await user.selectOptions(
      screen.getByRole("combobox", { name: /number of weeks/i }),
      "3",
    );

    await user.click(
      screen.getByRole("button", { name: /create planned session/i }),
    );

    await waitFor(async () => {
      const stored = await repositories.planned.list();
      expect(stored).toHaveLength(3);
    });
    const dates = (await repositories.planned.list())
      .map((s) => s.date)
      .sort();
    expect(dates).toEqual(["2026-03-02", "2026-03-09", "2026-03-16"]);
  });

  it("does not offer the weekly repeat control when editing an existing session", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await repositories.planned.create({
      date: "2026-03-12",
      time: "18:00",
      sport: "running",
      participants: [],
    });
    renderManager(repositories);

    await user.click(await screen.findByRole("button", { name: /^edit$/i }));
    expect(
      screen.queryByRole("checkbox", { name: /repeat weekly/i }),
    ).not.toBeInTheDocument();
  });

  it("attaches a planned exercise list when the sport is strength", async () => {
    const user = userEvent.setup();
    const { repositories } = renderManager();

    await user.click(
      await screen.findByRole("button", { name: /new planned session/i }),
    );

    await user.type(screen.getByLabelText("Date"), "2026-03-13");
    await user.type(screen.getByLabelText("Time"), "07:30");
    // Strength is the default sport; the exercise fieldset is visible.
    await user.click(screen.getByRole("button", { name: /add exercise/i }));

    await user.type(
      screen.getByRole("textbox", { name: "Exercise 1" }),
      "Squat",
    );
    const sets = screen.getByLabelText("Exercise 1 planned sets");
    await user.clear(sets);
    await user.type(sets, "5");
    const reps = screen.getByLabelText("Exercise 1 planned reps");
    await user.clear(reps);
    await user.type(reps, "5");

    await user.click(
      screen.getByRole("button", { name: /create planned session/i }),
    );

    const stored = await repositories.planned.list();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.sport).toBe("strength");
    expect(stored[0]?.plannedExercises).toEqual([
      { exercise: "Squat", plannedSets: 5, plannedReps: 5 },
    ]);
  });

  it("groups each session under its scheduled date (Requirement 8.4)", async () => {
    const repositories = makeRepositories();
    await repositories.planned.create({
      date: "2026-03-12",
      time: "18:00",
      sport: "running",
      participants: [],
    });
    await repositories.planned.create({
      date: "2026-03-14",
      time: "09:00",
      sport: "tennis",
      participants: [],
    });
    renderManager(repositories);

    // One date heading per distinct scheduled date, each grouping its own
    // session. Heading text is locale-formatted, so we assert on the session
    // content within each group rather than the localized heading string.
    const headings = await screen.findAllByRole("heading", { level: 4 });
    expect(headings).toHaveLength(2);
    const firstGroup = headings[0].parentElement as HTMLElement;
    expect(within(firstGroup).getByText(/running/i)).toBeInTheDocument();
    const secondGroup = headings[1].parentElement as HTMLElement;
    expect(within(secondGroup).getByText(/tennis/i)).toBeInTheDocument();
  });

  it("validates the date before creating when the form is submitted", async () => {
    const { repositories } = renderManager();

    await userEvent.click(
      await screen.findByRole("button", { name: /new planned session/i }),
    );

    // fireEvent.submit bypasses native required-field constraint validation,
    // exercising the component's own guard directly.
    const form = screen.getByRole("form", { name: /new planned session/i });
    fireEvent.submit(form);

    expect(
      await screen.findByText(/choose a date before saving/i),
    ).toBeInTheDocument();
    expect(await repositories.planned.list()).toHaveLength(0);
  });

  it("edits an existing planned session", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await repositories.planned.create({
      date: "2026-03-12",
      time: "18:00",
      sport: "running",
      participants: [],
    });
    renderManager(repositories);

    await user.click(await screen.findByRole("button", { name: /^edit$/i }));

    const timeField = screen.getByLabelText("Time");
    await user.clear(timeField);
    await user.type(timeField, "19:30");

    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(async () => {
      const stored = await repositories.planned.list();
      expect(stored[0]?.time).toBe("19:30");
    });
  });

  describe("delete", () => {
    beforeEach(() => {
      vi.spyOn(window, "confirm").mockReturnValue(true);
    });
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("deletes a planned session after confirmation", async () => {
      const user = userEvent.setup();
      const repositories = makeRepositories();
      await repositories.planned.create({
        date: "2026-03-12",
        time: "18:00",
        sport: "tennis",
        participants: [],
      });
      renderManager(repositories);

      await user.click(
        await screen.findByRole("button", { name: /delete/i }),
      );

      await waitFor(async () =>
        expect(await repositories.planned.list()).toHaveLength(0),
      );
      expect(screen.getByText(/no planned sessions yet/i)).toBeInTheDocument();
    });
  });

  it("keeps the session when deletion is not confirmed", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await repositories.planned.create({
      date: "2026-03-12",
      time: "18:00",
      sport: "football",
      participants: [],
    });
    renderManager(repositories);

    await user.click(await screen.findByRole("button", { name: /delete/i }));

    expect(await repositories.planned.list()).toHaveLength(1);
    vi.restoreAllMocks();
  });
});
