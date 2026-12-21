/**
 * Running session logger.
 *
 * Lets the user record a run with distance in kilometres, duration as
 * hours/minutes/seconds, date, RPE, and run type (Requirement 11.1). While the
 * form is edited it shows the live average pace computed by the pure domain
 * function {@link computePace} in minutes per kilometre (Requirement 11.2);
 * when distance is zero (or missing) pace cannot be computed and the UI shows a
 * "pace unavailable" state instead of a value (Requirement 11.3). Saving
 * persists the run as an {@link ActivityRecord} with a `running` payload through
 * the {@link useActivities} data-access hook; the UI never touches Dexie
 * directly (Requirement 11.4).
 */

import { useMemo, useState } from "react";
import type { RunType } from "../../domain/types";
import { computePace } from "../../domain/pace";
import { toIsoDateKey } from "../../domain/dates";
import { useActivities } from "../../hooks";

/** Run-type options offered in the selector. */
const RUN_TYPES: ReadonlyArray<{ value: RunType; label: string }> = [
  { value: "base", label: "Base" },
  { value: "tempo", label: "Tempo" },
  { value: "interval", label: "Interval" },
];

/** Parse a non-negative finite number from an input string, else null. */
function parseNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Total duration in seconds from hh:mm:ss parts (missing parts count as 0). */
function totalDurationSec(hours: string, minutes: string, seconds: string): number {
  const h = parseNumber(hours) ?? 0;
  const m = parseNumber(minutes) ?? 0;
  const s = parseNumber(seconds) ?? 0;
  return h * 3600 + m * 60 + s;
}

/** Format a pace in minutes/km as `m:ss /km`. */
function formatPace(paceMinPerKm: number): string {
  const totalSeconds = Math.round(paceMinPerKm * 60);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")} /km`;
}

const fieldClass =
  "w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm " +
  "text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 " +
  "focus:outline-none focus:ring-1 focus:ring-emerald-500";

export interface RunningLoggerProps {
  /** Default ISO date for the session; defaults to today (UTC). */
  initialDate?: string;
}

/**
 * Form to log a running session and save it as an {@link ActivityRecord}.
 */
export function RunningLogger({ initialDate }: RunningLoggerProps) {
  const defaultDate = initialDate ?? toIsoDateKey(new Date());

  const { create } = useActivities({ sport: "running" });

  const [date, setDate] = useState(defaultDate);
  const [distanceKm, setDistanceKm] = useState("");
  const [hours, setHours] = useState("");
  const [minutes, setMinutes] = useState("");
  const [seconds, setSeconds] = useState("");
  const [rpe, setRpe] = useState("");
  const [runType, setRunType] = useState<RunType>("base");
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const durationSec = totalDurationSec(hours, minutes, seconds);
  const distance = parseNumber(distanceKm);

  // Live average pace: null when distance is missing or ≤ 0 (unavailable).
  const pace = useMemo(
    () => (distance === null ? null : computePace(distance, durationSec)),
    [distance, durationSec],
  );

  const canSave = !saving && date !== "" && distance !== null;

  function resetForm() {
    setDistanceKm("");
    setHours("");
    setMinutes("");
    setSeconds("");
    setRpe("");
    setRunType("base");
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (date === "") {
      setError("Choose a date before saving.");
      return;
    }
    if (distance === null) {
      setError("Enter a distance in kilometres before saving.");
      return;
    }

    const rpeValue = parseNumber(rpe);

    setSaving(true);
    try {
      await create({
        date,
        sport: "running",
        durationMin: durationSec / 60,
        rpe: rpeValue === null ? null : rpeValue,
        payload: {
          kind: "running",
          distanceKm: distance,
          durationSec,
          runType,
        },
      });
      setSavedCount((n) => n + 1);
      resetForm();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Failed to save the run.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="space-y-6" onSubmit={handleSave} aria-label="Running logger">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">Date</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={fieldClass}
            required
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">Distance (km)</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={distanceKm}
            onChange={(e) => setDistanceKm(e.target.value)}
            placeholder="e.g. 10"
            className={fieldClass}
            aria-label="Distance in kilometres"
          />
        </label>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-300">Duration</legend>
        <div className="grid grid-cols-3 gap-3">
          <label className="space-y-1 text-sm">
            <span className="text-xs text-slate-400">Hours</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              placeholder="0"
              className={fieldClass}
              aria-label="Duration hours"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-xs text-slate-400">Minutes</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={59}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              placeholder="0"
              className={fieldClass}
              aria-label="Duration minutes"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-xs text-slate-400">Seconds</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={59}
              value={seconds}
              onChange={(e) => setSeconds(e.target.value)}
              placeholder="0"
              className={fieldClass}
              aria-label="Duration seconds"
            />
          </label>
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">Run type</span>
          <select
            value={runType}
            onChange={(e) => setRunType(e.target.value as RunType)}
            className={fieldClass}
            aria-label="Run type"
          >
            {RUN_TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">RPE (1–10)</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={10}
            value={rpe}
            onChange={(e) => setRpe(e.target.value)}
            placeholder="optional"
            className={fieldClass}
          />
        </label>
      </div>

      <div
        className="rounded-lg border border-slate-800 bg-slate-900/40 p-4"
        aria-live="polite"
      >
        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
          Average pace
        </p>
        {pace === null ? (
          <p className="mt-1 text-sm text-slate-500" data-testid="pace-value">
            Pace unavailable
          </p>
        ) : (
          <p
            className="mt-1 text-lg font-semibold text-emerald-300"
            data-testid="pace-value"
          >
            {formatPace(pace)}
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}

      {savedCount > 0 && !error && (
        <p role="status" className="text-sm text-emerald-400">
          Running session saved.
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={!canSave}
          className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save run"}
        </button>
      </div>
    </form>
  );
}
