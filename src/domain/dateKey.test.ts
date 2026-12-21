/**
 * Unit tests for {@link normalizeDateKey} and the date bucketing it drives.
 *
 * Calendar items may carry their date as a plain `YYYY-MM-DD` (from a date
 * input) or as a fuller timestamp with a `T` time part and a timezone offset.
 * Both forms for the same calendar day must normalize to one key so planned
 * sessions and goals land in the same grid cell as completed activities, which
 * is the bug this fixes.
 */

import { describe, expect, it } from "vitest";
import { bucketByDate, normalizeDateKey } from "./dates";

describe("normalizeDateKey", () => {
  it("passes a plain ISO date through unchanged", () => {
    expect(normalizeDateKey("2026-03-14")).toBe("2026-03-14");
  });

  it("keeps the calendar day of a UTC-midnight timestamp", () => {
    expect(normalizeDateKey("2026-03-14T00:00:00.000Z")).toBe("2026-03-14");
  });

  it("does not shift the day for an early-morning offset timestamp", () => {
    // A positive offset ("+02:00") near midnight would move to the previous
    // UTC day when round-tripped through Date; slicing keeps the stored day.
    expect(normalizeDateKey("2026-03-14T01:00:00+02:00")).toBe("2026-03-14");
  });

  it("falls back to a parsed key for non-ISO strings", () => {
    // Not a leading YYYY-MM-DD; still resolves to a stable key.
    expect(normalizeDateKey("March 14, 2026")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("bucketByDate with mixed date forms", () => {
  it("groups a plain date and a timestamp of the same day together", () => {
    const items = [
      { id: "activity", date: "2026-03-14" },
      { id: "planned", date: "2026-03-14T18:00:00.000Z" },
      { id: "goal", date: "2026-03-14T00:00:00+00:00" },
    ];
    const buckets = bucketByDate(items);
    expect(buckets.get("2026-03-14")?.map((i) => i.id)).toEqual([
      "activity",
      "planned",
      "goal",
    ]);
  });
});
