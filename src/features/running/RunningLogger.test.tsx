/**
 * Component tests for the running logger.
 *
 * The logger is driven against an in-memory {@link IActivityRepository}
 * injected through {@link RepositoriesProvider}, so the tests exercise the real
 * save path through {@link useActivities} without touching Dexie (Requirement
 * 11.4). They cover recording distance/hh:mm:ss duration/date/RPE/run type and
 * persisting a `running` {@link ActivityRecord} (Requirements 11.1, 11.4), the
 * live average pace (Requirement 11.2), and the pace-unavailable state at zero
 * distance (Requirement 11.3).
 */

import { describe, expect, it } from "vitest";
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
import { RunningLogger } from "./RunningLogger";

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

function renderLogger(repositories: Repositories, initialDate = "2026-03-20") {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <RepositoriesProvider repositories={repositories}>
        {children}
      </RepositoriesProvider>
    );
  }
  return render(<RunningLogger initialDate={initialDate} />, {
    wrapper: Wrapper,
  });
}

describe("RunningLogger", () => {
  it("saves a run as a running ActivityRecord with the entered details", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    await user.type(screen.getByLabelText(/distance in kilometres/i), "10");
    await user.type(screen.getByLabelText(/duration minutes/i), "50");
    await user.type(screen.getByLabelText(/duration seconds/i), "0");
    await user.selectOptions(screen.getByLabelText(/run type/i), "tempo");
    await user.type(screen.getByLabelText(/rpe/i), "7");

    await user.click(screen.getByRole("button", { name: /save run/i }));

    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());

    const saved = await repositories.activities.list({ sport: "running" });
    expect(saved).toHaveLength(1);
    const record = saved[0]!;
    expect(record.sport).toBe("running");
    expect(record.date).toBe("2026-03-20");
    expect(record.durationMin).toBe(50);
    expect(record.rpe).toBe(7);
    expect(record.payload).toEqual({
      kind: "running",
      distanceKm: 10,
      durationSec: 3000,
      runType: "tempo",
    });
  });

  it("shows the live average pace in minutes per km", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    await user.type(screen.getByLabelText(/distance in kilometres/i), "10");
    await user.type(screen.getByLabelText(/duration minutes/i), "50");

    // 50 min over 10 km = 5:00 /km.
    await waitFor(() =>
      expect(screen.getByTestId("pace-value")).toHaveTextContent("5:00 /km"),
    );
  });

  it("indicates pace is unavailable when distance is zero", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    // Enter a duration but a zero distance: pace must be unavailable.
    await user.type(screen.getByLabelText(/duration minutes/i), "30");
    await user.type(screen.getByLabelText(/distance in kilometres/i), "0");

    await waitFor(() =>
      expect(screen.getByTestId("pace-value")).toHaveTextContent(
        /pace unavailable/i,
      ),
    );
  });

  it("disables saving until a distance is entered", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    const saveButton = screen.getByRole("button", { name: /save run/i });
    expect(saveButton).toBeDisabled();

    await user.type(screen.getByLabelText(/distance in kilometres/i), "5");
    expect(saveButton).toBeEnabled();
  });
});
