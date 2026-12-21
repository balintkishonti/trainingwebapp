import { describe, expect, it } from "vitest";
import { goalCountdownDays, isOverdue } from "./goalCountdown";
import type { CalendarGoal } from "./types";

function makeGoal(overrides: Partial<CalendarGoal>): CalendarGoal {
  return {
    id: "g1",
    userId: "local-user",
    userName: "Local User",
    createdAt: "2026-01-01T00:00:00.000Z",
    title: "Run a 10k",
    description: "",
    targetDate: "2026-06-01",
    sport: "running",
    visibility: "private",
    participants: [],
    status: "in_progress",
    ...overrides,
  };
}

describe("goalCountdownDays", () => {
  it("returns a positive whole-day count for a future target", () => {
    const now = new Date("2026-06-01T10:00:00.000Z");
    expect(goalCountdownDays("2026-06-11", now)).toBe(10);
  });

  it("returns 0 on the target day regardless of time of day", () => {
    expect(goalCountdownDays("2026-06-01", new Date("2026-06-01T00:00:00.000Z"))).toBe(0);
    expect(goalCountdownDays("2026-06-01", new Date("2026-06-01T23:59:59.999Z"))).toBe(0);
  });

  it("returns a negative count when the target has passed", () => {
    const now = new Date("2026-06-10T08:00:00.000Z");
    expect(goalCountdownDays("2026-06-01", now)).toBe(-9);
  });

  it("increases by exactly 1 when the target advances one day", () => {
    const now = new Date("2026-06-01T15:30:00.000Z");
    expect(goalCountdownDays("2026-06-05", now)).toBe(
      goalCountdownDays("2026-06-04", now) + 1,
    );
  });
});

describe("isOverdue", () => {
  it("is true when the target has passed and status is not completed", () => {
    const now = new Date("2026-06-10T00:00:00.000Z");
    expect(isOverdue(makeGoal({ targetDate: "2026-06-01" }), now)).toBe(true);
  });

  it("is false when the target has passed but the goal is completed", () => {
    const now = new Date("2026-06-10T00:00:00.000Z");
    expect(
      isOverdue(makeGoal({ targetDate: "2026-06-01", status: "completed" }), now),
    ).toBe(false);
  });

  it("is false on the target day (not yet past)", () => {
    const now = new Date("2026-06-01T23:00:00.000Z");
    expect(isOverdue(makeGoal({ targetDate: "2026-06-01" }), now)).toBe(false);
  });

  it("is false for a future target", () => {
    const now = new Date("2026-06-01T00:00:00.000Z");
    expect(isOverdue(makeGoal({ targetDate: "2026-06-30" }), now)).toBe(false);
  });
});
