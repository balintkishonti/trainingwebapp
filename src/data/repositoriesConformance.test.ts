/**
 * Interface-conformance suite (Requirement 3.4).
 *
 * Each repository interface is exercised by a reusable, implementation-agnostic
 * test suite that is run against TWO implementations:
 *
 *  - the production Dexie implementation (backed by `fake-indexeddb`), and
 *  - a test-only in-memory implementation.
 *
 * Both implementations satisfy the same interface from
 * {@link file://./contracts.ts} and both route creation through the shared
 * `stampOwned` factory. Passing the identical suite against both proves the
 * repositories are substitutable without changing any consumer (the UI), which
 * is exactly what Requirement 3.4 promises for a future backend swap.
 *
 * The suites take factory functions so each run gets a clean store, and support
 * an async teardown so the Dexie runs can delete their database between tests.
 */

import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type {
  IActivityRepository,
  IGoalRepository,
  IPlannedSessionRepository,
} from "./contracts";
import { TrainingLogDB } from "./db";
import {
  DexieActivityRepository,
  DexieGoalRepository,
  DexiePlannedSessionRepository,
} from "./repositories";
import { LocalIdentityProvider } from "./identity";
import {
  InMemoryActivityRepository,
  InMemoryGoalRepository,
  InMemoryPlannedSessionRepository,
} from "../test/inMemoryRepositories";
import {
  makeActivity,
  makeGoal,
  makePlannedSession,
  makeStrengthActivity,
} from "../test/repositoryFixtures";

/**
 * A repository instance plus optional async setup/teardown hooks. `setup` runs
 * before each test (e.g. to open and clear a Dexie database); `teardown` runs
 * after each test (e.g. to clear and close it).
 */
interface Harness<R> {
  repo: R;
  setup?: () => Promise<void>;
  teardown: () => Promise<void>;
}

const noopTeardown = async (): Promise<void> => {};

/** Future-dated ISO key relative to now, used by the upcoming-goals checks. */
function isoFromNow(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** Reusable conformance suite for any {@link IActivityRepository}. */
function activityRepositoryContract(
  name: string,
  make: () => Harness<IActivityRepository>,
): void {
  describe(`IActivityRepository conformance: ${name}`, () => {
    let repo: IActivityRepository;
    let teardown: () => Promise<void>;

    beforeEach(async () => {
      const harness = make();
      await harness.setup?.();
      ({ repo, teardown } = harness);
    });

    afterEach(async () => {
      await teardown();
    });

    it("create then get returns an owner-stamped record", async () => {
      const created = await repo.create(makeActivity());
      expect(created.id).toMatch(/.+/);
      expect(created.createdAt).toMatch(/\d{4}-\d{2}-\d{2}T/);
      expect(created.userId).toBe("local-user");
      expect(created.userName).toBe("Local User");
      expect(await repo.get(created.id)).toEqual(created);
    });

    it("update returns the patched record and persists the change", async () => {
      const created = await repo.create(makeActivity({ durationMin: 20 }));
      const updated = await repo.update(created.id, { durationMin: 60 });
      expect(updated.durationMin).toBe(60);
      expect(updated.id).toBe(created.id);
      expect((await repo.get(created.id))?.durationMin).toBe(60);
    });

    it("delete removes the record", async () => {
      const created = await repo.create(makeActivity());
      await repo.delete(created.id);
      expect(await repo.get(created.id)).toBeUndefined();
    });

    it("get returns undefined for an unknown id", async () => {
      expect(await repo.get("does-not-exist")).toBeUndefined();
    });

    it("list returns every created record", async () => {
      const a = await repo.create(makeActivity({ date: "2026-01-01" }));
      const b = await repo.create(makeStrengthActivity({ date: "2026-01-02" }));
      const ids = (await repo.list()).map((r) => r.id).sort();
      expect(ids).toEqual([a.id, b.id].sort());
    });

    it("filters by date range and sport consistently", async () => {
      await repo.create(makeActivity({ sport: "running", date: "2026-02-01" }));
      const match = await repo.create(
        makeStrengthActivity({ sport: "strength", date: "2026-02-05" }),
      );
      await repo.create(
        makeStrengthActivity({ sport: "strength", date: "2026-02-20" }),
      );

      const byRange = await repo.list({ from: "2026-02-01", to: "2026-02-10" });
      expect(byRange.map((r) => r.date)).toEqual(["2026-02-01", "2026-02-05"]);

      const bySport = await repo.list({ sport: "strength" });
      expect(bySport.map((r) => r.id).sort()).toHaveLength(2);

      const combined = await repo.list({
        from: "2026-02-01",
        to: "2026-02-10",
        sport: "strength",
      });
      expect(combined.map((r) => r.id)).toEqual([match.id]);
    });

    it("returns list results sorted by ascending date", async () => {
      await repo.create(makeActivity({ date: "2026-03-20" }));
      await repo.create(makeActivity({ date: "2026-03-01" }));
      const dates = (await repo.list()).map((r) => r.date);
      expect(dates).toEqual(["2026-03-01", "2026-03-20"]);
    });
  });
}

/** Reusable conformance suite for any {@link IPlannedSessionRepository}. */
function plannedRepositoryContract(
  name: string,
  make: () => Harness<IPlannedSessionRepository>,
): void {
  describe(`IPlannedSessionRepository conformance: ${name}`, () => {
    let repo: IPlannedSessionRepository;
    let teardown: () => Promise<void>;

    beforeEach(async () => {
      const harness = make();
      await harness.setup?.();
      ({ repo, teardown } = harness);
    });

    afterEach(async () => {
      await teardown();
    });

    it("create then get returns an owner-stamped record", async () => {
      const created = await repo.create(makePlannedSession());
      expect(created.userId).toBe("local-user");
      expect(await repo.get(created.id)).toEqual(created);
    });

    it("update returns the patched record and persists the change", async () => {
      const created = await repo.create(makePlannedSession({ time: "18:00" }));
      const updated = await repo.update(created.id, { time: "06:00" });
      expect(updated.time).toBe("06:00");
      expect((await repo.get(created.id))?.time).toBe("06:00");
    });

    it("delete removes the record", async () => {
      const created = await repo.create(makePlannedSession());
      await repo.delete(created.id);
      expect(await repo.get(created.id)).toBeUndefined();
    });

    it("filters by inclusive date range, sorted ascending", async () => {
      await repo.create(makePlannedSession({ date: "2026-02-01" }));
      const a = await repo.create(makePlannedSession({ date: "2026-02-05" }));
      const b = await repo.create(makePlannedSession({ date: "2026-02-09" }));
      await repo.create(makePlannedSession({ date: "2026-02-20" }));

      const result = await repo.list({ from: "2026-02-05", to: "2026-02-09" });
      expect(result.map((r) => r.id)).toEqual([a.id, b.id]);
    });
  });
}

/** Reusable conformance suite for any {@link IGoalRepository}. */
function goalRepositoryContract(
  name: string,
  make: () => Harness<IGoalRepository>,
): void {
  describe(`IGoalRepository conformance: ${name}`, () => {
    let repo: IGoalRepository;
    let teardown: () => Promise<void>;

    beforeEach(async () => {
      const harness = make();
      await harness.setup?.();
      ({ repo, teardown } = harness);
    });

    afterEach(async () => {
      await teardown();
    });

    it("create defaults status to in_progress and get returns it", async () => {
      const created = await repo.create(makeGoal());
      expect(created.status).toBe("in_progress");
      expect(created.userId).toBe("local-user");
      expect(await repo.get(created.id)).toEqual(created);
    });

    it("update returns the patched record and persists the change", async () => {
      const created = await repo.create(makeGoal());
      const updated = await repo.update(created.id, { status: "completed" });
      expect(updated.status).toBe("completed");
      expect((await repo.get(created.id))?.status).toBe("completed");
    });

    it("delete removes the record", async () => {
      const created = await repo.create(makeGoal());
      await repo.delete(created.id);
      expect(await repo.get(created.id)).toBeUndefined();
    });

    it("upcoming filter excludes completed and past goals, ordered ascending", async () => {
      await repo.create(makeGoal({ title: "past", targetDate: isoFromNow(-10) }));
      const soon = await repo.create(makeGoal({ title: "soon", targetDate: isoFromNow(3) }));
      const later = await repo.create(makeGoal({ title: "later", targetDate: isoFromNow(30) }));
      await repo.create(
        makeGoal({ title: "done", targetDate: isoFromNow(5), status: "completed" }),
      );

      const result = await repo.list({ upcoming: true });
      expect(result.map((g) => g.id)).toEqual([soon.id, later.id]);
    });
  });
}

// --- Dexie harness helpers --------------------------------------------------
//
// Each Dexie harness opens a uniquely named database so concurrent/sequential
// runs never collide, and its teardown closes and deletes that database.

async function clearDexie(db: TrainingLogDB): Promise<void> {
  await Promise.all([
    db.activities.clear(),
    db.planned.clear(),
    db.goals.clear(),
  ]);
}

/**
 * Build a Dexie harness for one repository: open + clear the database before
 * each test, and clear + close it afterwards, so every test sees an empty store.
 */
function makeDexieHarness<R>(
  db: TrainingLogDB,
  repo: R,
): Harness<R> {
  return {
    repo,
    setup: async () => {
      if (!db.isOpen()) {
        await db.open();
      }
      await clearDexie(db);
    },
    teardown: async () => {
      await clearDexie(db);
      db.close();
    },
  };
}

// --- Run the contracts against both implementations ------------------------

const identity = new LocalIdentityProvider();

activityRepositoryContract("DexieActivityRepository", () => {
  const db = new TrainingLogDB();
  return makeDexieHarness(db, new DexieActivityRepository(identity, db));
});

activityRepositoryContract("InMemoryActivityRepository", () => ({
  repo: new InMemoryActivityRepository(identity),
  teardown: noopTeardown,
}));

plannedRepositoryContract("DexiePlannedSessionRepository", () => {
  const db = new TrainingLogDB();
  return makeDexieHarness(db, new DexiePlannedSessionRepository(identity, db));
});

plannedRepositoryContract("InMemoryPlannedSessionRepository", () => ({
  repo: new InMemoryPlannedSessionRepository(identity),
  teardown: noopTeardown,
}));

goalRepositoryContract("DexieGoalRepository", () => {
  const db = new TrainingLogDB();
  return makeDexieHarness(db, new DexieGoalRepository(identity, db));
});

goalRepositoryContract("InMemoryGoalRepository", () => ({
  repo: new InMemoryGoalRepository(identity),
  teardown: noopTeardown,
}));
