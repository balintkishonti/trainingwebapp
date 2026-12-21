/**
 * Form for creating and editing a {@link PlannedSession} (Requirements 8.1,
 * 8.2, 8.3).
 *
 * Captures a date, time, sport, and participant list. When the chosen sport is
 * strength training, it reveals an editable planned exercise list where each
 * row has a planned set count and repetition count (Requirement 8.2). The form
 * is a controlled presentational component: it owns only its draft state and
 * reports the normalized values to `onSubmit`; persistence lives in the parent
 * through the {@link usePlannedSessions} hook, so this component never touches
 * Dexie directly (Requirement 3.3).
 */

import { useState } from "react";
import type {
  PlannedExercise,
  PlannedSession,
  Sport,
  UserRef,
} from "../../domain/types";

/** Pre-defined sports offered as presets, plus a "custom" sentinel. */
const PRESET_SPORTS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "strength", label: "Strength" },
  { value: "running", label: "Running" },
  { value: "football", label: "Football" },
  { value: "tennis", label: "Tennis" },
];

/** Sentinel option value that reveals the custom-sport text input. */
const CUSTOM_SPORT = "__custom__";

/** Sport value that enables the planned exercise list. */
const STRENGTH: Sport = "strength";

const fieldClass =
  "w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm " +
  "text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 " +
  "focus:outline-none focus:ring-1 focus:ring-emerald-500";

/** Normalized values reported by the form on submit. */
export interface PlannedSessionFormValues {
  date: string;
  time: string;
  sport: Sport;
  participants: UserRef[];
  plannedExercises?: PlannedExercise[];
}

/** Draft row for a planned exercise (string-typed while editing). */
interface ExerciseDraft {
  exercise: string;
  plannedSets: string;
  plannedReps: string;
}

export interface PlannedSessionFormProps {
  /** Existing session to edit; omit to create a new one. */
  initial?: PlannedSession;
  /** True while the parent is persisting a submit. */
  submitting?: boolean;
  onSubmit(values: PlannedSessionFormValues): void;
  onCancel(): void;
}

/** Parse a non-negative integer from an input string, defaulting to 0. */
function parseCount(value: string): number {
  const n = Number(value.trim());
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
}

/** Map a stored planned exercise to an editable draft row. */
function toExerciseDraft(ex: PlannedExercise): ExerciseDraft {
  return {
    exercise: ex.exercise,
    plannedSets: String(ex.plannedSets),
    plannedReps: String(ex.plannedReps),
  };
}

export function PlannedSessionForm({
  initial,
  submitting = false,
  onSubmit,
  onCancel,
}: PlannedSessionFormProps) {
  const initialSportIsPreset =
    initial === undefined ||
    PRESET_SPORTS.some((p) => p.value === initial.sport);

  const [date, setDate] = useState(initial?.date ?? "");
  const [time, setTime] = useState(initial?.time ?? "");
  const [sportChoice, setSportChoice] = useState<string>(
    initial === undefined
      ? STRENGTH
      : initialSportIsPreset
        ? initial.sport
        : CUSTOM_SPORT,
  );
  const [customSport, setCustomSport] = useState(
    initialSportIsPreset ? "" : (initial?.sport ?? ""),
  );
  const [participants, setParticipants] = useState<string[]>(
    initial?.participants.map((p) => p.userName) ?? [],
  );
  const [newParticipant, setNewParticipant] = useState("");
  const [exercises, setExercises] = useState<ExerciseDraft[]>(
    initial?.plannedExercises?.map(toExerciseDraft) ?? [],
  );
  const [error, setError] = useState<string | null>(null);

  const isCustom = sportChoice === CUSTOM_SPORT;
  const resolvedSport: Sport = isCustom ? customSport.trim() : sportChoice;
  const isStrength = resolvedSport === STRENGTH;

  function addParticipant() {
    const name = newParticipant.trim();
    if (name === "") return;
    setParticipants((list) => [...list, name]);
    setNewParticipant("");
  }

  function removeParticipant(index: number) {
    setParticipants((list) => list.filter((_, i) => i !== index));
  }

  function addExercise() {
    setExercises((list) => [
      ...list,
      { exercise: "", plannedSets: "3", plannedReps: "10" },
    ]);
  }

  function updateExercise(index: number, patch: Partial<ExerciseDraft>) {
    setExercises((list) =>
      list.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  }

  function removeExercise(index: number) {
    setExercises((list) => list.filter((_, i) => i !== index));
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (date === "") {
      setError("Choose a date before saving.");
      return;
    }
    if (time === "") {
      setError("Choose a time before saving.");
      return;
    }
    if (resolvedSport === "") {
      setError("Choose or enter a sport before saving.");
      return;
    }

    // A participant's display name doubles as a stable local userId in the
    // single-user release; a future backend replaces this with real refs.
    const participantRefs: UserRef[] = participants
      .map((name) => name.trim())
      .filter((name) => name !== "")
      .map((name) => ({ userId: name, userName: name }));

    let plannedExercises: PlannedExercise[] | undefined;
    if (isStrength) {
      const cleaned = exercises
        .map((row) => ({
          exercise: row.exercise.trim(),
          plannedSets: parseCount(row.plannedSets),
          plannedReps: parseCount(row.plannedReps),
        }))
        .filter((row) => row.exercise !== "");
      plannedExercises = cleaned.length > 0 ? cleaned : undefined;
    }

    onSubmit({
      date,
      time,
      sport: resolvedSport,
      participants: participantRefs,
      ...(plannedExercises ? { plannedExercises } : {}),
    });
  }

  return (
    <form
      className="space-y-5 rounded-lg border border-slate-800 bg-slate-900/60 p-4"
      onSubmit={handleSubmit}
      aria-label={initial ? "Edit planned session" : "New planned session"}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">Date</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={fieldClass}
            aria-label="Date"
            required
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">Time</span>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={fieldClass}
            aria-label="Time"
            required
          />
        </label>
      </div>

      <label className="space-y-1 text-sm">
        <span className="font-medium text-slate-300">Sport</span>
        <select
          value={sportChoice}
          onChange={(e) => setSportChoice(e.target.value)}
          className={fieldClass}
          aria-label="Sport"
        >
          {PRESET_SPORTS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
          <option value={CUSTOM_SPORT}>Custom sport…</option>
        </select>
      </label>

      {isCustom && (
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">Custom sport name</span>
          <input
            type="text"
            value={customSport}
            onChange={(e) => setCustomSport(e.target.value)}
            placeholder="e.g. Basketball"
            className={fieldClass}
            aria-label="Custom sport name"
          />
        </label>
      )}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-300">
          Participants
        </legend>
        {participants.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {participants.map((name, index) => (
              <li
                key={`${name}-${index}`}
                className="flex items-center gap-2 rounded-full bg-slate-800 px-3 py-1 text-sm text-slate-200"
              >
                <span>{name}</span>
                <button
                  type="button"
                  onClick={() => removeParticipant(index)}
                  aria-label={`Remove participant ${name}`}
                  className="text-slate-400 transition-colors hover:text-rose-300"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <input
            type="text"
            value={newParticipant}
            onChange={(e) => setNewParticipant(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addParticipant();
              }
            }}
            placeholder="Add a participant"
            className={fieldClass}
            aria-label="New participant name"
          />
          <button
            type="button"
            onClick={addParticipant}
            className="whitespace-nowrap rounded-md border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800"
          >
            Add
          </button>
        </div>
      </fieldset>

      {isStrength && (
        <fieldset className="space-y-3">
          <div className="flex items-center justify-between">
            <legend className="text-sm font-medium text-slate-300">
              Planned exercises
            </legend>
            <button
              type="button"
              onClick={addExercise}
              className="rounded-md border border-slate-700 px-3 py-1 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800"
            >
              Add exercise
            </button>
          </div>
          {exercises.length === 0 ? (
            <p className="text-sm italic text-slate-500">
              No planned exercises. Add one to pre-fill the strength logger.
            </p>
          ) : (
            <ul className="space-y-2">
              {exercises.map((row, index) => (
                <li
                  key={index}
                  className="grid grid-cols-[1fr_auto_auto_auto] items-end gap-2"
                >
                  <label className="space-y-1 text-sm">
                    <span className="text-xs text-slate-400">
                      Exercise {index + 1}
                    </span>
                    <input
                      type="text"
                      value={row.exercise}
                      onChange={(e) =>
                        updateExercise(index, { exercise: e.target.value })
                      }
                      placeholder="e.g. Squat"
                      className={fieldClass}
                      aria-label={`Exercise ${index + 1}`}
                    />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="text-xs text-slate-400">Sets</span>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={row.plannedSets}
                      onChange={(e) =>
                        updateExercise(index, { plannedSets: e.target.value })
                      }
                      className={`${fieldClass} w-20`}
                      aria-label={`Exercise ${index + 1} planned sets`}
                    />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="text-xs text-slate-400">Reps</span>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={row.plannedReps}
                      onChange={(e) =>
                        updateExercise(index, { plannedReps: e.target.value })
                      }
                      className={`${fieldClass} w-20`}
                      aria-label={`Exercise ${index + 1} planned reps`}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => removeExercise(index)}
                    aria-label={`Remove exercise ${index + 1}`}
                    className="rounded-md px-2 py-2 text-sm font-medium text-rose-300 transition-colors hover:bg-rose-500/10"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
      )}

      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting
            ? "Saving…"
            : initial
              ? "Save changes"
              : "Create planned session"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
