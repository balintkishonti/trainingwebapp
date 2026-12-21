/**
 * Inline editor for a completed {@link ActivityRecord}, shown inside the
 * calendar entry detail dialog.
 *
 * Edits the fields the user is most likely to correct after logging: duration
 * and RPE for every activity, plus the sport-specific payload — distance and
 * run type for a run, the note for a simple session, and the per-exercise sets
 * for a strength session. It collects values and reports a `Partial<
 * ActivityRecord>` patch to its parent, which persists it through
 * {@link IActivityRepository.update}; the form never touches the repository
 * itself.
 */

import { useState } from "react";
import type {
  ActivityRecord,
  ExerciseLog,
  RunType,
  SetEntry,
} from "../../domain/types";
import { useTranslation } from "../../i18n";
import type { TranslationKey } from "../../i18n";

const fieldClass =
  "min-h-11 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm " +
  "text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 " +
  "focus:outline-none focus:ring-1 focus:ring-emerald-500";

const RUN_TYPES: ReadonlyArray<{ value: RunType; labelKey: TranslationKey }> = [
  { value: "base", labelKey: "runType.base" },
  { value: "tempo", labelKey: "runType.tempo" },
  { value: "interval", labelKey: "runType.interval" },
];

/** Draft set with string-typed numeric inputs. */
interface DraftSet {
  weightKg: string;
  reps: string;
}

/** Draft exercise with its draft sets. */
interface DraftExercise {
  exercise: string;
  sets: DraftSet[];
}

/** Parse a non-negative finite number from an input string, else null. */
function parseNonNegative(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function seedDraftExercises(exercises: ExerciseLog[]): DraftExercise[] {
  return exercises.map((ex) => ({
    exercise: ex.exercise,
    sets: ex.sets.map((s) => ({
      weightKg: String(s.weightKg),
      reps: String(s.reps),
    })),
  }));
}

function toExerciseLogs(exercises: DraftExercise[]): ExerciseLog[] {
  const logs: ExerciseLog[] = [];
  for (const ex of exercises) {
    const name = ex.exercise.trim();
    if (name === "") continue;
    const sets: SetEntry[] = [];
    for (const s of ex.sets) {
      const weightKg = parseNonNegative(s.weightKg);
      const reps = parseNonNegative(s.reps);
      if (weightKg === null || reps === null) continue;
      sets.push({ weightKg, reps });
    }
    logs.push({ exercise: name, sets });
  }
  return logs;
}

export interface ActivityEditFormProps {
  activity: ActivityRecord;
  submitting?: boolean;
  onSubmit(patch: Partial<ActivityRecord>): void;
  onCancel(): void;
}

/** Form to edit a completed activity's mutable fields. */
export function ActivityEditForm({
  activity,
  submitting = false,
  onSubmit,
  onCancel,
}: ActivityEditFormProps) {
  const { t } = useTranslation();
  const [durationMin, setDurationMin] = useState(String(activity.durationMin));
  const [rpe, setRpe] = useState(activity.rpe === null ? "" : String(activity.rpe));

  // Running payload fields.
  const [distanceKm, setDistanceKm] = useState(
    activity.payload.kind === "running" ? String(activity.payload.distanceKm) : "",
  );
  const [runType, setRunType] = useState<RunType>(
    activity.payload.kind === "running" ? activity.payload.runType : "base",
  );

  // Simple payload field.
  const [note, setNote] = useState(
    activity.payload.kind === "simple" ? (activity.payload.note ?? "") : "",
  );

  // Strength payload field.
  const [exercises, setExercises] = useState<DraftExercise[]>(() =>
    activity.payload.kind === "strength"
      ? seedDraftExercises(activity.payload.exercises)
      : [],
  );

  const [error, setError] = useState<string | null>(null);

  function updateSet(exIndex: number, setIndex: number, patch: Partial<DraftSet>) {
    setExercises((list) =>
      list.map((ex, i) =>
        i === exIndex
          ? {
              ...ex,
              sets: ex.sets.map((s, j) =>
                j === setIndex ? { ...s, ...patch } : s,
              ),
            }
          : ex,
      ),
    );
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const duration = parseNonNegative(durationMin);
    if (duration === null) {
      setError(t("activityEdit.errDuration"));
      return;
    }
    const rpeValue = parseNonNegative(rpe);

    const patch: Partial<ActivityRecord> = {
      durationMin: duration,
      rpe: rpeValue === null ? null : rpeValue,
    };

    if (activity.payload.kind === "running") {
      const distance = parseNonNegative(distanceKm);
      if (distance === null) {
        setError(t("activityEdit.errDistance"));
        return;
      }
      patch.payload = {
        kind: "running",
        distanceKm: distance,
        durationSec: Math.round(duration * 60),
        runType,
      };
    } else if (activity.payload.kind === "simple") {
      patch.payload = {
        kind: "simple",
        nature: activity.payload.nature,
        ...(note.trim() !== "" ? { note: note.trim() } : {}),
      };
    } else if (activity.payload.kind === "strength") {
      patch.payload = { kind: "strength", exercises: toExerciseLogs(exercises) };
    }

    onSubmit(patch);
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit} aria-label={t("activityEdit.label")}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">
            {t("activityEdit.duration")}
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={durationMin}
            onChange={(e) => setDurationMin(e.target.value)}
            className={fieldClass}
            aria-label={t("activityEdit.durationAria")}
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">
            {t("activityEdit.rpe")}
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={10}
            value={rpe}
            onChange={(e) => setRpe(e.target.value)}
            placeholder={t("common.optional")}
            className={fieldClass}
            aria-label={t("detail.rpe")}
          />
        </label>
      </div>

      {activity.payload.kind === "running" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="font-medium text-slate-300">
              {t("activityEdit.distance")}
            </span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={distanceKm}
              onChange={(e) => setDistanceKm(e.target.value)}
              className={fieldClass}
              aria-label={t("activityEdit.distance")}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium text-slate-300">
              {t("detail.runType")}
            </span>
            <select
              value={runType}
              onChange={(e) => setRunType(e.target.value as RunType)}
              className={fieldClass}
              aria-label={t("detail.runType")}
            >
              {RUN_TYPES.map((o) => (
                <option key={o.value} value={o.value}>
                  {t(o.labelKey)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {activity.payload.kind === "simple" && (
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-300">
            {t("activityEdit.note")}
          </span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder={t("common.optional")}
            className={fieldClass}
            aria-label={t("activityEdit.note")}
          />
        </label>
      )}

      {activity.payload.kind === "strength" && exercises.length > 0 && (
        <div className="space-y-3">
          {exercises.map((ex, exIndex) => (
            <div
              key={exIndex}
              className="rounded-md border border-slate-800 bg-slate-900/40 p-3"
            >
              <p className="text-sm font-medium text-slate-200">{ex.exercise}</p>
              <ul className="mt-2 space-y-2">
                {ex.sets.map((s, setIndex) => (
                  <li key={setIndex} className="flex items-center gap-2">
                    <span className="w-12 shrink-0 text-xs text-slate-500">
                      {t("start.set", { n: setIndex + 1 })}
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      value={s.weightKg}
                      onChange={(e) =>
                        updateSet(exIndex, setIndex, { weightKg: e.target.value })
                      }
                      placeholder="kg"
                      className={fieldClass}
                      aria-label={`${ex.exercise} set ${setIndex + 1} weight in kilograms`}
                    />
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={s.reps}
                      onChange={(e) =>
                        updateSet(exIndex, setIndex, { reps: e.target.value })
                      }
                      placeholder="reps"
                      className={fieldClass}
                      aria-label={`${ex.exercise} set ${setIndex + 1} reps`}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
        >
          {t("action.cancel")}
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-emerald-500 px-3 py-1.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
        >
          {submitting ? t("action.saving") : t("action.save")}
        </button>
      </div>
    </form>
  );
}
