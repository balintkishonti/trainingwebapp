/**
 * Workout template (split) CRUD and seed-default behaviour.
 *
 * Runs against the in-memory {@link IWorkoutTemplateRepository}, which shares
 * the ownership-stamping and update semantics of the Dexie implementation
 * (proved equivalent by the conformance suite). Covers the rich
 * {@link TemplateExercise} model, `updatedAt` stamping, and the idempotent
 * `seedDefaults` used by the "Load default templates" action.
 */

import { describe, expect, it } from "vitest";
import { InMemoryTemplateRepository } from "../../test/inMemoryRepositories";
import { DEFAULT_WORKOUT_TEMPLATES } from "../../data/seedTemplates";

function makeRepo(): InMemoryTemplateRepository {
  return new InMemoryTemplateRepository();
}

describe("workout template CRUD", () => {
  it("creates a template with rich exercises and stamps updatedAt = createdAt", async () => {
    const repo = makeRepo();
    const created = await repo.create({
      name: "Push",
      exercises: [
        { exerciseName: "Bench Press", defaultSets: 4, targetReps: 8 },
        { exerciseName: "Overhead Press", defaultSets: 3, targetReps: 10, notes: "slow" },
      ],
    });

    expect(created.id).toBeTruthy();
    expect(created.createdAt).toBeTruthy();
    expect(created.updatedAt).toBe(created.createdAt);
    expect(created.exercises).toHaveLength(2);
    expect(created.exercises[1]).toEqual({
      exerciseName: "Overhead Press",
      defaultSets: 3,
      targetReps: 10,
      notes: "slow",
    });
  });

  it("lists created templates", async () => {
    const repo = makeRepo();
    await repo.create({ name: "A", exercises: [] });
    await repo.create({ name: "B", exercises: [] });
    const all = await repo.list();
    expect(all.map((tpl) => tpl.name).sort()).toEqual(["A", "B"]);
  });

  it("updates a template and advances updatedAt without changing createdAt", async () => {
    const repo = makeRepo();
    const created = await repo.create({
      name: "Pull",
      exercises: [{ exerciseName: "Row", defaultSets: 3, targetReps: 10 }],
    });

    const updated = await repo.update(created.id, {
      name: "Pull day",
      exercises: [{ exerciseName: "Deadlift", defaultSets: 3, targetReps: 5 }],
    });

    expect(updated.name).toBe("Pull day");
    expect(updated.exercises[0]?.exerciseName).toBe("Deadlift");
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.id).toBe(created.id);
    expect(
      new Date(updated.updatedAt).getTime(),
    ).toBeGreaterThanOrEqual(new Date(created.updatedAt).getTime());
  });

  it("deletes a template", async () => {
    const repo = makeRepo();
    const created = await repo.create({ name: "Legs", exercises: [] });
    await repo.delete(created.id);
    expect(await repo.list()).toHaveLength(0);
    expect(await repo.get(created.id)).toBeUndefined();
  });
});

describe("seedDefaults", () => {
  it("installs every factory default split", async () => {
    const repo = makeRepo();
    const created = await repo.seedDefaults();

    const names = DEFAULT_WORKOUT_TEMPLATES.map((d) => d.name);
    expect(created.map((tpl) => tpl.name).sort()).toEqual([...names].sort());
    const stored = await repo.list();
    expect(stored.map((tpl) => tpl.name).sort()).toEqual([...names].sort());
    // Each default carries its rich exercise rows.
    const push = stored.find((tpl) => tpl.name === "Push");
    expect(push?.exercises.length).toBeGreaterThanOrEqual(4);
    expect(push?.exercises[0]?.defaultSets).toBeGreaterThan(0);
  });

  it("is idempotent and does not duplicate or overwrite existing splits", async () => {
    const repo = makeRepo();
    await repo.seedDefaults();
    const second = await repo.seedDefaults();

    expect(second).toHaveLength(0);
    const stored = await repo.list();
    expect(stored).toHaveLength(DEFAULT_WORKOUT_TEMPLATES.length);
  });

  it("only adds the missing defaults, keeping a user's same-named split", async () => {
    const repo = makeRepo();
    const mine = await repo.create({
      name: "Push",
      exercises: [{ exerciseName: "My bench", defaultSets: 5, targetReps: 5 }],
    });

    const created = await repo.seedDefaults();

    expect(created.some((tpl) => tpl.name === "Push")).toBe(false);
    const stored = await repo.list();
    expect(stored).toHaveLength(DEFAULT_WORKOUT_TEMPLATES.length);
    const push = stored.find((tpl) => tpl.name === "Push");
    expect(push?.id).toBe(mine.id);
    expect(push?.exercises[0]?.exerciseName).toBe("My bench");
  });
});
