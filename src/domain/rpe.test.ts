import { describe, expect, it } from "vitest";
import { sessionRpeLoad } from "./rpe";

describe("sessionRpeLoad", () => {
  it("multiplies duration by RPE", () => {
    expect(sessionRpeLoad(60, 7)).toBe(420);
    expect(sessionRpeLoad(30, 10)).toBe(300);
  });

  it("returns 0 when RPE is null", () => {
    expect(sessionRpeLoad(45, null)).toBe(0);
  });

  it("returns 0 when RPE is undefined", () => {
    expect(sessionRpeLoad(45, undefined)).toBe(0);
  });

  it("returns 0 for zero duration", () => {
    expect(sessionRpeLoad(0, 8)).toBe(0);
  });
});
