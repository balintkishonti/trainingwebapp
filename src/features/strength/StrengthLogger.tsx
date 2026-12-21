/**
 * Strength session logger.
 *
 * Lets the user record one or more exercises, each with one or more sets
 * capturing weight in kilograms and repetition count. For every named exercise
 * it shows the best set from the user's most recent prior strength session
 * containing that exercise, computed by the pure domain selector
 * {@link previousBestSet}. A workout split (template) can be loaded from the
 * quick-selector at the top: this pre-fills the exercises and their default set
 * rows, and each empty set shows the exercise's last logged weight × reps as a
 * faint placeholder. The current exercise list can also be saved back as a new
 * template with the "Save as template" button.
 *
 * Saving persists the session as an {@link ActivityRecord} with a `strength`
 * payload through the {@link useActivities} data-access hook; the UI never
 * touches Dexie directly.
 */

import { useMemo, useState } from "react";
import type {
  ActivityRecord,
  ExerciseLog,
  SetEntry,
  WorkoutTemplate,
} from "../../domain/types";
import { previousBestSet } from "../../domain/aggregations";
import { toIsoDateKey } from "../../domain/dates";
import { useActivities, useTemplates } from "../../hooks";
import { useTranslation } from "../../i18n";

/** A set being edited: numeric inputs are held as strings until parsed. */
interface DraftSet {
  id: string;
  weightKg: string;
  reps: string;
}

/** An exercise being edited with its draft sets. */
interface DraftExercise {
  id: string;
  name: string;
  sets: DraftSet[];
}

/** Monotonic id source for draft rows (stable React keys, not persisted). */
let draftCounter = 0;
function nextDraftId(prefix: string): string {
  draftCounter += 1;
  return `${prefix}-${draftCounter}`;
}

function makeDraftSet(): DraftSet {
  return { id: nextDraftId("set"), weightKg: "", reps: "" };
}

function makeDraftExercise(name = ""): DraftExercise {
  return { id: nextDraftId("ex"), name, sets: [makeDraftSet()] };
}

/** Build draft exercises from a template, pre-filling the default set rows. */
function draftExercisesFromTemplate(template: WorkoutTemplate): DraftExercise[] {
  if (template.exercises.length === 0) return [makeDraftExercise()];
  return template.exercises.map((ex) => {
    const setCount = Math.max(1, Math.trunc(ex.defaultSets || 1));
    return {
      id: nextDraftId("ex"),
      name: ex.exerciseName,
      sets: Array.from({ length: setCount }, () => makeDraftSet()),
    };
  });
}

/** Parse a non-negative finite number from an input string, else null. */
function parseNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * Convert the draft exercises into persisted {@link ExerciseLog}s, keeping only
 * named exercises and sets whose weight and reps both parse to valid numbers.
 */
function toExerciseLogs(exercises: DraftExercise[]): ExerciseLog[] {
  const logs: ExerciseLog[] = [];
  for (const exercise of exercises) {
    const name = exercise.name.trim();
    if (name === "") {
      continue;
    }
    const sets: SetEntry[] = [];
    for (const set of exercise.sets) {
      const weightKg = parseNumber(set.weightKg);
      const reps = parseNumber(set.reps);
      if (weightKg === null || reps === null) {
        continue;
      }
      sets.push({ weightKg, reps });
    }
    if (sets.length > 0) {
      logs.push({ exercise: name, sets });
    }
  }
  return logs;
}

/** Format a previous best set for display. */
function formatBestSet(best: { weightKg: number; reps: number }): string {
  return `${best.weightKg} kg × ${best.reps}`;
}

const fieldClass =
  "min-h-11 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm " +
  "text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 " +
  "focus:outline-none focus:ring-1 focus:ring-emerald-500";

/**
 * The best previous set for one exercise, shown as guidance while logging.
 * Memoized per name/date so re-renders from editing other fields are cheap.
 */
function PreviousBest({
  history,
  exercise,
  before,
}: {
  history: ActivityRecord[];
  exercise: string;
  before: string;
}) {
  const { t } = useTranslation();
  const best = useMemo(() => {
    const name = exercise.trim();
    if (name === "") {
      return null;
    }
    return previousBestSet(history, name, before);
  }, [history, exercise, before]);

  if (exercise.trim() === "") {
    return null;
  }

  return (
    <p className="text-xs text-slate-400" aria-live="polite">
      {best ? (
        <>
          {t("strength.previousBestPrefix")}{" "}
          <span className="font-medium text-emerald-300">
            {formatBestSet(best)}
          </span>
        </>
      ) : (
        <span className="text-slate-500">{t("strength.noPrevious")}</span>
      )}
    </p>
  );
}

export interface StrengthLoggerProps {
  /** Default ISO date for the session; defaults to today (UTC). */
  initialDate?: string;
}

/**
 * Form to log a strength session and save it as an {@link ActivityRecord}.
 */
export function StrengthLogger({ initialDate }: StrengthLoggerProps) {
  const { t } = useTranslation();
  const defaultDate = initialDate ?? toIsoDateKey(new Date());

  // Previous-best lookups read the full history; writes also go through this
  // hook so the list refetches after a save.
  const { data: history, create } = useActivities({ sport: "strength" });
  const { data: templates, create: createTemplate } = useTemplates();

  const [date, setDate] = useState(defaultDate);
  const [durationMin, setDurationMin] = useState("");
  const [rpe, setRpe] = useState("");
  const [exercises, setExercises] = useState<DraftExercise[]>([
    makeDraftExercise(),
  ]);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [templateName, setTemplateName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [savedTemplate, setSavedTemplate] = useState(false);

  const historyRecords = history ?? [];
  const templateList = useMemo(
    () => [...(templates ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [templates],
  );

  /** Previous best set for an exercise, used as the set-input placeholder. */
  function placeholderFor(exerciseName: string): { weight: string; reps: string } {
    const name = exerciseName.trim();
    if (name === "") {
      return { weight: t("strength.weightPlaceholder"), reps: t("strength.repsPlaceholder") };
    }
    const best = previousBestSet(historyRecords, name, date);
    if (best === null) {
      return { weight: t("strength.weightPlaceholder"), reps: t("strength.repsPlaceholder") };
    }
    return { weight: String(best.weightKg), reps: String(best.reps) };
  }

  function loadEmptyTemplate() {
    setExercises([makeDraftExercise()]);
    setTemplateId(null);
    setTemplateName(null);
  }

  function loadTemplate(template: WorkoutTemplate) {
    setExercises(draftExercisesFromTemplate(template));
    setTemplateId(template.id);
    setTemplateName(template.name);
  }

  function updateExercise(id: string, patch: Partial<DraftExercise>) {
    setExercises((prev) =>
      prev.map((ex) => (ex.id === id ? { ...ex, ...patch } : ex)),
    );
  }

  function updateSet(exerciseId: string, setId: string, patch: Partial<DraftSet>) {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === exerciseId
          ? {
              ...ex,
              sets: ex.sets.map((s) =>
                s.id === setId ? { ...s, ...patch } : s,
              ),
            }
          : ex,
      ),
    );
  }

  function addSet(exerciseId: string) {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === exerciseId
          ? { ...ex, sets: [...ex.sets, makeDraftSet()] }
          : ex,
      ),
    );
  }

  function removeSet(exerciseId: string, setId: string) {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === exerciseId
          ? { ...ex, sets: ex.sets.filter((s) => s.id !== setId) }
          : ex,
      ),
    );
  }

  function addExercise() {
    setExercises((prev) => [...prev, makeDraftExercise()]);
  }

  function removeExercise(id: string) {
    setExercises((prev) => prev.filter((ex) => ex.id !== id));
  }

  function resetForm() {
    setDurationMin("");
    setRpe("");
    setExercises([makeDraftExercise()]);
    setTemplateId(null);
    setTemplateName(null);
  }

  const parsedLogs = toExerciseLogs(exercises);
  const canSave = !saving && date !== "" && parsedLogs.length > 0;
  const namedExerciseCount = exercises.filter(
    (ex) => ex.name.trim() !== "",
  ).length;

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const logs = toExerciseLogs(exercises);
    if (logs.length === 0) {
      setError(t("strength.errExercise"));
      return;
    }

    const duration = parseNumber(durationMin);
    const rpeValue = parseNumber(rpe);

    setSaving(true);
    try {
      await create({
        date,
        sport: "strength",
        durationMin: duration ?? 0,
        rpe: rpeValue === null ? null : rpeValue,
        payload: { kind: "strength", exercises: logs },
        ...(templateId ? { templateId } : {}),
        ...(templateName ? { templateName } : {}),
      });
      setSavedCount((n) => n + 1);
      resetForm();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : t("simple.errSave"),
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAsTemplate() {
    setError(null);
    setSavedTemplate(false);
    const templateExercises = exercises
      .map((ex) => {
        const name = ex.name.trim();
        const sets = ex.sets.length;
        const firstReps = parseNumber(ex.sets[0]?.reps ?? "");
        return {
          exerciseName: name,
          defaultSets: Math.max(1, sets),
          targetReps: firstReps ?? 10,
        };
      })
      .filter((ex) => ex.exerciseName !== "");

    if (templateExercises.length === 0) {
      setError(t("strength.errTemplateExercise"));
      return;
    }

    const name = window.prompt(t("strength.templateNamePrompt"));
    if (name === null) return;
    const trimmed = name.trim();
    if (trimmed === "") return;

    const created = await createTemplate({
      name: trimmed,
      exercises: templateExercises,
    });
    setTemplateId(created.id);
    setTemplateName(created.name);
    setSavedTemplate(true);
  }

  return (
    <form className="space-y-6" onSubmit={handleSave} aria-label={t("strength.label")}>
      <section
        aria-label={t("strength.chooseSplit")}
        className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/40 p-4"
      >
        <p className="text-sm font-medium text-slate-300">
          {t("strength.chooseSplit")}
        </p>
        <div className="flex flex-wrap gap-2">
          {templateList.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => loadTemplate(template)}
              aria-pressed={templateId === template.id}
              className={[
                "min-h-11 rounded-md border px-3 py-2 text-sm font-medium transition-colors",
                templateId === template.id
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-200"
                  : "border-slate-700 text-slate-200 hover:bg-slate-800",
              ].join(" ")}
            >
              {template.name}
            </button>
          ))}
          <button
            type="button"
            onClick={loadEmptyTemplate}
            aria-pressed={templateId === null}
            className={[
              "min-h-11 rounded-md border px-3 py-2 text-sm font-medium transition-colors",
              templateId === null
                ? "border-emerald-500 bg-emerald-500/15 text-emerald-200"
                : "border-slate-700 text-slate-200 hover:bg-slate-800",
            ].join(" ")}
          >
            {t("strength.emptyWorkout")}
          </button>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">{t("strength.date")}</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={fieldClass}
            required
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">{t("strength.duration")}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={durationMin}
            onChange={(e) => setDurationMin(e.target.value)}
            placeholder={t("strength.durationPlaceholder")}
            className={fieldClass}
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">{t("strength.rpe")}</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={10}
            value={rpe}
            onChange={(e) => setRpe(e.target.value)}
            placeholder={t("common.optional")}
            className={fieldClass}
          />
        </label>
      </div>

      <ul className="space-y-4">
        {exercises.map((exercise, index) => {
          const placeholder = placeholderFor(exercise.name);
          return (
            <li
              key={exercise.id}
              className="rounded-lg border border-slate-800 bg-slate-900/40 p-4"
            >
              <div className="flex items-end gap-3">
                <label className="flex-1 space-y-1 text-sm">
                  <span className="font-medium text-slate-300">
                    {t("strength.exerciseN", { n: index + 1 })}
                  </span>
                  <input
                    type="text"
                    value={exercise.name}
                    onChange={(e) =>
                      updateExercise(exercise.id, { name: e.target.value })
                    }
                    placeholder={t("strength.exercisePlaceholder")}
                    className={fieldClass}
                    aria-label={t("strength.exerciseNameAria", { n: index + 1 })}
                  />
                </label>
                {exercises.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeExercise(exercise.id)}
                    className="min-h-11 rounded-md px-2 py-2 text-sm text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                    aria-label={t("strength.removeExerciseN", { n: index + 1 })}
                  >
                    {t("template.remove")}
                  </button>
                )}
              </div>

              <div className="mt-2">
                <PreviousBest
                  history={historyRecords}
                  exercise={exercise.name}
                  before={date}
                />
              </div>

              <ul className="mt-3 space-y-2">
                {exercise.sets.map((set, setIndex) => (
                  <li key={set.id} className="flex items-center gap-2">
                    <span className="w-12 shrink-0 text-xs text-slate-500">
                      {t("strength.setN", { n: setIndex + 1 })}
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      value={set.weightKg}
                      onChange={(e) =>
                        updateSet(exercise.id, set.id, {
                          weightKg: e.target.value,
                        })
                      }
                      placeholder={placeholder.weight}
                      className={fieldClass}
                      aria-label={t("strength.setWeightAria", {
                        n: index + 1,
                        s: setIndex + 1,
                      })}
                    />
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={set.reps}
                      onChange={(e) =>
                        updateSet(exercise.id, set.id, { reps: e.target.value })
                      }
                      placeholder={placeholder.reps}
                      className={fieldClass}
                      aria-label={t("strength.setRepsAria", {
                        n: index + 1,
                        s: setIndex + 1,
                      })}
                    />
                    {exercise.sets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSet(exercise.id, set.id)}
                        className="min-h-11 shrink-0 rounded-md px-2 py-2 text-xs text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                        aria-label={t("strength.removeSet", {
                          n: index + 1,
                          s: setIndex + 1,
                        })}
                      >
                        ✕
                      </button>
                    )}
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => addSet(exercise.id)}
                className="mt-3 min-h-11 rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
              >
                {t("strength.addSet")}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={addExercise}
          className="min-h-11 rounded-md border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
        >
          {t("strength.addExercise")}
        </button>
        <button
          type="button"
          onClick={handleSaveAsTemplate}
          disabled={namedExerciseCount === 0}
          className="min-h-11 rounded-md border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t("strength.saveAsTemplate")}
        </button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}

      {savedTemplate && !error && (
        <p role="status" className="text-sm text-emerald-400">
          {t("strength.templateSaved")}
        </p>
      )}

      {savedCount > 0 && !error && (
        <p role="status" className="text-sm text-emerald-400">
          {t("strength.savedSession")}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={!canSave}
          className="min-h-11 rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? t("action.saving") : t("strength.save")}
        </button>
      </div>
    </form>
  );
}
