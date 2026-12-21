/**
 * `plannedToActive` carries the split (template) reference from a planned
 * session into the active logger draft, so a session started from a planned
 * "Push" day is saved tagged with that split.
 */

import { describe, expect, it } from "vitest";
import { plannedToActive } from "./plannedToActive";
import type { PlannedSession, UserRef } from "./types";

const recorder: UserRef = { userId: "u1", userName: "Me" };

function planned(overrides: Partial<PlannedSession> = {}): PlannedSession {
  return {
    id: "p1",
    createdAt: "2026-03-01T00:00:00.000Z",
    userId: "u1",
    userName: "Me",
    date: "2026-03-20",
    time: "18:00",
    sport: "strength",
    participants: [],
    ...overrides,
  };
}

describe("plannedToActive template carry-over", () => {
  it("copies templateId and templateName into the draft", () => {
    const draft = plannedToActive(
      planned({ templateId: "tpl-1", templateName: "Push" }),
      recorder,
    );
    expect(draft.templateId).toBe("tpl-1");
    expect(draft.templateName).toBe("Push");
  });

  it("omits template fields when the plan has none", () => {
    const draft = plannedToActive(planned(), recorder);
    expect(draft.templateId).toBeUndefined();
    expect(draft.templateName).toBeUndefined();
  });

  it("expands planned exercises alongside the split reference", () => {
    const draft = plannedToActive(
      planned({
        templateId: "tpl-1",
        templateName: "Push",
        plannedExercises: [
          { exercise: "Bench Press", plannedSets: 3, plannedReps: 8 },
        ],
      }),
      recorder,
    );
    expect(draft.templateName).toBe("Push");
    expect(draft.exercises).toHaveLength(1);
    expect(draft.exercises[0]?.exercise).toBe("Bench Press");
    expect(draft.exercises[0]?.sets).toHaveLength(3);
  });
});
