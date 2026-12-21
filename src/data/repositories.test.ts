/**
 * Integration tests for the Dexie-backed repositories against a real (faked)
 * IndexedDB via `fake-indexeddb`.
 *
 * Covers CRUD round trips and the filtered `list` queries for all three
 * repositories (Requirement 3.3). Each test starts from a clean database: a
 * fresh {@link TrainingLogDB} instance is opened in `beforeEach` and deleted in
 * `afterEach`, so tests are fully isolated and never share persisted state.
 *
 * `fake-indexeddb/auto` installs a global in-memory IndexedDB implementation,
 * which Dexie uses transparently.
 */

import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TrainingLogDB } from "./db";
import {
  DexieActivityRepository,
  DexieGoalRepository,
  DexiePlannedSessionRepository,
} from "./repositories";
import { LocalIdentityProvider } from "./identity";
import {
  makeActivity,
  makeGoal,
  makePlannedSession,
  makeStrengthActivity,
} from "../test/repositoryFixtures";

describe("Dexie repositories (fake-indexeddb integration)", () => {
  let db: TrainingLogDB;
  let activities: DexieActivityRepository;
  let planned: DexiePlannedSessionRepository;
  let goals: DexieGoalRepository;

  beforeEach(async () => {
    // Fresh database instance per test so state never leaks across tests.
    db = new TrainingLogDB();
    await db.open();
    const identity = new LocalIdentityProvider();
    activities = new DexieActivityRepository(identity, db);
    planned = new DexiePlannedSessionRepository(identity, db);
    goals = new DexieGoalRepository(identity, db);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  describe("DexieActivityRepository", () => {
    it("round-trips create -> get returning the stamped record", async () => {
      const created = await activities.create(makeActivity());

      expect(created.id).toMatch(/.+/);
      expect(created.createdAt).toMatch(/\d{4}-\d{2}-\d{2}T/);
      expect(created.userId).toBe("local-user");
      expect(created.userName).toBe("Local User");

      const fetched = await activities.get(created.id);
      expect(fetched).toEqual(created);
    });

    it("update mutates and returns the patched record", async () => {
      const created = await activities.create(makeActivity({ durationMin: 30 }));

      const updated = await activities.update(created.id, { durationMin: 45, rpe: 8 });

      expect(updated.durationMin).toBe(45);
      expect(updated.rpe).toBe(8);
      // Owner-stamped fields are preserved.
      expect(updated.id).toBe(created.id);
      expect(updated.createdAt).toBe(created.createdAt);
      expect(updated.userId).toBe(created.userId);

      const fetched = await activities.get(created.id);
      expect(fetched?.durationMin).toBe(45);
    });

    it("delete removes the record so get returns undefined", async () => {
      const created = await activities.create(makeActivity());
      await activities.delete(created.id);
      expect(await activities.get(created.id)).toBeUndefined();
    });

    it("list returns all created records", async () => {
      const a = await activities.create(makeActivity({ date: "2026-03-01" }));
      const b = await activities.create(makeActivity({ date: "2026-03-02" }));
      const ids = (await activities.list()).map((r) => r.id).sort();
      expect(ids).toEqual([a.id, b.id].sort());
    });

    it("filters by inclusive date range (from/to)", async () => {
      await activities.create(makeActivity({ date: "2026-03-01" }));
      const inRangeLow = await activities.create(makeActivity({ date: "2026-03-05" }));
      const inRangeHigh = await activities.create(makeActivity({ date: "2026-03-10" }));
      await activities.create(makeActivity({ date: "2026-03-20" }));

      const result = await activities.list({ from: "2026-03-05", to: "2026-03-10" });
      expect(result.map((r) => r.id)).toEqual([inRangeLow.id, inRangeHigh.id]);
    });

    it("filters by open-ended date ranges (from only, to only)", async () => {
      await activities.create(makeActivity({ date: "2026-03-01" }));
      const mid = await activities.create(makeActivity({ date: "2026-03-10" }));
      const late = await activities.create(makeActivity({ date: "2026-03-20" }));

      const fromOnly = await activities.list({ from: "2026-03-10" });
      expect(fromOnly.map((r) => r.id)).toEqual([mid.id, late.id]);

      const toOnly = await activities.list({ to: "2026-03-01" });
      expect(toOnly).toHaveLength(1);
      expect(toOnly[0].date).toBe("2026-03-01");
    });

    it("filters by sport", async () => {
      const run = await activities.create(makeActivity({ sport: "running" }));
      await activities.create(makeStrengthActivity({ sport: "strength" }));

      const result = await activities.list({ sport: "running" });
      expect(result.map((r) => r.id)).toEqual([run.id]);
    });

    it("combines date range and sport filters", async () => {
      await activities.create(
        makeActivity({ sport: "running", date: "2026-03-05" }),
      );
      const match = await activities.create(
        makeStrengthActivity({ sport: "strength", date: "2026-03-07" }),
      );
      await activities.create(
        makeStrengthActivity({ sport: "strength", date: "2026-03-20" }),
      );

      const result = await activities.list({
        from: "2026-03-01",
        to: "2026-03-10",
        sport: "strength",
      });
      expect(result.map((r) => r.id)).toEqual([match.id]);
    });

    it("returns results sorted by ascending date", async () => {
      await activities.create(makeActivity({ date: "2026-03-20" }));
      await activities.create(makeActivity({ date: "2026-03-01" }));
      await activities.create(makeActivity({ date: "2026-03-10" }));

      const dates = (await activities.list()).map((r) => r.date);
      expect(dates).toEqual(["2026-03-01", "2026-03-10", "2026-03-20"]);
    });
  });

  describe("DexiePlannedSessionRepository", () => {
    it("round-trips create -> get returning the stamped record", async () => {
      const created = await planned.create(makePlannedSession());
      expect(created.id).toMatch(/.+/);
      expect(created.userId).toBe("local-user");
      expect(await planned.get(created.id)).toEqual(created);
    });

    it("update mutates and returns the patched record", async () => {
      const created = await planned.create(makePlannedSession({ time: "18:00" }));
      const updated = await planned.update(created.id, { time: "07:30" });
      expect(updated.time).toBe("07:30");
      expect((await planned.get(created.id))?.time).toBe("07:30");
    });

    it("delete removes the record so get returns undefined", async () => {
      const created = await planned.create(makePlannedSession());
      await planned.delete(created.id);
      expect(await planned.get(created.id)).toBeUndefined();
    });

    it("filters by inclusive date range", async () => {
      await planned.create(makePlannedSession({ date: "2026-03-01" }));
      const a = await planned.create(makePlannedSession({ date: "2026-03-05" }));
      const b = await planned.create(makePlannedSession({ date: "2026-03-09" }));
      await planned.create(makePlannedSession({ date: "2026-03-15" }));

      const result = await planned.list({ from: "2026-03-05", to: "2026-03-09" });
      expect(result.map((r) => r.id)).toEqual([a.id, b.id]);
    });

    it("lists all planned sessions sorted by date when unfiltered", async () => {
      await planned.create(makePlannedSession({ date: "2026-03-09" }));
      await planned.create(makePlannedSession({ date: "2026-03-02" }));
      const dates = (await planned.list()).map((r) => r.date);
      expect(dates).toEqual(["2026-03-02", "2026-03-09"]);
    });
  });

  describe("DexieGoalRepository", () => {
    it("round-trips create -> get returning the stamped record", async () => {
      const created = await goals.create(makeGoal());
      expect(created.id).toMatch(/.+/);
      expect(created.userId).toBe("local-user");
      expect(await goals.get(created.id)).toEqual(created);
    });

    it("defaults status to in_progress on creation", async () => {
      const created = await goals.create(makeGoal());
      expect(created.status).toBe("in_progress");
    });

    it("update mutates and returns the patched record", async () => {
      const created = await goals.create(makeGoal());
      const updated = await goals.update(created.id, { status: "completed" });
      expect(updated.status).toBe("completed");
      expect((await goals.get(created.id))?.status).toBe("completed");
    });

    it("delete removes the record so get returns undefined", async () => {
      const created = await goals.create(makeGoal());
      await goals.delete(created.id);
      expect(await goals.get(created.id)).toBeUndefined();
    });

    it("upcoming filter excludes completed and past-dated goals, ordered ascending", async () => {
      const today = new Date();
      const iso = (offsetDays: number): string => {
        const d = new Date(today.getTime() + offsetDays * 86_400_000);
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
      };

      await goals.create(makeGoal({ title: "past", targetDate: iso(-10) }));
      const soon = await goals.create(makeGoal({ title: "soon", targetDate: iso(5) }));
      const later = await goals.create(makeGoal({ title: "later", targetDate: iso(30) }));
      await goals.create(
        makeGoal({ title: "done", targetDate: iso(10), status: "completed" }),
      );

      const result = await goals.list({ upcoming: true });
      expect(result.map((g) => g.id)).toEqual([soon.id, later.id]);
    });

    it("unfiltered list returns every goal including completed and past", async () => {
      await goals.create(makeGoal({ targetDate: "2020-01-01", status: "completed" }));
      await goals.create(makeGoal({ targetDate: "2099-01-01" }));
      expect(await goals.list()).toHaveLength(2);
    });
  });
});
