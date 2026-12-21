/**
 * Strength session logger.
 *
 * Each exercise defaults to a compact single-row entry — one set count, one rep
 * count, and one weight — so a typical session stays short instead of listing
 * every set. The previous session is summarized on one line beneath the name
 * (e.g. "Last: 3 × 10 @ 60 kg"), and "Copy last workout" fills those same three
 * fields from the most recent matching session. An exercise that needs
 * different weights per set (a pyramid) can be expanded to individual Set 1 /
 * Set 2 / … rows with the "Split sets" toggle, and collapsed back again.
 *
 * On save, a compact exercise is expanded to the existing `{ weightKg, reps }[]`
 * set array (`setsCount` identical sets) via {@link compactEntryToLog}, so the
 * Dexie schema, calendar, weekly summaries, and statistics keep computing total
 * volume and set counts unchanged. Persistence goes through the
 * {@link useActivities} hook; the UI never touches Dexie directly.
 */

import { useMemo, useState } from "react";
import type {
  ActivityRecord,
  ExerciseLog,
  SetEntry,
  WorkoutTemplate,
} from "../../domain/types";
import { lastExerciseSets, previousBestSet } from "../../domain/aggregations";
import { compactEntryToLog, summarizeSets } from "../../domain/strengthEntry";
import { toIsoDateKey } from "../../domain/dates";
import { useActivities, useTemplates } from "../../hooks";
import { useTranslation } from "../../i18n";

/** A set being edited in per-set mode; numeric inputs held as strings. */
interface DraftSet {
  id: string;
  weightKg: string;
  reps: string;
}

/**
 * An exercise being edited. `mode` selects between the compact single-row view
 * (`setsCount`/`reps`/`weightKg`) and the expanded per-set view (`sets`). Both
 * field sets are kept so toggling back and forth never loses what was typed.
 */
interface DraftExercise {
  id: string;
  name: string;
  mode: "compact" | "perSet";
  setsCount: string;
  reps: string;
  weightKg: string;
  sets: DraftSet[];
}

/** Monotonic id source for draft rows (stable React keys, not persisted). */
let draftCounter = 0;
function nextDraftId(prefix: string): string {
  draftCounter += 1;
  return `${prefix}-${draftCounter}`;
}

function makeDraftSet(weightKg = "", reps = ""): DraftSet {
  return { id: nextDraftId("set"), weightKg, reps };
}

/** A fresh compact exercise with a sensible default set count and reps. */
function makeDraftExercise(
  name = "",
  setsCount = "3",
  reps = "10",
): DraftExercise {
  return {
    id: nextDraftId("ex"),
    name,
    mode: "compact",
    setsCount,
    reps,
    weightKg: "",
    sets: [makeDraftSet()],
  };
}

/**
 * Build compact draft exercises from a template, seeding each row with the
 * template's default set count and target reps. The logger opens compact.
 */
function draftExercisesFromTemplate(template: WorkoutTemplate): DraftExercise[] {
  if (template.exercises.length === 0) return [makeDraftExercise()];
  return template.exercises.map((ex) =>
    makeDraftExercise(
      ex.exerciseName,
      String(Math.max(1, Math.trunc(ex.defaultSets || 1))),
      String(ex.targetReps),
    ),
  );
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

/** Parse a non-negative integer count from an input string, defaulting to 0. */
function parseCount(value: string): number {
  const n = parseNumber(value);
  return n === null ? 0 : Math.trunc(n);
}

/**
 * Convert one draft exercise into a persisted {@link ExerciseLog}, or `null`
 * when it has no named exercise or no valid sets.
 *
 * Compact exercises are expanded to `setsCount` identical sets through the pure
 * {@link compactEntryToLog} helper, so the stored shape is identical to what
 * the per-set form produces. Per-set exercises keep only sets whose weight and
 * reps both parse.
 */
function draftToLog(exercise: DraftExercise): ExerciseLog | null {
  const name = exercise.name.trim();
  if (name === "") return null;

  if (exercise.mode === "compact") {
    const weightKg = parseNumber(exercise.weightKg);
    const reps = parseNumber(exercise.reps);
    const setsCount = parseCount(exercise.setsCount);
    if (weightKg === null || reps === null || setsCount <= 0) {
      return null;
    }
    return compactEntryToLog({ exercise: name, setsCount, reps, weightKg });
  }

  const sets: SetEntry[] = [];
  for (const set of exercise.sets) {
    const weightKg = parseNumber(set.weightKg);
    const reps = parseNumber(set.reps);
    if (weightKg === null || reps === null) continue;
    sets.push({ weightKg, reps });
  }
  return sets.length > 0 ? { exercise: name, sets } : null;
}

/** Convert every draft exercise into logs, dropping incomplete rows. */
function toExerciseLogs(exercises: DraftExercise[]): ExerciseLog[] {
  const logs: ExerciseLog[] = [];
  for (const exercise of exercises) {
    const log = draftToLog(exercise);
    if (log) logs.push(log);
  }
  return logs;
}

const fieldClass =
  "min-h-11 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm " +
  "text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 " +
  "focus:outline-none focus:ring-1 focus:ring-indigo-500";

/**
 * The previous session for one exercise, summarized on a single line as
 * "Last: {sets} × {reps} @ {weight} kg". Memoized per name/date.
 */
function PreviousSummary({
  history,
  exercise,
  before,
}: {
  history: ActivityRecord[];
  exercise: string;
  before: string;
}) {
  const { t } = useTranslation();
  const summary = useMemo(() => {
    const name = exercise.trim();
    if (name === "") return null;
    const sets = lastExerciseSets(history, name, before);
    return sets ? summarizeSets(sets) : null;
  }, [history, exercise, before]);

  if (exercise.trim() === "") {
    return null;
  }

  return (
    <p className="text-xs text-slate-400" aria-live="polite">
      {summary ? (
        <>
          {t("strength.lastPrefix")}{" "}
          <span className="font-medium text-orange-300">
            {t("strength.lastSummary", {
              sets: summary.setsCount,
              reps: summary.reps,
              weight: summary.weightKg,
            })}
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
  const [copiedLast, setCopiedLast] = useState(false);

  const historyRecords = history ?? [];
  const templateList = useMemo(
    () => [...(templates ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [templates],
  );

  /** Last session's weight/reps for an exercise, used as compact placeholders. */
  function placeholderFor(exerciseName: string): { weight: string; reps: string } {
    const name = exerciseName.trim();
    const fallback = {
      weight: t("strength.weightPlaceholder"),
      reps: t("strength.repsPlaceholder"),
    };
    if (name === "") return fallback;
    const best = previousBestSet(historyRecords, name, date);
    if (best === null) return fallback;
    return { weight: String(best.weightKg), reps: String(best.reps) };
  }

  function loadEmptyTemplate() {
    setExercises([makeDraftExercise()]);
    setTemplateId(null);
    setTemplateName(null);
    setCopiedLast(false);
  }

  function loadTemplate(template: WorkoutTemplate) {
    setExercises(draftExercisesFromTemplate(template));
    setTemplateId(template.id);
    setTemplateName(template.name);
    setCopiedLast(false);
  }

  /**
   * Copy the last workout into the compact fields: for every named exercise,
   * summarize its most recent prior session to `setsCount × reps @ weight` and
   * fill the compact row. Exercises with no prior data keep their values. A
   * per-set exercise is collapsed back to compact so the copied summary shows.
   */
  function copyLastWorkout() {
    let filledAny = false;
    setExercises((prev) =>
      prev.map((ex) => {
        const name = ex.name.trim();
        if (name === "") return ex;
        const sets = lastExerciseSets(historyRecords, name, date);
        const summary = sets ? summarizeSets(sets) : null;
        if (summary === null) return ex;
        filledAny = true;
        return {
          ...ex,
          mode: "compact",
          setsCount: String(summary.setsCount),
          reps: String(summary.reps),
          weightKg: String(summary.weightKg),
        };
      }),
    );
    setCopiedLast(filledAny);
    setError(filledAny ? null : t("strength.noLastWorkout"));
  }

  /** Whether at least one named exercise has a prior session to copy from. */
  const canCopyLast = exercises.some((ex) => {
    const name = ex.name.trim();
    return name !== "" && lastExerciseSets(historyRecords, name, date) !== null;
  });

  function updateExercise(id: string, patch: Partial<DraftExercise>) {
    setExercises((prev) =>
      prev.map((ex) => (ex.id === id ? { ...ex, ...patch } : ex)),
    );
  }

  /**
   * Toggle one exercise between compact and per-set mode, carrying the values
   * across so nothing typed is lost. Compact → per-set expands the single row
   * into `setsCount` identical set rows; per-set → compact summarizes the rows
   * back into one row (using the heaviest set as the representative values).
   */
  function toggleMode(id: string) {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== id) return ex;
        if (ex.mode === "compact") {
          const count = Math.max(1, parseCount(ex.setsCount) || 1);
          const rows = Array.from({ length: count }, () =>
            makeDraftSet(ex.weightKg, ex.reps),
          );
          return { ...ex, mode: "perSet", sets: rows };
        }
        // per-set → compact: summarize the typed sets into one row.
        const sets: SetEntry[] = [];
        for (const s of ex.sets) {
          const weightKg = parseNumber(s.weightKg);
          const reps = parseNumber(s.reps);
          if (weightKg !== null && reps !== null) sets.push({ weightKg, reps });
        }
        const summary = summarizeSets(sets);
        return {
          ...ex,
          mode: "compact",
          setsCount: String(ex.sets.length || 1),
          reps: summary ? String(summary.reps) : ex.reps,
          weightKg: summary ? String(summary.weightKg) : ex.weightKg,
        };
      }),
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
    setCopiedLast(false);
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
      setError(cause instanceof Error ? cause.message : t("simple.errSave"));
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
        // Derive the template's default set/rep from whichever mode is active.
        const defaultSets =
          ex.mode === "compact"
            ? Math.max(1, parseCount(ex.setsCount))
            : Math.max(1, ex.sets.length);
        const targetReps =
          ex.mode === "compact"
            ? (parseNumber(ex.reps) ?? 10)
            : (parseNumber(ex.sets[0]?.reps ?? "") ?? 10);
        return { exerciseName: name, defaultSets, targetReps };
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
                  ? "border-orange-500 bg-orange-500/15 text-orange-200"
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
                ? "border-orange-500 bg-orange-500/15 text-orange-200"
                : "border-slate-700 text-slate-200 hover:bg-slate-800",
            ].join(" ")}
          >
            {t("strength.emptyWorkout")}
          </button>
        </div>
        <div className="space-y-1">
          <button
            type="button"
            onClick={copyLastWorkout}
            disabled={!canCopyLast}
            className="min-h-11 rounded-md border border-orange-600/60 bg-orange-500/10 px-3 py-2 text-sm font-medium text-orange-200 transition-colors hover:bg-orange-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t("strength.copyLastWorkout")}
          </button>
          <p className="text-xs text-slate-500">{t("strength.copyLastHint")}</p>
          {copiedLast && (
            <p role="status" className="text-xs text-emerald-400">
              {t("strength.copiedLast")}
            </p>
          )}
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
          const isCompact = exercise.mode === "compact";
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

              <div className="mt-2 flex items-center justify-between gap-3">
                <PreviousSummary
                  history={historyRecords}
                  exercise={exercise.name}
                  before={date}
                />
                <button
                  type="button"
                  onClick={() => toggleMode(exercise.id)}
                  aria-pressed={!isCompact}
                  className="shrink-0 rounded-md border border-slate-700 px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
                >
                  {isCompact
                    ? t("strength.splitSets")
                    : t("strength.combineSets")}
                </button>
              </div>

              {isCompact ? (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <label className="space-y-1 text-sm">
                    <span className="text-xs text-slate-400">
                      {t("strength.sets")}
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={exercise.setsCount}
                      onChange={(e) =>
                        updateExercise(exercise.id, { setsCount: e.target.value })
                      }
                      className={fieldClass}
                      aria-label={t("strength.setsCountAria", { n: index + 1 })}
                    />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="text-xs text-slate-400">
                      {t("strength.reps")}
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={exercise.reps}
                      onChange={(e) =>
                        updateExercise(exercise.id, { reps: e.target.value })
                      }
                      placeholder={placeholder.reps}
                      className={fieldClass}
                      aria-label={t("strength.repsAria", { n: index + 1 })}
                    />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="text-xs text-slate-400">
                      {t("strength.kg")}
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      value={exercise.weightKg}
                      onChange={(e) =>
                        updateExercise(exercise.id, { weightKg: e.target.value })
                      }
                      placeholder={placeholder.weight}
                      className={fieldClass}
                      aria-label={t("strength.weightAria", { n: index + 1 })}
                    />
                  </label>
                </div>
              ) : (
                <>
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
                </>
              )}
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
          className="min-h-11 rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? t("action.saving") : t("strength.save")}
        </button>
      </div>
    </form>
  );
}
