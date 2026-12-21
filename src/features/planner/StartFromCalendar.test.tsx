/**
 * Component tests for the start-from-calendar flow
 * (Requirements 9.1, 9.2, 9.3, 9.4).
 *
 * The flow is driven against in-memory repositories injected through
 * {@link RepositoriesProvider}, proving it pre-populates the logger from the
 * plan, shows a per-participant view for shared sessions, and saves a completed
 * {@link ActivityRecord} owned by the recorder purely through the repository
 * interface (Requirement 3.3).
 */

import { describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import type { PlannedSession } from "../../domain/types";
import { RepositoriesProvider, type Repositories } from "../../hooks";
import {
  InMemoryActivityRepository,
  InMemoryGoalRepository,
  InMemoryPlannedSessionRepository,
  InMemoryTemplateRepository,
  InMemoryWeeklyGoalRepository,
} from "../../test/inMemoryRepositories";
import { StartFromCalendar } from "./StartFromCalendar";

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

function renderFlow(
  planned: PlannedSession,
  repositories: Repositories = makeRepositories(),
) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <RepositoriesProvider repositories={repositories}>
        {children}
      </RepositoriesProvider>
    );
  }
  return {
    repositories,
    ...render(<StartFromCalendar planned={planned} />, { wrapper: Wrapper }),
  };
}

function makePlanned(overrides: Partial<PlannedSession> = {}): PlannedSession {
  return {
    id: "plan-1",
    createdAt: "2026-03-01T00:00:00.000Z",
    userId: "local-user",
    userName: "Local User",
    date: "2026-03-12",
    time: "18:00",
    sport: "strength",
    participants: [],
    plannedExercises: [
      { exercise: "Squat", plannedSets: 2, plannedReps: 5 },
    ],
    ...overrides,
  };
}

describe("StartFromCalendar", () => {
  it("pre-populates the logger with the planned exercises and set rows (Req. 9.1, 9.2)", () => {
    renderFlow(makePlanned());

    // The planned exercise name is seeded into the first exercise field.
    expect(screen.getByLabelText("Exercise 1 name")).toHaveValue("Squat");

    // Two planned sets become two set rows, each carrying the planned reps.
    expect(
      screen.getByLabelText("Exercise 1 set 1 reps"),
    ).toHaveValue(5);
    expect(
      screen.getByLabelText("Exercise 1 set 2 reps"),
    ).toHaveValue(5);
  });

  it("saves a completed activity owned by the recorder with sourcePlannedId (Req. 9.4)", async () => {
    const user = userEvent.setup();
    const { repositories } = renderFlow(makePlanned());

    await user.type(screen.getByLabelText("Exercise 1 set 1 weight in kilograms"), "100");
    await user.click(
      screen.getByRole("button", { name: /save session/i }),
    );

    await waitFor(async () => {
      const stored = await repositories.activities.list();
      expect(stored).toHaveLength(1);
    });

    const [record] = await repositories.activities.list();
    expect(record.sport).toBe("strength");
    expect(record.date).toBe("2026-03-12");
    expect(record.sourcePlannedId).toBe("plan-1");
    expect(record.userId).toBe("local-user");
    expect(record.payload).toMatchObject({
      kind: "strength",
      exercises: [
        { exercise: "Squat", sets: [{ weightKg: 100, reps: 5 }] },
      ],
    });
  });

  it("shows a per-participant logging view for a shared plan (Req. 9.3)", async () => {
    const user = userEvent.setup();
    renderFlow(
      makePlanned({
        participants: [{ userId: "alex", userName: "Alex" }],
      }),
    );

    const tablist = screen.getByRole("tablist", { name: /participant logs/i });
    const tabs = within(tablist).getAllByRole("tab");
    expect(tabs).toHaveLength(2);
    expect(tabs[0]).toHaveTextContent(/Local User \(you\)/);
    expect(tabs[1]).toHaveTextContent("Alex");

    // Switching to the other participant shows that participant's own log.
    await user.click(tabs[1]);
    expect(
      screen.getByRole("tabpanel", { name: /alex log/i }),
    ).toBeInTheDocument();
  });

  it("records each participant's results independently (Req. 9.3)", async () => {
    const user = userEvent.setup();
    renderFlow(
      makePlanned({
        participants: [{ userId: "alex", userName: "Alex" }],
      }),
    );

    // Enter a weight for the recorder on the first tab.
    await user.type(
      screen.getByLabelText("Exercise 1 set 1 weight in kilograms"),
      "100",
    );

    // Switch to Alex; the field is independent and starts empty.
    const tablist = screen.getByRole("tablist", { name: /participant logs/i });
    const tabs = within(tablist).getAllByRole("tab");
    await user.click(tabs[1]);
    const alexWeight = screen.getByLabelText(
      "Exercise 1 set 1 weight in kilograms",
    );
    expect(alexWeight).toHaveValue(null);
    await user.type(alexWeight, "80");

    // Returning to the recorder keeps their earlier entry.
    await user.click(tabs[0]);
    expect(
      screen.getByLabelText("Exercise 1 set 1 weight in kilograms"),
    ).toHaveValue(100);
  });

  it("supports a plan with no planned exercises by offering an empty exercise row", async () => {
    const user = userEvent.setup();
    const { repositories } = renderFlow(
      makePlanned({ plannedExercises: [] }),
    );

    expect(screen.getByLabelText("Exercise 1 name")).toHaveValue("");

    await user.type(screen.getByLabelText("Exercise 1 name"), "Bench");
    await user.type(
      screen.getByLabelText("Exercise 1 set 1 weight in kilograms"),
      "60",
    );
    await user.type(screen.getByLabelText("Exercise 1 set 1 reps"), "8");
    await user.click(screen.getByRole("button", { name: /save session/i }));

    await waitFor(async () => {
      expect(await repositories.activities.list()).toHaveLength(1);
    });
    const [record] = await repositories.activities.list();
    expect(record.payload).toMatchObject({
      kind: "strength",
      exercises: [{ exercise: "Bench", sets: [{ weightKg: 60, reps: 8 }] }],
    });
  });
});
