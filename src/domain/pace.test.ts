import { describe, expect, it } from "vitest";
import { computePace } from "./pace";

describe("computePace", () => {
  it("computes minutes per km from duration and distance", () => {
    // 10 km in 3000 s (50 min) => 5 min/km
    expect(computePace(10, 3000)).toBe(5);
  });

  it("computes a fractional pace", () => {
    // 5 km in 1500 s (25 min) => 5 min/km
    expect(computePace(5, 1500)).toBe(5);
    // 4 km in 1200 s (20 min) => 5 min/km
    expect(computePace(4, 1200)).toBe(5);
  });

  it("returns null when distance is zero", () => {
    expect(computePace(0, 3000)).toBeNull();
  });

  it("returns null when distance is negative", () => {
    expect(computePace(-1, 3000)).toBeNull();
  });

  it("returns 0 when duration is zero and distance is positive", () => {
    expect(computePace(10, 0)).toBe(0);
  });
});
