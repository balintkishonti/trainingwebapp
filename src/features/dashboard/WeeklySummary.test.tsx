/**
 * Component tests for the dashboard weekly summary (Requirement 5.4).
 *
 * The panel is driven against an in-memory {@link IActivityRepository} injected
 * via {@link RepositoriesProvider}, exercising the real read path through
 * {@link useActivities} without touching Dexie (Requirement 3.3). A fixed `now`
 * selects a known ISO week so the totals are deterministic.
 */

import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import type { NewActivity } from "../../data/contracts";
import { RepositoriesProvider, type Repositories } from "../../hooks";
import {
  InMemoryActivityRepository,
  InMemoryGoalRepository,
  InMemoryPlannedSessionRepository,
  InMemoryTemplateRepository,
  InMemoryWeeklyGoalRepository,
} from "../../test/inMemoryRepositories";
import { WeeklySummary } from "./WeeklySummary";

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

function renderSummary(repositories: Repositories, now: Date) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <RepositoriesProvider repositories={repositories}>
        {children}
      </RepositoriesProvider>
    );
  }
  return render(<WeeklySummary now={now} />, { wrapper: Wrapper });
}

/**
 * Read a metric tile's value text by its accessible label.
 *
 * The value paragraph carries an `aria-label` equal to the metric label, so
 * `getByLabelText` targets the value (not the visible caption) unambiguously.
 */
function metricValue(label: string): string {
  return screen.getByLabelText(label).textContent ?? "";
}

// 2026-06-08 (Mon) .. 2026-06-14 (Sun) is one ISO week; `now` sits inside it.
const NOW = new Date("2026-06-10T12:00:00Z");

describe("WeeklySummary", () => {
  it("shows zero totals when there are no activities", async () => {
    const repositories = makeRepositories();
    renderSummary(repositories, NOW);

    await screen.findByText(/sport hours/i);
    expect(metricValue("Sport hours")).toMatch(/^0\.0/);
    expect(metricValue("Distance run")).toMatch(/^0\.0/);
    expect(metricValue("Sessions")).toBe("0");
    expect(metricValue("RPE load")).toBe("0");
  });

  it("totals hours, km, sessions, and RPE load within the current week (5.4)", async () => {
    const repositories = makeRepositories();
    const running: NewActivity = {
      date: "2026-06-09",
      sport: "running",
      durationMin: 30,
      rpe: 6,
      payload: { kind: "running", distanceKm: 5, durationSec: 1800, runType: "base" },
    };
    const strength: NewActivity = {
      date: "2026-06-11",
      sport: "strength",
      durationMin: 60,
      rpe: 8,
      payload: { kind: "strength", exercises: [] },
    };
    // Outside the current week: must not be counted.
    const lastWeek: NewActivity = {
      date: "2026-06-01",
      sport: "football",
      durationMin: 90,
      rpe: 7,
      payload: { kind: "simple", nature: "match" },
    };
    await repositories.activities.create(running);
    await repositories.activities.create(strength);
    await repositories.activities.create(lastWeek);

    renderSummary(repositories, NOW);

    await screen.findByText(/sport hours/i);
    // (30 + 60) / 60 = 1.5 hours.
    expect(metricValue("Sport hours")).toBe("1.5h");
    // Only the running session contributes distance.
    expect(metricValue("Distance run")).toBe("5.0km");
    expect(metricValue("Sessions")).toBe("2");
    // 30*6 + 60*8 = 180 + 480 = 660.
    expect(metricValue("RPE load")).toBe("660");
  });
});
