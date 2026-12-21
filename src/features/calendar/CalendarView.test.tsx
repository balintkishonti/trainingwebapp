/**
 * Component tests for the monthly/weekly calendar grid (Requirements 6.3, 6.4,
 * 7.4).
 *
 * The view reads completed activities, planned sessions, and calendar goals
 * through the {@link useActivities}, {@link usePlannedSessions}, and
 * {@link useGoals} hooks, backed here by in-memory repositories injected via
 * {@link RepositoriesProvider} (Requirement 3.3). The tests seed one record of
 * each kind on known dates and assert the grid draws the four visually distinct
 * categories — completed activity, planned session, private goal, and shared
 * goal — each with its own badge style, and that shared goals are set apart
 * from private ones (Requirements 6.3, 6.4, 7.4).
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
import { CalendarView } from "./CalendarView";
import { ENTRY_STYLES } from "./entryStyles";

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

function renderCalendar(repositories: Repositories, initialDate = "2026-03-15") {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <RepositoriesProvider repositories={repositories}>
        {children}
      </RepositoriesProvider>
    );
  }
  return render(
    <CalendarView initialDate={new Date(initialDate)} />,
    { wrapper: Wrapper },
  );
}

/**
 * Seed one record of each of the four kinds on distinct March 2026 dates that
 * all fall inside the visible month grid.
 */
async function seedAllFourKinds(repositories: Repositories) {
  await repositories.activities.create({
    date: "2026-03-10",
    sport: "running",
    durationMin: 40,
    rpe: 6,
    payload: { kind: "running", distanceKm: 8, durationSec: 2400, runType: "base" },
  });
  await repositories.planned.create({
    date: "2026-03-12",
    time: "18:00",
    sport: "strength",
    participants: [],
  });
  await repositories.goals.create({
    title: "Solo PR attempt",
    description: "",
    targetDate: "2026-03-18",
    sport: "tennis",
    visibility: "private",
    participants: [],
  });
  await repositories.goals.create({
    title: "Team marathon",
    description: "",
    targetDate: "2026-03-20",
    sport: "football",
    visibility: "shared",
    participants: [{ userId: "alex", userName: "Alex" }],
  });
}

describe("CalendarView", () => {
  it("renders all four calendar item kinds, each on its own date (Req. 6.3, 6.4, 7.4)", async () => {
    const repositories = makeRepositories();
    await seedAllFourKinds(repositories);
    renderCalendar(repositories);

    // One badge of each category appears exactly once.
    const activity = await screen.findByTestId("entry-activity");
    const planned = screen.getByTestId("entry-planned");
    const privateGoal = screen.getByTestId("entry-goal-private");
    const sharedGoal = screen.getByTestId("entry-goal-shared");

    expect(screen.getAllByTestId("entry-activity")).toHaveLength(1);
    expect(screen.getAllByTestId("entry-planned")).toHaveLength(1);
    expect(screen.getAllByTestId("entry-goal-private")).toHaveLength(1);
    expect(screen.getAllByTestId("entry-goal-shared")).toHaveLength(1);

    // Each entry is labelled with the record it represents.
    expect(activity).toHaveTextContent("running");
    expect(planned).toHaveTextContent("18:00 strength");
    expect(privateGoal).toHaveTextContent("Solo PR attempt");
    expect(sharedGoal).toHaveTextContent("Team marathon");
  });

  it("places each entry in the day cell matching its date", async () => {
    const repositories = makeRepositories();
    await seedAllFourKinds(repositories);
    renderCalendar(repositories);

    await screen.findByTestId("entry-activity");

    const cellFor = (date: string) =>
      document.querySelector(`[data-testid="day-cell"][data-date="${date}"]`) as HTMLElement;

    expect(
      within(cellFor("2026-03-10")).getByTestId("entry-activity"),
    ).toBeInTheDocument();
    expect(
      within(cellFor("2026-03-12")).getByTestId("entry-planned"),
    ).toBeInTheDocument();
    expect(
      within(cellFor("2026-03-18")).getByTestId("entry-goal-private"),
    ).toBeInTheDocument();
    expect(
      within(cellFor("2026-03-20")).getByTestId("entry-goal-shared"),
    ).toBeInTheDocument();
  });

  it("draws each category with a distinct badge style (Req. 6.3, 6.4)", async () => {
    const repositories = makeRepositories();
    await seedAllFourKinds(repositories);
    renderCalendar(repositories);

    const activity = await screen.findByTestId("entry-activity");
    const planned = screen.getByTestId("entry-planned");
    const privateGoal = screen.getByTestId("entry-goal-private");
    const sharedGoal = screen.getByTestId("entry-goal-shared");

    // Each badge carries its category's styling, so the four are told apart.
    // Completed activities stay emerald; planned stay sky; both goal kinds sit
    // in the amber/gold milestone family, with the shared goal set apart by a
    // dashed border rather than a different hue.
    expect(activity.className).toContain("emerald");
    expect(planned.className).toContain("sky");
    expect(privateGoal.className).toContain("amber");
    expect(sharedGoal.className).toContain("amber");
    expect(sharedGoal.className).toContain("dashed");
    expect(privateGoal.className).not.toContain("dashed");

    // The four class sets are all different from one another.
    const classes = [
      activity.className,
      planned.className,
      privateGoal.className,
      sharedGoal.className,
    ];
    expect(new Set(classes).size).toBe(4);
  });

  it("visually distinguishes a shared goal from a private goal (Req. 6.4, 7.4)", async () => {
    const repositories = makeRepositories();
    await seedAllFourKinds(repositories);
    renderCalendar(repositories);

    const privateGoal = await screen.findByTestId("entry-goal-private");
    const sharedGoal = screen.getByTestId("entry-goal-shared");

    // Both goals share the amber/gold milestone family but differ in shade,
    // and the shared badge is further set apart with a dashed border.
    expect(privateGoal.className).not.toEqual(sharedGoal.className);
    expect(sharedGoal.className).toContain("border-dashed");
    expect(privateGoal.className).not.toContain("border-dashed");

    // Their titles identify them in the legend tooltip too.
    expect(privateGoal.getAttribute("title")).toContain(
      ENTRY_STYLES["goal-private"].legendLabel,
    );
    expect(sharedGoal.getAttribute("title")).toContain(
      ENTRY_STYLES["goal-shared"].legendLabel,
    );
  });

  it("shows a legend naming all four categories (Req. 6.3, 6.4)", async () => {
    const repositories = makeRepositories();
    await seedAllFourKinds(repositories);
    renderCalendar(repositories);

    await screen.findByTestId("entry-activity");

    expect(screen.getByText(ENTRY_STYLES.activity.legendLabel)).toBeInTheDocument();
    expect(screen.getByText(ENTRY_STYLES.planned.legendLabel)).toBeInTheDocument();
    expect(
      screen.getByText(ENTRY_STYLES["goal-private"].legendLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(ENTRY_STYLES["goal-shared"].legendLabel),
    ).toBeInTheDocument();
  });

  it("opens a detail dialog with the record's data when an entry is clicked", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await seedAllFourKinds(repositories);
    renderCalendar(repositories);

    const activity = await screen.findByTestId("entry-activity");
    await user.click(activity);

    const dialog = await screen.findByTestId("entry-detail");
    // Shows the category, sport, RPE, and running distance of the activity.
    expect(within(dialog).getByText("Completed activity")).toBeInTheDocument();
    expect(within(dialog).getByText("Running")).toBeInTheDocument();
    expect(within(dialog).getByText("6 / 10")).toBeInTheDocument();
    expect(within(dialog).getByText("8 km")).toBeInTheDocument();
  });

  it("deletes the completed activity after confirmation and refreshes the grid", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await seedAllFourKinds(repositories);
    renderCalendar(repositories);

    await user.click(await screen.findByTestId("entry-activity"));
    const dialog = await screen.findByTestId("entry-detail");

    // Delete requires an explicit confirmation step.
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await user.click(
      within(dialog).getByRole("button", { name: "Confirm delete" }),
    );

    // The dialog closes and the activity badge is gone from the grid.
    await waitFor(() =>
      expect(screen.queryByTestId("entry-detail")).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("entry-activity")).not.toBeInTheDocument(),
    );
    // The record was removed from the repository, not just the view.
    expect(await repositories.activities.list()).toHaveLength(0);
  });

  it("deletes a planned session through the planned repository", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await seedAllFourKinds(repositories);
    renderCalendar(repositories);

    await user.click(await screen.findByTestId("entry-planned"));
    const dialog = await screen.findByTestId("entry-detail");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await user.click(
      within(dialog).getByRole("button", { name: "Confirm delete" }),
    );

    await waitFor(() =>
      expect(screen.queryByTestId("entry-planned")).not.toBeInTheDocument(),
    );
    expect(await repositories.planned.list()).toHaveLength(0);
  });

  it("deletes a goal through the goal repository", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await seedAllFourKinds(repositories);
    renderCalendar(repositories);

    await user.click(await screen.findByTestId("entry-goal-shared"));
    const dialog = await screen.findByTestId("entry-detail");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await user.click(
      within(dialog).getByRole("button", { name: "Confirm delete" }),
    );

    await waitFor(() =>
      expect(screen.queryByTestId("entry-goal-shared")).not.toBeInTheDocument(),
    );
    // Only the shared goal was deleted; the private one remains.
    const remaining = await repositories.goals.list();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].visibility).toBe("private");
  });

  it("closes the dialog without deleting when canceled", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await seedAllFourKinds(repositories);
    renderCalendar(repositories);

    await user.click(await screen.findByTestId("entry-activity"));
    const dialog = await screen.findByTestId("entry-detail");

    // Start the delete flow, then back out of it.
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    // Close the dialog entirely.
    await user.click(within(dialog).getByRole("button", { name: "Close dialog" }));

    await waitFor(() =>
      expect(screen.queryByTestId("entry-detail")).not.toBeInTheDocument(),
    );
    // Nothing was deleted.
    expect(await repositories.activities.list()).toHaveLength(1);
    expect(screen.getByTestId("entry-activity")).toBeInTheDocument();
  });

  it("marks a planned session complete: creates an activity and drops the plan", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await seedAllFourKinds(repositories);
    renderCalendar(repositories);

    await user.click(await screen.findByTestId("entry-planned"));
    const dialog = await screen.findByTestId("entry-detail");
    await user.click(
      within(dialog).getByRole("button", { name: "Mark as Completed" }),
    );

    // The blue planned badge is replaced by a green completed one on the same
    // date (2026-03-12), and the plan is gone from its repository.
    await waitFor(() =>
      expect(screen.queryByTestId("entry-planned")).not.toBeInTheDocument(),
    );
    expect(await repositories.planned.list()).toHaveLength(0);

    const activities = await repositories.activities.list();
    const fromPlan = activities.find((a) => a.date === "2026-03-12");
    expect(fromPlan).toBeDefined();
    expect(fromPlan?.sport).toBe("strength");
    // Default 60-minute duration applies when the plan carries none.
    expect(fromPlan?.durationMin).toBe(60);
    expect(fromPlan?.sourcePlannedId).toBeDefined();
  });

  it("edits a completed activity's duration and RPE from the detail dialog", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await seedAllFourKinds(repositories);
    renderCalendar(repositories);

    await user.click(await screen.findByTestId("entry-activity"));
    const dialog = await screen.findByTestId("entry-detail");
    await user.click(within(dialog).getByRole("button", { name: "Edit" }));

    const duration = within(dialog).getByLabelText("Duration in minutes");
    await user.clear(duration);
    await user.type(duration, "55");
    const rpe = within(dialog).getByLabelText("RPE");
    await user.clear(rpe);
    await user.type(rpe, "8");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(screen.queryByTestId("entry-detail")).not.toBeInTheDocument(),
    );
    const activities = await repositories.activities.list();
    expect(activities[0].durationMin).toBe(55);
    expect(activities[0].rpe).toBe(8);
  });

  it("toggles a goal's status from the detail dialog", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    await seedAllFourKinds(repositories);
    renderCalendar(repositories);

    await user.click(await screen.findByTestId("entry-goal-private"));
    const dialog = await screen.findByTestId("entry-detail");
    await user.click(
      within(dialog).getByRole("button", { name: "Mark as Completed" }),
    );

    await waitFor(async () => {
      const goals = await repositories.goals.list();
      const privateGoal = goals.find((g) => g.visibility === "private");
      expect(privateGoal?.status).toBe("completed");
    });
  });

  it("opens a quick-add chooser when an empty day cell is clicked", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderCalendar(repositories);

    await screen.findByTestId("calendar-heading");
    // Click the add affordance of a day with no entries.
    await user.click(screen.getByRole("button", { name: "Add on 2026-03-05" }));

    const modal = await screen.findByTestId("calendar-modal");
    expect(
      within(modal).getByRole("button", { name: "+ Planned session" }),
    ).toBeInTheDocument();
    expect(
      within(modal).getByRole("button", { name: "+ Calendar goal" }),
    ).toBeInTheDocument();
  });

  it("creates a planned session for the clicked date via quick-add", async () => {
    const user = userEvent.setup();
    const repositories = makeRepositories();
    renderCalendar(repositories);

    await screen.findByTestId("calendar-heading");
    await user.click(screen.getByRole("button", { name: "Add on 2026-03-05" }));
    await user.click(
      await screen.findByRole("button", { name: "+ Planned session" }),
    );

    // The form opens with the date pre-filled; fill the required time and save.
    const form = await screen.findByTestId("calendar-modal");
    expect(within(form).getByLabelText("Date")).toHaveValue("2026-03-05");
    await user.type(within(form).getByLabelText("Time"), "07:30");
    await user.click(
      within(form).getByRole("button", { name: "Create planned session" }),
    );

    await waitFor(async () => {
      const sessions = await repositories.planned.list();
      expect(sessions).toHaveLength(1);
      expect(sessions[0].date).toBe("2026-03-05");
      expect(sessions[0].time).toBe("07:30");
    });
  });

  it("renders no entry badges when there are no records", async () => {
    const repositories = makeRepositories();
    renderCalendar(repositories);

    // Wait for the grid to settle, then confirm no entry badges are drawn.
    await screen.findByTestId("calendar-heading");
    await waitFor(() =>
      expect(screen.queryByRole("status")).not.toBeInTheDocument(),
    );

    expect(screen.queryByTestId("entry-activity")).not.toBeInTheDocument();
    expect(screen.queryByTestId("entry-planned")).not.toBeInTheDocument();
    expect(screen.queryByTestId("entry-goal-private")).not.toBeInTheDocument();
    expect(screen.queryByTestId("entry-goal-shared")).not.toBeInTheDocument();
  });
});
