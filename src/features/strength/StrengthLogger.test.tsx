/**
 * Component tests for the strength logger.
 *
 * The logger is driven against an in-memory {@link IActivityRepository}
 * injected through {@link RepositoriesProvider}, so the tests exercise the real
 * save path through {@link useActivities} without touching Dexie (Requirement
 * 10.6).
 *
 * The logger defaults to a compact single-row entry per exercise (Sets / Reps /
 * kg). These tests cover: saving a compact exercise expanded to the backing
 * `{ weightKg, reps }[]` set array (so the stored shape stays compatible), the
 * optional "Split sets" per-set mode for pyramids, the one-line previous
 * summary, loading a split, and "Copy last workout".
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
  it("defaults each exercise to a compact Sets / Reps / kg row", () => {
    renderLogger(makeRepositories());

    expect(
      screen.getByLabelText(/exercise 1 number of sets/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/exercise 1 reps/i)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/exercise 1 weight in kilograms/i),
    ).toBeInTheDocument();
    // No per-set rows are shown by default.
    expect(
      screen.queryByLabelText(/exercise 1 set 1 weight in kilograms/i),
    ).not.toBeInTheDocument();
  });

  it("expands a compact exercise into the backing set array on save", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    await user.type(screen.getByLabelText(/exercise 1 name/i), "Squat");

    const sets = screen.getByLabelText(/exercise 1 number of sets/i);
    await user.clear(sets);
    await user.type(sets, "3");
    const reps = screen.getByLabelText(/exercise 1 reps/i);
    await user.clear(reps);
    await user.type(reps, "10");
    await user.type(screen.getByLabelText(/exercise 1 weight in kilograms/i), "60");

    await user.type(screen.getByLabelText(/duration/i), "60");
    await user.type(screen.getByLabelText(/^rpe/i), "8");

    await user.click(screen.getByRole("button", { name: /save session/i }));

    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());

    const saved = await repositories.activities.list({ sport: "strength" });
    expect(saved).toHaveLength(1);
    const record = saved[0]!;
    expect(record.durationMin).toBe(60);
    expect(record.rpe).toBe(8);
    // 3 × 10 @ 60 kg becomes three identical sets, so volume and set count
    // match exactly what the per-set form would have stored.
    expect(record.payload).toEqual({
      kind: "strength",
      exercises: [
        {
          exercise: "Squat",
          sets: [
            { weightKg: 60, reps: 10 },
            { weightKg: 60, reps: 10 },
            { weightKg: 60, reps: 10 },
          ],
        },
      ],
    });
  });

  it("disables saving until a named exercise has reps and weight", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    const saveButton = screen.getByRole("button", { name: /save session/i });
    expect(saveButton).toBeDisabled();

    await user.type(screen.getByLabelText(/exercise 1 name/i), "Bench press");
    // Name alone is not enough; weight is still blank in compact mode.
    const reps = screen.getByLabelText(/exercise 1 reps/i);
    await user.clear(reps);
    await user.type(reps, "8");
    expect(saveButton).toBeDisabled();

    await user.type(screen.getByLabelText(/exercise 1 weight in kilograms/i), "80");

    expect(saveButton).toBeEnabled();
  });

  it("splits a compact exercise into per-set rows and saves distinct sets", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    await user.type(screen.getByLabelText(/exercise 1 name/i), "Deadlift");

    // Seed compact values, then split into per-set rows.
    const compactSets = screen.getByLabelText(/exercise 1 number of sets/i);
    await user.clear(compactSets);
    await user.type(compactSets, "2");
    const compactReps = screen.getByLabelText(/exercise 1 reps/i);
    await user.clear(compactReps);
    await user.type(compactReps, "5");
    await user.type(screen.getByLabelText(/exercise 1 weight in kilograms/i), "100");

    await user.click(screen.getByRole("button", { name: /split sets/i }));

    // Two set rows appear, pre-seeded from the compact values.
    expect(
      screen.getByLabelText(/exercise 1 set 1 weight in kilograms/i),
    ).toHaveValue(100);
    const set2Weight = screen.getByLabelText(
      /exercise 1 set 2 weight in kilograms/i,
    );
    expect(set2Weight).toHaveValue(100);

    // Pyramid: change the second set to a heavier weight.
    await user.clear(set2Weight);
    await user.type(set2Weight, "110");

    await user.click(screen.getByRole("button", { name: /save session/i }));

    await waitFor(async () => {
      const saved = await repositories.activities.list({ sport: "strength" });
      expect(saved).toHaveLength(1);
    });
    const record = (await repositories.activities.list({ sport: "strength" }))[0]!;
    expect(record.payload).toEqual({
      kind: "strength",
      exercises: [
        {
          exercise: "Deadlift",
          sets: [
            { weightKg: 100, reps: 5 },
            { weightKg: 110, reps: 5 },
          ],
        },
      ],
    });
  });

  it("collapses per-set rows back to a compact row", async () => {
    const user = userEvent.setup();
    renderLogger(makeRepositories());

    await user.type(screen.getByLabelText(/exercise 1 name/i), "Row");
    await user.click(screen.getByRole("button", { name: /split sets/i }));
    expect(
      screen.getByLabelText(/exercise 1 set 1 weight in kilograms/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /combine sets/i }));
    expect(
      screen.getByLabelText(/exercise 1 number of sets/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/exercise 1 set 1 weight in kilograms/i),
    ).not.toBeInTheDocument();
  });

  it("shows the previous session as a one-line summary", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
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
              { weightKg: 140, reps: 3 },
              { weightKg: 140, reps: 3 },
            ],
          },
        ],
      },
    });

    renderLogger(repositories, "2026-03-20");

    const exerciseItem = screen
      .getByLabelText(/exercise 1 name/i)
      .closest("li") as HTMLElement;
    await user.type(
      within(exerciseItem).getByLabelText(/exercise 1 name/i),
      "Deadlift",
    );

    await waitFor(() =>
      expect(within(exerciseItem).getByText(/last/i)).toBeInTheDocument(),
    );
    expect(
      within(exerciseItem).getByText(/3 × 3 @ 140 kg/),
    ).toBeInTheDocument();
  });

  it("reports no previous session when the exercise has no history", async () => {
    const user = userEvent.setup();
    renderLogger(makeRepositories());

    await user.type(screen.getByLabelText(/exercise 1 name/i), "Overhead press");

    await waitFor(() =>
      expect(screen.getByText(/no previous session logged/i)).toBeInTheDocument(),
    );
  });

  it("pre-fills compact Sets / Reps from a chosen split", async () => {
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

    expect(screen.getByLabelText(/exercise 1 name/i)).toHaveValue("Bench Press");
    expect(screen.getByLabelText(/exercise 2 name/i)).toHaveValue(
      "Overhead Press",
    );
    // Each exercise opens compact with the template's default sets and reps.
    expect(screen.getByLabelText(/exercise 1 number of sets/i)).toHaveValue(3);
    expect(screen.getByLabelText(/exercise 1 reps/i)).toHaveValue(8);
    expect(screen.getByLabelText(/exercise 2 number of sets/i)).toHaveValue(2);
    expect(screen.getByLabelText(/exercise 2 reps/i)).toHaveValue(10);
    // No per-set rows by default.
    expect(
      screen.queryByLabelText(/exercise 1 set 1 weight in kilograms/i),
    ).not.toBeInTheDocument();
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
      screen.getByLabelText(/exercise 1 weight in kilograms/i),
      "100",
    );
    await user.click(screen.getByRole("button", { name: /save session/i }));

    await waitFor(async () => {
      const saved = await repositories.activities.list({ sport: "strength" });
      expect(saved).toHaveLength(1);
    });
    const saved = await repositories.activities.list({ sport: "strength" });
    expect(saved[0]?.templateName).toBe("Push");
    // Default sets (1) × reps (8) @ 100 kg → one set.
    expect(saved[0]?.payload).toEqual({
      kind: "strength",
      exercises: [{ exercise: "Bench Press", sets: [{ weightKg: 100, reps: 8 }] }],
    });
  });

  it("shows the exercise's last logged weight and reps as compact placeholders", async () => {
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
        screen.getByLabelText(/exercise 1 weight in kilograms/i),
      ).toHaveAttribute("placeholder", "90"),
    );
  });

  it("copies the last workout into the compact fields with one click", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await repositories.activities.create({
      date: "2026-03-10",
      sport: "strength",
      durationMin: 55,
      rpe: 8,
      templateId: "tpl-push",
      templateName: "Push",
      payload: {
        kind: "strength",
        exercises: [
          {
            exercise: "Bench Press",
            sets: [
              { weightKg: 100, reps: 5 },
              { weightKg: 100, reps: 5 },
              { weightKg: 100, reps: 5 },
            ],
          },
        ],
      },
    });
    await repositories.templates.create({
      name: "Push",
      exercises: [{ exerciseName: "Bench Press", defaultSets: 1, targetReps: 8 }],
    });
    renderLogger(repositories, "2026-03-20");

    await user.click(await screen.findByRole("button", { name: "Push" }));

    const copyButton = screen.getByRole("button", {
      name: /copy last workout/i,
    });
    await waitFor(() => expect(copyButton).toBeEnabled());
    await user.click(copyButton);

    // The compact row is filled from the last session's summary (3 × 5 @ 100).
    await waitFor(() =>
      expect(screen.getByLabelText(/exercise 1 number of sets/i)).toHaveValue(3),
    );
    expect(screen.getByLabelText(/exercise 1 reps/i)).toHaveValue(5);
    expect(screen.getByLabelText(/exercise 1 weight in kilograms/i)).toHaveValue(
      100,
    );
  });

  it("disables copy last workout when no prior session exists", async () => {
    const user = userEvent.setup();
    renderLogger(makeRepositories());

    await user.type(screen.getByLabelText(/exercise 1 name/i), "Brand New Lift");
    expect(
      screen.getByRole("button", { name: /copy last workout/i }),
    ).toBeDisabled();
  });
});
