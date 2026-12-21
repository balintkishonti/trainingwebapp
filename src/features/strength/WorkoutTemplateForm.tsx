/**
 * Create/edit form for a {@link WorkoutTemplate} (Requirement 10.1).
 *
 * Captures a template name and an ordered list of exercise names. This is a
 * controlled, storage-agnostic form: it reports validated values via
 * {@link WorkoutTemplateFormProps.onSubmit} and leaves persistence to the
 * caller (which routes through the repository interface).
 */

import { useId, useState, type FormEvent } from "react";
import type { WorkoutTemplate } from "../../domain/types";
import { useTranslation } from "../../i18n";

/** Validated values emitted on submit. */
export interface TemplateFormValues {
  name: string;
  exercises: string[];
}

interface WorkoutTemplateFormProps {
  /** Existing template to edit; omitted when creating. */
  initial?: WorkoutTemplate;
  /** Disables inputs while a save is in flight. */
  submitting?: boolean;
  onSubmit: (values: TemplateFormValues) => void;
  onCancel: () => void;
}

/** Start with a single empty exercise row when creating. */
function initialExercises(initial?: WorkoutTemplate): string[] {
  if (initial && initial.exercises.length > 0) return [...initial.exercises];
  return [""];
}

export function WorkoutTemplateForm({
  initial,
  submitting = false,
  onSubmit,
  onCancel,
}: WorkoutTemplateFormProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial?.name ?? "");
  const [exercises, setExercises] = useState<string[]>(() =>
    initialExercises(initial),
  );
  const [touched, setTouched] = useState(false);

  const nameId = useId();
  const isEditing = initial !== undefined;
  const trimmedName = name.trim();
  const nameInvalid = trimmedName.length === 0;

  function updateExercise(index: number, value: string) {
    setExercises((current) =>
      current.map((ex, i) => (i === index ? value : ex)),
    );
  }

  function addExercise() {
    setExercises((current) => [...current, ""]);
  }

  function removeExercise(index: number) {
    setExercises((current) => {
      const next = current.filter((_, i) => i !== index);
      return next.length > 0 ? next : [""];
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (nameInvalid) return;
    const cleanedExercises = exercises
      .map((ex) => ex.trim())
      .filter((ex) => ex.length > 0);
    onSubmit({ name: trimmedName, exercises: cleanedExercises });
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
          className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 disabled:opacity-50"
        />
        {touched && nameInvalid && (
          <p className="text-sm text-rose-300">{t("template.nameRequired")}</p>
        )}
      </div>

      <fieldset className="space-y-2" disabled={submitting}>
        <legend className="text-sm font-medium text-slate-300">{t("template.exercises")}</legend>
        <ul className="space-y-2">
          {exercises.map((exercise, index) => (
            <li key={index} className="flex items-center gap-2">
              <input
                type="text"
                value={exercise}
                onChange={(event) => updateExercise(index, event.target.value)}
                aria-label={t("template.exerciseN", { n: index + 1 })}
                placeholder={t("template.exerciseN", { n: index + 1 })}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={() => removeExercise(index)}
                aria-label={t("template.removeExerciseN", { n: index + 1 })}
                className="shrink-0 rounded-md px-2 py-2 text-sm text-slate-400 transition-colors hover:bg-slate-800 hover:text-rose-300"
              >
                {t("template.remove")}
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={addExercise}
          className="rounded-md border border-slate-700 px-3 py-1.5 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100"
        >
          {t("template.addExercise")}
        </button>
      </fieldset>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="rounded-md px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
        >
          {t("action.cancel")}
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-emerald-500/90 px-3 py-2 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
        >
          {isEditing ? t("action.save") : t("template.create")}
        </button>
      </div>
    </form>
  );
}
