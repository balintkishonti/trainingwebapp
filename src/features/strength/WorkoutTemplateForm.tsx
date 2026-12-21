/**
 * Create/edit form for a {@link WorkoutTemplate} (a workout split).
 *
 * Captures a template name and an ordered list of exercises, each with a
 * default set count, a target rep count, and optional notes. This is a
 * controlled, storage-agnostic form: it reports validated values via
 * {@link WorkoutTemplateFormProps.onSubmit} and leaves persistence to the
 * caller (which routes through the repository interface).
 */

import { useId, useState, type FormEvent } from "react";
import type { TemplateExercise, WorkoutTemplate } from "../../domain/types";
import { useTranslation } from "../../i18n";

/** Validated values emitted on submit. */
export interface TemplateFormValues {
  name: string;
  exercises: TemplateExercise[];
}

interface WorkoutTemplateFormProps {
  /** Existing template to edit; omitted when creating. */
  initial?: WorkoutTemplate;
  /** Disables inputs while a save is in flight. */
  submitting?: boolean;
  onSubmit: (values: TemplateFormValues) => void;
  onCancel: () => void;
}

/** A row being edited; numeric fields held as strings until parsed. */
interface ExerciseDraft {
  exerciseName: string;
  defaultSets: string;
  targetReps: string;
  notes: string;
}

function emptyDraft(): ExerciseDraft {
  return { exerciseName: "", defaultSets: "3", targetReps: "10", notes: "" };
}

/** Map a stored template exercise to an editable draft row. */
function toDraft(ex: TemplateExercise): ExerciseDraft {
  return {
    exerciseName: ex.exerciseName,
    defaultSets: String(ex.defaultSets),
    targetReps: String(ex.targetReps),
    notes: ex.notes ?? "",
  };
}

/** Start with a single empty exercise row when creating. */
function initialExercises(initial?: WorkoutTemplate): ExerciseDraft[] {
  if (initial && initial.exercises.length > 0) return initial.exercises.map(toDraft);
  return [emptyDraft()];
}

/** Parse a non-negative integer from an input string, defaulting to `fallback`. */
function parseCount(value: string, fallback: number): number {
  const n = Number(value.trim());
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : fallback;
}

const fieldClass =
  "min-h-11 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 " +
  "placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 " +
  "focus:ring-indigo-500 disabled:opacity-50";

export function WorkoutTemplateForm({
  initial,
  submitting = false,
  onSubmit,
  onCancel,
}: WorkoutTemplateFormProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial?.name ?? "");
  const [exercises, setExercises] = useState<ExerciseDraft[]>(() =>
    initialExercises(initial),
  );
  const [touched, setTouched] = useState(false);

  const nameId = useId();
  const isEditing = initial !== undefined;
  const trimmedName = name.trim();
  const nameInvalid = trimmedName.length === 0;

  function updateExercise(index: number, patch: Partial<ExerciseDraft>) {
    setExercises((current) =>
      current.map((ex, i) => (i === index ? { ...ex, ...patch } : ex)),
    );
  }

  function addExercise() {
    setExercises((current) => [...current, emptyDraft()]);
  }

  function removeExercise(index: number) {
    setExercises((current) => {
      const next = current.filter((_, i) => i !== index);
      return next.length > 0 ? next : [emptyDraft()];
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (nameInvalid) return;
    const cleaned: TemplateExercise[] = exercises
      .map((ex) => ({
        exerciseName: ex.exerciseName.trim(),
        defaultSets: parseCount(ex.defaultSets, 3),
        targetReps: parseCount(ex.targetReps, 10),
        notes: ex.notes.trim(),
      }))
      .filter((ex) => ex.exerciseName.length > 0)
      .map((ex) => (ex.notes ? ex : { ...ex, notes: undefined }));
    onSubmit({ name: trimmedName, exercises: cleaned });
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={isEditing ? t("template.editLabel") : t("template.newLabel")}
      className="space-y-4 rounded-lg border border-slate-800 bg-slate-900/60 p-4"
    >
      <div className="space-y-1">
        <label htmlFor={nameId} className="block text-sm font-medium text-slate-300">
          {t("template.name")}
        </label>
        <input
          id={nameId}
          type="text"
          value={name}
          disabled={submitting}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => setTouched(true)}
          aria-invalid={touched && nameInvalid}
          placeholder={t("template.namePlaceholder")}
          className={fieldClass}
        />
        {touched && nameInvalid && (
          <p className="text-sm text-rose-300">{t("template.nameRequired")}</p>
        )}
      </div>

      <fieldset className="space-y-3" disabled={submitting}>
        <legend className="text-sm font-medium text-slate-300">
          {t("template.exercises")}
        </legend>
        <ul className="space-y-3">
          {exercises.map((exercise, index) => (
            <li
              key={index}
              className="space-y-2 rounded-md border border-slate-800 bg-slate-950/60 p-3"
            >
              {/* Compact single row: exercise name, target sets, target reps,
                  and a remove button, so editing a split stays short. */}
              <div className="flex items-end gap-2">
                <label className="min-w-0 flex-1 space-y-1 text-xs text-slate-400">
                  <span>{t("template.exerciseN", { n: index + 1 })}</span>
                  <input
                    type="text"
                    value={exercise.exerciseName}
                    onChange={(event) =>
                      updateExercise(index, { exerciseName: event.target.value })
                    }
                    aria-label={t("template.exerciseN", { n: index + 1 })}
                    placeholder={t("template.exerciseNamePlaceholder")}
                    className={fieldClass}
                  />
                </label>
                <label className="w-16 shrink-0 space-y-1 text-xs text-slate-400">
                  <span>{t("template.defaultSets")}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={exercise.defaultSets}
                    onChange={(event) =>
                      updateExercise(index, { defaultSets: event.target.value })
                    }
                    aria-label={t("template.defaultSetsAria", { n: index + 1 })}
                    className={fieldClass}
                  />
                </label>
                <label className="w-16 shrink-0 space-y-1 text-xs text-slate-400">
                  <span>{t("template.targetReps")}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={exercise.targetReps}
                    onChange={(event) =>
                      updateExercise(index, { targetReps: event.target.value })
                    }
                    aria-label={t("template.targetRepsAria", { n: index + 1 })}
                    className={fieldClass}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => removeExercise(index)}
                  aria-label={t("template.removeExerciseN", { n: index + 1 })}
                  className="min-h-11 shrink-0 rounded-md px-2 py-2 text-sm text-slate-400 transition-colors hover:bg-slate-800 hover:text-rose-300"
                >
                  {t("template.remove")}
                </button>
              </div>
              <input
                type="text"
                value={exercise.notes}
                onChange={(event) =>
                  updateExercise(index, { notes: event.target.value })
                }
                aria-label={t("template.notesAria", { n: index + 1 })}
                placeholder={t("template.notesPlaceholder")}
                className={fieldClass}
              />
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={addExercise}
          className="min-h-11 rounded-md border border-slate-700 px-3 py-1.5 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100"
        >
          {t("template.addExercise")}
        </button>
      </fieldset>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="min-h-11 rounded-md px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
        >
          {t("action.cancel")}
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="min-h-11 rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
        >
          {isEditing ? t("action.save") : t("template.create")}
        </button>
      </div>
    </form>
  );
}
