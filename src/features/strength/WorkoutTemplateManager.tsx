/**
 * Workout template management UI (Requirement 10.1).
 *
 * Lets the user create, edit, and delete {@link WorkoutTemplate} records, each
 * a named list of exercises. All reads and writes go through the
 * {@link useTemplates} data-access hook, which talks only to the
 * {@link ITemplateRepository} interface — the UI never touches Dexie directly
 * (Requirement 3.3).
 */

import { useCallback, useMemo, useState } from "react";
import type { WorkoutTemplate } from "../../domain/types";
import type { NewWorkoutTemplate } from "../../data/contracts";
import { useTemplates } from "../../hooks";
import { useTranslation } from "../../i18n";
import { WorkoutTemplateForm, type TemplateFormValues } from "./WorkoutTemplateForm";

/** Local editor state: creating a new template, or editing an existing one. */
type EditorState =
  | { mode: "closed" }
  | { mode: "create" }
  | { mode: "edit"; template: WorkoutTemplate };

/** Full-screen-agnostic panel for managing reusable workout templates. */
export function WorkoutTemplateManager() {
  const { t } = useTranslation();
  const { data, loading, error, create, update, remove, seedDefaults } =
    useTemplates();
  const [editor, setEditor] = useState<EditorState>({ mode: "closed" });
  const [busy, setBusy] = useState(false);

  const templates = useMemo(
    () => [...(data ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [data],
  );

  const closeEditor = useCallback(() => setEditor({ mode: "closed" }), []);

  const handleSubmit = useCallback(
    async (values: TemplateFormValues) => {
      setBusy(true);
      try {
        if (editor.mode === "edit") {
          await update(editor.template.id, {
            name: values.name,
            exercises: values.exercises,
          });
        } else {
          const input: NewWorkoutTemplate = {
            name: values.name,
            exercises: values.exercises,
          };
          await create(input);
        }
        setEditor({ mode: "closed" });
      } finally {
        setBusy(false);
      }
    },
    [editor, create, update],
  );

  const handleSeed = useCallback(async () => {
    setBusy(true);
    try {
      await seedDefaults();
    } finally {
      setBusy(false);
    }
  }, [seedDefaults]);

  const handleDelete = useCallback(
    async (template: WorkoutTemplate) => {
      const confirmed = window.confirm(
        t("template.confirmDelete", { name: template.name }),
      );
      if (!confirmed) return;
      setBusy(true);
      try {
        await remove(template.id);
        setEditor((current) =>
          current.mode === "edit" && current.template.id === template.id
            ? { mode: "closed" }
            : current,
        );
      } finally {
        setBusy(false);
      }
    },
    [remove, t],
  );

  return (
    <section aria-labelledby="templates-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 id="templates-heading" className="text-lg font-semibold text-slate-100">
            {t("template.title")}
          </h3>
          <p className="text-sm text-slate-400">
            {t("template.subtitle")}
          </p>
        </div>
        {editor.mode === "closed" && (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleSeed}
              className="min-h-11 whitespace-nowrap rounded-md border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              {t("template.loadDefaults")}
            </button>
            <button
              type="button"
              onClick={() => setEditor({ mode: "create" })}
              className="min-h-11 whitespace-nowrap rounded-md bg-emerald-500/90 px-3 py-2 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400"
            >
              {t("template.new")}
            </button>
          </div>
        )}
      </div>

      {editor.mode !== "closed" && (
        <WorkoutTemplateForm
          key={editor.mode === "edit" ? editor.template.id : "create"}
          initial={editor.mode === "edit" ? editor.template : undefined}
          submitting={busy}
          onSubmit={handleSubmit}
          onCancel={closeEditor}
        />
      )}

      {error && (
        <p role="alert" className="rounded-md bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
          {t("template.loadError")}{error.message}
        </p>
      )}

      {loading && !data ? (
        <p className="text-sm text-slate-400">{t("template.loading")}</p>
      ) : templates.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-700 px-3 py-6 text-center text-sm text-slate-400">
          {t("template.empty")}
        </p>
      ) : (
        <ul className="space-y-2">
          {templates.map((template) => (
            <li
              key={template.id}
              className="rounded-lg border border-slate-800 bg-slate-900/60 p-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-slate-100">{template.name}</p>
                  {template.exercises.length > 0 ? (
                    <p className="mt-1 text-sm text-slate-400">
                      {template.exercises
                        .map(
                          (ex) =>
                            `${ex.exerciseName} ${ex.defaultSets}×${ex.targetReps}`,
                        )
                        .join(" · ")}
                    </p>
                  ) : (
                    <p className="mt-1 text-sm italic text-slate-500">
                      {t("template.noExercises")}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setEditor({ mode: "edit", template })}
                    className="min-h-11 rounded-md px-2 py-1 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
                  >
                    {t("action.edit")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDelete(template)}
                    className="min-h-11 rounded-md px-2 py-1 text-sm font-medium text-rose-300 transition-colors hover:bg-rose-500/10 disabled:opacity-50"
                  >
                    {t("action.delete")}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
