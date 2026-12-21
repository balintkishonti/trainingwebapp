/**
 * Component tests for the strength logger.
 *
 * The logger is driven against an in-memory {@link IActivityRepository}
 * injected through {@link RepositoriesProvider}, so the tests exercise the real
 * save path through {@link useActivities} without touching Dexie (Requirement
 * 10.6). They cover adding per-exercise sets and persisting an
 * {@link ActivityRecord} with a strength payload (Requirements 10.2, 10.6) and
 * the previous-best-set guidance (Requirement 10.3).
 */

import { describe, expect, it } from "vitest";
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
import { StrengthLogger } from "./StrengthLogger";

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
  return render(<StrengthLogger initialDate={initialDate} />, {
    wrapper: Wrapper,
  });
}

describe("StrengthLogger", () => {
  it("saves a session with multiple sets as a strength ActivityRecord", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    await user.type(
      screen.getByLabelText(/exercise 1 name/i),
      "Squat",
    );
    await user.type(
      screen.getByLabelText(/exercise 1 set 1 weight in kilograms/i),
      "100",
    );
    await user.type(screen.getByLabelText(/exercise 1 set 1 reps/i), "5");

    await user.click(screen.getByRole("button", { name: /add set/i }));
    await user.type(
      screen.getByLabelText(/exercise 1 set 2 weight in kilograms/i),
      "105",
    );
    await user.type(screen.getByLabelText(/exercise 1 set 2 reps/i), "3");

    await user.type(screen.getByLabelText(/duration/i), "60");
    await user.type(screen.getByLabelText(/rpe/i), "8");

    await user.click(screen.getByRole("button", { name: /save session/i }));

    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());

    const saved = await repositories.activities.list({ sport: "strength" });
    expect(saved).toHaveLength(1);
    const record = saved[0]!;
    expect(record.sport).toBe("strength");
    expect(record.date).toBe("2026-03-20");
    expect(record.durationMin).toBe(60);
    expect(record.rpe).toBe(8);
    expect(record.payload).toEqual({
      kind: "strength",
      exercises: [
        {
          exercise: "Squat",
          sets: [
            { weightKg: 100, reps: 5 },
            { weightKg: 105, reps: 3 },
          ],
        },
      ],
    });
  });

  it("disables saving until a named exercise has a valid set", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    const saveButton = screen.getByRole("button", { name: /save session/i });
    expect(saveButton).toBeDisabled();

    await user.type(screen.getByLabelText(/exercise 1 name/i), "Bench press");
    expect(saveButton).toBeDisabled();

    await user.type(
      screen.getByLabelText(/exercise 1 set 1 weight in kilograms/i),
      "80",
    );
    await user.type(screen.getByLabelText(/exercise 1 set 1 reps/i), "8");

    expect(saveButton).toBeEnabled();
  });

  it("shows the best set from the most recent prior session for an exercise", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    // Older session: lighter.
    await repositories.activities.create({
      date: "2026-03-01",
      sport: "strength",
      durationMin: 50,
      rpe: 7,
      payload: {
        kind: "strength",
        exercises: [{ exercise: "Deadlift", sets: [{ weightKg: 120, reps: 5 }] }],
      },
    });
    // Most recent prior session: heaviest best set should win.
    await repositories.activities.create({
      date: "2026-03-10",
      sport: "strength",
      durationMin: 55,
      rpe: 8,
      payload: {
        kind: "strength",
        exercises: [
          {
            exercise: "Deadlift",
            sets: [
              { weightKg: 140, reps: 3 },
              { weightKg: 130, reps: 5 },
            ],
          },
        ],
      },
    });

    renderLogger(repositories, "2026-03-20");

    const exerciseItem = screen
      .getByLabelText(/exercise 1 name/i)
      .closest("li") as HTMLElement;

    await user.type(within(exerciseItem).getByLabelText(/exercise 1 name/i), "Deadlift");

    await waitFor(() =>
      expect(within(exerciseItem).getByText(/previous best/i)).toBeInTheDocument(),
    );
    expect(within(exerciseItem).getByText(/140 kg × 3/)).toBeInTheDocument();
  });

  it("reports no previous session when the exercise has no history", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    await user.type(screen.getByLabelText(/exercise 1 name/i), "Overhead press");

    await waitFor(() =>
      expect(screen.getByText(/no previous session logged/i)).toBeInTheDocument(),
    );
  });

  it("pre-fills exercises and set rows when a split is chosen", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await repositories.templates.create({
      name: "Push",
      exercises: [
        { exerciseName: "Bench Press", defaultSets: 3, targetReps: 8 },
        { exerciseName: "Overhead Press", defaultSets: 2, targetReps: 10 },
      ],
    });
    renderLogger(repositories);

    await user.click(await screen.findByRole("button", { name: "Push" }));

    // Both template exercises are loaded with their names pre-filled.
    expect(screen.getByLabelText(/exercise 1 name/i)).toHaveValue("Bench Press");
    expect(screen.getByLabelText(/exercise 2 name/i)).toHaveValue("Overhead Press");

    // The first exercise has its three default set rows ready to log.
    expect(
      screen.getByLabelText(/exercise 1 set 3 weight in kilograms/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/exercise 1 set 4 weight in kilograms/i),
    ).not.toBeInTheDocument();
    // The second exercise has its two default set rows.
    expect(
      screen.getByLabelText(/exercise 2 set 2 weight in kilograms/i),
    ).toBeInTheDocument();
  });

  it("saves the chosen split name on the activity record", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await repositories.templates.create({
      name: "Push",
      exercises: [{ exerciseName: "Bench Press", defaultSets: 1, targetReps: 8 }],
    });
    renderLogger(repositories);

    await user.click(await screen.findByRole("button", { name: "Push" }));
    await user.type(
      screen.getByLabelText(/exercise 1 set 1 weight in kilograms/i),
      "100",
    );
    await user.type(screen.getByLabelText(/exercise 1 set 1 reps/i), "8");
    await user.click(screen.getByRole("button", { name: /save session/i }));

    await waitFor(async () => {
      const saved = await repositories.activities.list({ sport: "strength" });
      expect(saved).toHaveLength(1);
    });
    const saved = await repositories.activities.list({ sport: "strength" });
    expect(saved[0]?.templateName).toBe("Push");
  });

  it("shows the exercise's last logged weight and reps as the set placeholder", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await repositories.activities.create({
      date: "2026-03-01",
      sport: "strength",
      durationMin: 50,
      rpe: 7,
      payload: {
        kind: "strength",
        exercises: [
          { exercise: "Bench Press", sets: [{ weightKg: 90, reps: 6 }] },
        ],
      },
    });
    await repositories.templates.create({
      name: "Push",
      exercises: [{ exerciseName: "Bench Press", defaultSets: 1, targetReps: 8 }],
    });
    renderLogger(repositories, "2026-03-20");

    await user.click(await screen.findByRole("button", { name: "Push" }));

    await waitFor(() =>
      expect(
        screen.getByLabelText(/exercise 1 set 1 weight in kilograms/i),
      ).toHaveAttribute("placeholder", "90"),
    );
    expect(
      screen.getByLabelText(/exercise 1 set 1 reps/i),
    ).toHaveAttribute("placeholder", "6");
  });
});
