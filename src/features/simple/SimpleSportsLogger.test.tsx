/**
 * Component tests for the simple sports logger.
 *
 * The logger is driven against an in-memory {@link IActivityRepository}
 * injected through {@link RepositoriesProvider}, so the tests exercise the real
 * save path through {@link useActivities} without touching Dexie (Requirement
 * 12.3). They cover the Football/Tennis presets and custom-sport entry
 * (Requirement 12.1), capturing sport/nature/duration/RPE/note and persisting a
 * `simple` {@link ActivityRecord} (Requirements 12.2, 12.3).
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
import { SimpleSportsLogger } from "./SimpleSportsLogger";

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
  return render(<SimpleSportsLogger initialDate={initialDate} />, {
    wrapper: Wrapper,
  });
}

describe("SimpleSportsLogger", () => {
  it("saves a preset-sport match as a simple ActivityRecord", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    await user.selectOptions(screen.getByLabelText(/^sport$/i), "tennis");
    await user.selectOptions(screen.getByLabelText(/^nature$/i), "match");
    await user.type(screen.getByLabelText(/duration in minutes/i), "90");
    await user.type(screen.getByLabelText(/rpe/i), "6");
    await user.type(screen.getByLabelText(/^note$/i), "Felt strong");

    await user.click(screen.getByRole("button", { name: /save session/i }));

    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());

    const saved = await repositories.activities.list({ sport: "tennis" });
    expect(saved).toHaveLength(1);
    const record = saved[0]!;
    expect(record.sport).toBe("tennis");
    expect(record.date).toBe("2026-03-20");
    expect(record.durationMin).toBe(90);
    expect(record.rpe).toBe(6);
    expect(record.payload).toEqual({
      kind: "simple",
      nature: "match",
      note: "Felt strong",
    });
  });

  it("offers Football and Tennis presets", () => {
    const repositories = makeRepositories();
    renderLogger(repositories);

    const select = screen.getByLabelText(/^sport$/i) as HTMLSelectElement;
    const values = Array.from(select.options).map((o) => o.value);
    expect(values).toContain("football");
    expect(values).toContain("tennis");
  });

  it("lets the user enter and save a custom sport", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    await user.selectOptions(screen.getByLabelText(/^sport$/i), "__custom__");
    await user.type(
      screen.getByLabelText(/custom sport name/i),
      "Basketball",
    );
    await user.type(screen.getByLabelText(/duration in minutes/i), "45");

    await user.click(screen.getByRole("button", { name: /save session/i }));

    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());

    const saved = await repositories.activities.list({ sport: "Basketball" });
    expect(saved).toHaveLength(1);
    const record = saved[0]!;
    expect(record.sport).toBe("Basketball");
    expect(record.payload).toEqual({ kind: "simple", nature: "training" });
  });

  it("omits an empty note from the saved payload", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    await user.type(screen.getByLabelText(/duration in minutes/i), "60");
    await user.click(screen.getByRole("button", { name: /save session/i }));

    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());

    const saved = await repositories.activities.list({ sport: "football" });
    expect(saved).toHaveLength(1);
    expect(saved[0]!.payload).toEqual({ kind: "simple", nature: "training" });
    expect(saved[0]!.payload).not.toHaveProperty("note");
  });

  it("disables saving until a custom sport name is entered", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderLogger(repositories);

    const saveButton = screen.getByRole("button", { name: /save session/i });
    // A preset is selected by default, so saving is enabled.
    expect(saveButton).toBeEnabled();

    await user.selectOptions(screen.getByLabelText(/^sport$/i), "__custom__");
    expect(saveButton).toBeDisabled();

    await user.type(screen.getByLabelText(/custom sport name/i), "Padel");
    expect(saveButton).toBeEnabled();
  });
});
