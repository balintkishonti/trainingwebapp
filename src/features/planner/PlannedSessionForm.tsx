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
  WorkoutTemplate,
} from "../../domain/types";
import { useTemplates } from "../../hooks";
import { useTranslation } from "../../i18n";
import type { TranslationKey } from "../../i18n";
import { MAX_REPEAT_WEEKS, MIN_REPEAT_WEEKS } from "../../domain/recurrence";

/** Pre-defined sports offered as presets, plus a "custom" sentinel. */
const PRESET_SPORTS: ReadonlyArray<{ value: string; labelKey: TranslationKey }> = [
  { value: "strength", labelKey: "sport.strength" },
  { value: "running", labelKey: "sport.running" },
  { value: "football", labelKey: "sport.football" },
  { value: "tennis", labelKey: "sport.tennis" },
];

/** Sentinel option value that reveals the custom-sport text input. */
const CUSTOM_SPORT = "__custom__";

/** Sport value that enables the planned exercise list. */
const STRENGTH: Sport = "strength";

const fieldClass =
  "min-h-11 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm " +
  "text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 " +
  "focus:outline-none focus:ring-1 focus:ring-indigo-500";

/** Normalized values reported by the form on submit. */
export interface PlannedSessionFormValues {
  date: string;
  time: string;
  sport: Sport;
  participants: UserRef[];
  plannedExercises?: PlannedExercise[];
  templateId?: string;
  templateName?: string;
  /**
   * Number of weekly occurrences to create, 1 meaning no repeat. Only
   * meaningful when creating a new session; omitted (treated as 1) when
   * editing an existing one.
   */
  repeatWeeks?: number;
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
  /** Default date for a new session (e.g. the clicked calendar day). */
  initialDate?: string;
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
  initialDate,
  submitting = false,
  onSubmit,
  onCancel,
}: PlannedSessionFormProps) {
  const { t } = useTranslation();
  const initialSportIsPreset =
    initial === undefined ||
    PRESET_SPORTS.some((p) => p.value === initial.sport);

  const [date, setDate] = useState(initial?.date ?? initialDate ?? "");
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
  const [templateId, setTemplateId] = useState<string | null>(
    initial?.templateId ?? null,
  );
  const [templateName, setTemplateName] = useState<string | null>(
    initial?.templateName ?? null,
  );
  // Weekly recurrence: only offered when creating a new session. `repeatOn`
  // toggles the control; `repeatWeeks` is the total occurrence count.
  const isEditing = initial !== undefined;
  const [repeatOn, setRepeatOn] = useState(false);
  const [repeatWeeks, setRepeatWeeks] = useState(2);
  const [error, setError] = useState<string | null>(null);

  const { data: templates } = useTemplates();
  const templateList = [...(templates ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name),
  );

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

  function loadTemplate(template: WorkoutTemplate) {
    setExercises(
      template.exercises.map((ex) => ({
        exercise: ex.exerciseName,
        plannedSets: String(ex.defaultSets),
        plannedReps: String(ex.targetReps),
      })),
    );
    setTemplateId(template.id);
    setTemplateName(template.name);
  }

  function clearTemplate() {
    setTemplateId(null);
    setTemplateName(null);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (date === "") {
      setError(t("planned.errDate"));
      return;
    }
    if (time === "") {
      setError(t("planned.errTime"));
      return;
    }
    if (resolvedSport === "") {
      setError(t("planned.errSport"));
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

    // Recurrence applies to new sessions only. When off (or editing), a single
    // occurrence is created, so repeatWeeks collapses to 1.
    const resolvedRepeatWeeks = !isEditing && repeatOn ? repeatWeeks : 1;

    onSubmit({
      date,
      time,
      sport: resolvedSport,
      participants: participantRefs,
      ...(plannedExercises ? { plannedExercises } : {}),
      ...(isStrength && templateId ? { templateId } : {}),
      ...(isStrength && templateName ? { templateName } : {}),
      repeatWeeks: resolvedRepeatWeeks,
    });
  }

  return (
    <form
      className="space-y-5 rounded-lg border border-slate-800 bg-slate-900/60 p-4"
      onSubmit={handleSubmit}
      aria-label={initial ? t("calendar.editPlanned") : t("calendar.newPlanned")}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">{t("planned.date")}</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={fieldClass}
            aria-label={t("planned.date")}
            required
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">{t("planned.time")}</span>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={fieldClass}
            aria-label={t("planned.time")}
            required
          />
        </label>
      </div>

      <label className="space-y-1 text-sm">
        <span className="font-medium text-slate-300">{t("planned.sport")}</span>
        <select
          value={sportChoice}
          onChange={(e) => setSportChoice(e.target.value)}
          className={fieldClass}
          aria-label={t("planned.sport")}
        >
          {PRESET_SPORTS.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.labelKey)}
            </option>
          ))}
          <option value={CUSTOM_SPORT}>{t("planned.customSport")}</option>
        </select>
      </label>

      {isCustom && (
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-300">
            {t("planned.customSportName")}
          </span>
          <input
            type="text"
            value={customSport}
            onChange={(e) => setCustomSport(e.target.value)}
            placeholder={t("planned.customSportPlaceholder")}
            className={fieldClass}
            aria-label={t("planned.customSportName")}
          />
        </label>
      )}

      {!isEditing && (
        <fieldset className="space-y-2 rounded-md border border-slate-800 bg-slate-900/40 p-3">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-300">
            <input
              type="checkbox"
              checked={repeatOn}
              onChange={(e) => setRepeatOn(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-indigo-500 focus:ring-indigo-500"
            />
            <span>{t("planned.repeatWeekly")}</span>
          </label>
          {repeatOn && (
            <label className="space-y-1 text-sm">
              <span className="text-xs text-slate-400">
                {t("planned.repeatWeeks")}
              </span>
              <select
                value={repeatWeeks}
                onChange={(e) => setRepeatWeeks(Number(e.target.value))}
                className={`${fieldClass} sm:w-48`}
                aria-label={t("planned.repeatWeeks")}
              >
                {Array.from(
                  { length: MAX_REPEAT_WEEKS - (MIN_REPEAT_WEEKS + 1) + 1 },
                  (_, i) => MIN_REPEAT_WEEKS + 1 + i,
                ).map((weeks) => (
                  <option key={weeks} value={weeks}>
                    {t("planned.repeatWeeksOption", { n: weeks })}
                  </option>
                ))}
              </select>
            </label>
          )}
          <p className="text-xs text-slate-500">{t("planned.repeatHint")}</p>
        </fieldset>
      )}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-300">
          {t("planned.participants")}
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
                  aria-label={t("planned.removeParticipant", { name })}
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
            placeholder={t("planned.addParticipant")}
            className={fieldClass}
            aria-label={t("planned.newParticipantName")}
          />
          <button
            type="button"
            onClick={addParticipant}
            className="whitespace-nowrap rounded-md border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800"
          >
            {t("planned.add")}
          </button>
        </div>
      </fieldset>

      {isStrength && templateList.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-300">
            {t("planned.chooseSplit")}
          </legend>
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
              onClick={clearTemplate}
              aria-pressed={templateId === null}
              className={[
                "min-h-11 rounded-md border px-3 py-2 text-sm font-medium transition-colors",
                templateId === null
                  ? "border-orange-500 bg-orange-500/15 text-orange-200"
                  : "border-slate-700 text-slate-200 hover:bg-slate-800",
              ].join(" ")}
            >
              {t("planned.noSplit")}
            </button>
          </div>
        </fieldset>
      )}

      {isStrength && (
        <fieldset className="space-y-3">
          <div className="flex items-center justify-between">
            <legend className="text-sm font-medium text-slate-300">
              {t("planned.plannedExercises")}
            </legend>
            <button
              type="button"
              onClick={addExercise}
              className="rounded-md border border-slate-700 px-3 py-1 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800"
            >
              {t("planned.addExercise")}
            </button>
          </div>
          {exercises.length === 0 ? (
            <p className="text-sm italic text-slate-500">
              {t("planned.noExercises")}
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
                      {t("planned.exercise", { n: index + 1 })}
                    </span>
                    <input
                      type="text"
                      value={row.exercise}
                      onChange={(e) =>
                        updateExercise(index, { exercise: e.target.value })
                      }
                      placeholder={t("planned.exercisePlaceholder")}
                      className={fieldClass}
                      aria-label={t("planned.exercise", { n: index + 1 })}
                    />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="text-xs text-slate-400">
                      {t("planned.sets")}
                    </span>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={row.plannedSets}
                      onChange={(e) =>
                        updateExercise(index, { plannedSets: e.target.value })
                      }
                      className={`${fieldClass} w-20`}
                      aria-label={t("planned.plannedSetsAria", { n: index + 1 })}
                    />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="text-xs text-slate-400">
                      {t("planned.reps")}
                    </span>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={row.plannedReps}
                      onChange={(e) =>
                        updateExercise(index, { plannedReps: e.target.value })
                      }
                      className={`${fieldClass} w-20`}
                      aria-label={t("planned.plannedRepsAria", { n: index + 1 })}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => removeExercise(index)}
                    aria-label={t("planned.removeExercise", { n: index + 1 })}
                    className="rounded-md px-2 py-2 text-sm font-medium text-rose-300 transition-colors hover:bg-rose-500/10"
                  >
                    {t("planner.remove")}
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
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting
            ? t("action.saving")
            : initial
              ? t("action.save")
              : t("planned.create")}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100"
        >
          {t("action.cancel")}
        </button>
      </div>
    </form>
  );
}
