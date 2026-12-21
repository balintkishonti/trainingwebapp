/**
 * Tests for the strict JSON-import validator (AppSec hardening,
 * {@link file://./importValidator.ts}).
 *
 * Cover three concerns:
 * 1. a well-formed, valid envelope passes and returns typed, sanitized data;
 * 2. structurally invalid envelopes (wrong version, missing tables, bad types,
 *    out-of-range numbers, disallowed enums, oversized input) are rejected with
 *    an {@link ImportValidationError} before any data would be persisted;
 * 3. malicious free text (control characters, over-length strings) is either
 *    sanitized (stripped/trimmed) or rejected, so nothing dangerous lands in
 *    the store.
 */

import { describe, expect, it } from "vitest";
import {
  MAX_IMPORT_BYTES,
  MAX_TEXT_LENGTH,
  SUPPORTED_EXPORT_VERSION,
  parseAndValidateImport,
  sanitizeText,
  validateImportEnvelope,
} from "./importValidator";
import { ImportValidationError } from "./importErrors";
import type { ExportData } from "./portService";

/** An empty-but-valid data section (all six tables present as arrays). */
function emptyData(): ExportData {
  return {
    activities: [],
    planned: [],
    goals: [],
    weeklyGoals: [],
    templates: [],
    shared: [],
  };
}

/** A valid envelope object wrapping the given (default empty) data section. */
function envelope(data: Partial<ExportData> = {}): Record<string, unknown> {
  return {
    version: SUPPORTED_EXPORT_VERSION,
    exportedAt: "2026-03-01T00:00:00.000Z",
    data: { ...emptyData(), ...data },
  };
}

const OWNER = {
  id: "rec-1",
  userId: "local-user",
  userName: "Local User",
  createdAt: "2026-03-01T00:00:00.000Z",
};

/** A fully-valid strength activity record. */
function validActivity(overrides: Record<string, unknown> = {}) {
  return {
    ...OWNER,
    date: "2026-03-10",
    sport: "strength",
    durationMin: 45,
    rpe: 8,
    payload: {
      kind: "strength",
      exercises: [{ exercise: "Squat", sets: [{ weightKg: 100, reps: 5 }] }],
    },
    ...overrides,
  };
}

describe("sanitizeText", () => {
  it("strips control characters and trims", () => {
    expect(sanitizeText("  he\u0000l\u001Flo \t ", "x")).toBe("hello");
  });

  it("removes line/paragraph separators", () => {
    expect(sanitizeText("a\u2028b\u2029c", "x")).toBe("abc");
  });

  it("rejects a non-string value", () => {
    expect(() => sanitizeText(42, "field")).toThrow(ImportValidationError);
  });

  it("rejects text over the length cap", () => {
    const tooLong = "a".repeat(MAX_TEXT_LENGTH + 1);
    expect(() => sanitizeText(tooLong, "field")).toThrow(ImportValidationError);
  });
});

describe("validateImportEnvelope — valid input", () => {
  it("accepts an empty envelope and returns all six empty tables", () => {
    const data = validateImportEnvelope(envelope());
    expect(data).toEqual(emptyData());
  });

  it("accepts a full, valid activity and returns it typed", () => {
    const data = validateImportEnvelope(envelope({ activities: [validActivity()] as never }));
    expect(data.activities).toHaveLength(1);
    expect(data.activities[0].payload.kind).toBe("strength");
  });

  it("accepts every payload kind and known/custom sports", () => {
    const running = validActivity({
      id: "a2",
      sport: "running",
      payload: { kind: "running", distanceKm: 10, durationSec: 3000, runType: "tempo" },
    });
    const simple = validActivity({
      id: "a3",
      sport: "swimming", // custom sport allowed as free text
      payload: { kind: "simple", nature: "match", note: "Great game" },
    });
    const data = validateImportEnvelope(
      envelope({ activities: [running, simple] as never }),
    );
    expect(data.activities.map((a) => a.sport)).toEqual(["running", "swimming"]);
  });

  it("accepts rpe of null", () => {
    const data = validateImportEnvelope(
      envelope({ activities: [validActivity({ rpe: null })] as never }),
    );
    expect(data.activities[0].rpe).toBeNull();
  });
});

describe("validateImportEnvelope — structural rejection", () => {
  it("rejects a non-object root", () => {
    expect(() => validateImportEnvelope(42)).toThrow(ImportValidationError);
    expect(() => validateImportEnvelope(null)).toThrow(ImportValidationError);
    expect(() => validateImportEnvelope([])).toThrow(ImportValidationError);
  });

  it("rejects a wrong export version", () => {
    expect(() =>
      validateImportEnvelope({ ...envelope(), version: 999 }),
    ).toThrow(ImportValidationError);
  });

  it("rejects a missing exportedAt", () => {
    const bad = envelope();
    delete (bad as Record<string, unknown>).exportedAt;
    expect(() => validateImportEnvelope(bad)).toThrow(ImportValidationError);
  });

  it("rejects a non-array table", () => {
    expect(() =>
      validateImportEnvelope({
        ...envelope(),
        data: { ...emptyData(), activities: "nope" as never },
      }),
    ).toThrow(ImportValidationError);
  });

  it("rejects a record missing a string id", () => {
    const noId = validActivity();
    delete (noId as Record<string, unknown>).id;
    expect(() =>
      validateImportEnvelope(envelope({ activities: [noId] as never })),
    ).toThrow(ImportValidationError);
  });
});

describe("validateImportEnvelope — value bounds and enums", () => {
  it("rejects an out-of-range RPE", () => {
    expect(() =>
      validateImportEnvelope(envelope({ activities: [validActivity({ rpe: 11 })] as never })),
    ).toThrow(ImportValidationError);
    expect(() =>
      validateImportEnvelope(envelope({ activities: [validActivity({ rpe: 0 })] as never })),
    ).toThrow(ImportValidationError);
  });

  it("rejects a negative duration", () => {
    expect(() =>
      validateImportEnvelope(
        envelope({ activities: [validActivity({ durationMin: -5 })] as never }),
      ),
    ).toThrow(ImportValidationError);
  });

  it("rejects a negative weight in a set", () => {
    const bad = validActivity({
      payload: {
        kind: "strength",
        exercises: [{ exercise: "Squat", sets: [{ weightKg: -1, reps: 5 }] }],
      },
    });
    expect(() =>
      validateImportEnvelope(envelope({ activities: [bad] as never })),
    ).toThrow(ImportValidationError);
  });

  it("rejects an unknown run type", () => {
    const bad = validActivity({
      sport: "running",
      payload: { kind: "running", distanceKm: 5, durationSec: 1500, runType: "sprint" },
    });
    expect(() =>
      validateImportEnvelope(envelope({ activities: [bad] as never })),
    ).toThrow(ImportValidationError);
  });

  it("rejects an unknown payload kind", () => {
    const bad = validActivity({ payload: { kind: "yoga" } });
    expect(() =>
      validateImportEnvelope(envelope({ activities: [bad] as never })),
    ).toThrow(ImportValidationError);
  });

  it("rejects an invalid goal status and visibility", () => {
    const goal = {
      ...OWNER,
      title: "Goal",
      description: "",
      targetDate: "2026-06-01",
      sport: "running",
      visibility: "public", // invalid
      participants: [],
      status: "in_progress",
    };
    expect(() =>
      validateImportEnvelope(envelope({ goals: [goal] as never })),
    ).toThrow(ImportValidationError);
  });
});

describe("validateImportEnvelope — sanitization of malicious text", () => {
  it("strips control characters from a simple-payload note", () => {
    const activity = validActivity({
      sport: "football",
      payload: { kind: "simple", nature: "training", note: "hi\u0000\u0007there" },
    });
    const data = validateImportEnvelope(envelope({ activities: [activity] as never }));
    const payload = data.activities[0].payload;
    expect(payload.kind).toBe("simple");
    if (payload.kind === "simple") {
      expect(payload.note).toBe("hithere");
    }
  });

  it("strips control characters from a custom sport name and template name", () => {
    const template = {
      ...OWNER,
      name: "Pu\u0001sh\u0002 Day",
      exercises: [{ exerciseName: "Be\u0000nch", defaultSets: 3, targetReps: 8 }],
      updatedAt: OWNER.createdAt,
    };
    const data = validateImportEnvelope(envelope({ templates: [template] as never }));
    expect(data.templates[0].name).toBe("Push Day");
    expect(data.templates[0].exercises[0].exerciseName).toBe("Bench");
  });

  it("rejects an over-length note rather than silently truncating", () => {
    const activity = validActivity({
      payload: {
        kind: "simple",
        nature: "training",
        note: "a".repeat(MAX_TEXT_LENGTH + 1),
      },
    });
    expect(() =>
      validateImportEnvelope(envelope({ activities: [activity] as never })),
    ).toThrow(ImportValidationError);
  });
});

describe("parseAndValidateImport", () => {
  it("parses and validates a JSON string", () => {
    const data = parseAndValidateImport(JSON.stringify(envelope()));
    expect(data).toEqual(emptyData());
  });

  it("rejects non-JSON text", () => {
    expect(() => parseAndValidateImport("{not json")).toThrow(ImportValidationError);
  });

  it("rejects input over the size cap before parsing", () => {
    const huge = "x".repeat(MAX_IMPORT_BYTES + 1);
    expect(() => parseAndValidateImport(huge)).toThrow(ImportValidationError);
  });

  it("round-trips a sanitized note: altered value survives validation", () => {
    const activity = validActivity({
      payload: { kind: "simple", nature: "training", note: " clean note " },
    });
    const data = parseAndValidateImport(
      JSON.stringify(envelope({ activities: [activity] as never })),
    );
    const payload = data.activities[0].payload;
    if (payload.kind === "simple") {
      expect(payload.note).toBe("clean note");
    }
  });
});
