/**
 * Calendar goals management UI (Requirements 7.1–7.5).
 *
 * Lets the user create, edit, and delete {@link CalendarGoal} records
 * (Requirements 7.1, 7.5), change a goal's status to Completed (Requirement
 * 7.3), and — for shared goals — see the participants who can view or take part
 * (Requirement 7.4). New goals created without an explicit status default to
 * In Progress; that default is enforced in the data layer (Requirement 7.2).
 *
 * All reads and writes go through the {@link useGoals} data-access hook, which
 * talks only to the {@link IGoalRepository} interface — the UI never touches
 * Dexie directly (Requirement 3.3).
 */

import { useCallback, useMemo, useState } from "react";
import type { CalendarGoal } from "../../domain/types";
import type { NewCalendarGoal } from "../../data/contracts";
import { useGoals } from "../../hooks";
import { upcomingGoals } from "../../domain/upcomingGoals";
import { useTranslation } from "../../i18n";
import type { TranslateFn } from "../../i18n";
import { sportLabel } from "../../i18n/sport";
import {
  CalendarGoalForm,
  type CalendarGoalFormValues,
} from "./CalendarGoalForm";

/** Local editor state: creating a new goal, or editing an existing one. */
type EditorState =
  | { mode: "closed" }
  | { mode: "create" }
  | { mode: "edit"; goal: CalendarGoal };

/** Human-readable label for a goal status. */
function statusLabel(t: TranslateFn, status: CalendarGoal["status"]): string {
  return status === "completed" ? t("status.completed") : t("status.in_progress");
}

/** Panel for managing calendar goals and milestones. */
export function CalendarGoalsManager() {
  const { t } = useTranslation();
  const { data, loading, error, create, update, remove } = useGoals();
  const [editor, setEditor] = useState<EditorState>({ mode: "closed" });
  const [busy, setBusy] = useState(false);

  const goals = useMemo(() => upcomingGoals(data ?? []), [data]);

  const closeEditor = useCallback(() => setEditor({ mode: "closed" }), []);

  const handleSubmit = useCallback(
    async (values: CalendarGoalFormValues) => {
      setBusy(true);
      try {
        if (editor.mode === "edit") {
          await update(editor.goal.id, {
            title: values.title,
            description: values.description,
            targetDate: values.targetDate,
            sport: values.sport,
            visibility: values.visibility,
            participants: values.participants,
            status: values.status,
          });
        } else {
          const input: NewCalendarGoal = {
            title: values.title,
            description: values.description,
            targetDate: values.targetDate,
            sport: values.sport,
            visibility: values.visibility,
            participants: values.participants,
            status: values.status,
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

  const handleMarkCompleted = useCallback(
    async (goal: CalendarGoal) => {
      setBusy(true);
      try {
        await update(goal.id, { status: "completed" });
      } finally {
        setBusy(false);
      }
    },
    [update],
  );

  const handleDelete = useCallback(
    async (goal: CalendarGoal) => {
      const confirmed = window.confirm(
        t("goal.confirmDelete", { title: goal.title }),
      );
      if (!confirmed) return;
      setBusy(true);
      try {
        await remove(goal.id);
        setEditor((current) =>
          current.mode === "edit" && current.goal.id === goal.id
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
    <section aria-labelledby="goals-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 id="goals-heading" className="text-lg font-semibold text-slate-100">
            {t("goal.title")}
          </h3>
          <p className="text-sm text-slate-400">{t("goal.subtitle")}</p>
        </div>
        {editor.mode === "closed" && (
          <button
            type="button"
            onClick={() => setEditor({ mode: "create" })}
            className="whitespace-nowrap rounded-md bg-emerald-500/90 px-3 py-2 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400"
          >
            {t("goal.new")}
          </button>
        )}
      </div>

      {editor.mode !== "closed" && (
        <CalendarGoalForm
          key={editor.mode === "edit" ? editor.goal.id : "create"}
          initial={editor.mode === "edit" ? editor.goal : undefined}
          submitting={busy}
          onSubmit={handleSubmit}
          onCancel={closeEditor}
        />
      )}

      {error && (
        <p role="alert" className="rounded-md bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
          {t("goal.loadError")}
          {error.message}
        </p>
      )}

      {loading && !data ? (
        <p className="text-sm text-slate-400">{t("goal.loading")}</p>
      ) : goals.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-700 px-3 py-6 text-center text-sm text-slate-400">
          {t("goal.empty")}
        </p>
      ) : (
        <ul className="space-y-2">
          {goals.map((goal) => {
            const isShared = goal.visibility === "shared";
            const isCompleted = goal.status === "completed";
            return (
              <li
                key={goal.id}
                className="rounded-lg border border-slate-800 bg-slate-900/60 p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-slate-100">{goal.title}</p>
                      <span
                        className={[
                          "rounded-full px-2 py-0.5 text-xs font-medium",
                          isShared
                            ? "bg-sky-500/15 text-sky-300"
                            : "bg-slate-700/60 text-slate-300",
                        ].join(" ")}
                      >
                        {isShared ? t("status.shared") : t("status.private")}
                      </span>
                      <span
                        className={[
                          "rounded-full px-2 py-0.5 text-xs font-medium",
                          isCompleted
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-amber-500/15 text-amber-300",
                        ].join(" ")}
                      >
                        {statusLabel(t, goal.status)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-400">
                      {sportLabel(t, goal.sport)} · {t("goal.dueLabel")}{" "}
                      {goal.targetDate}
                    </p>
                    {goal.description !== "" && (
                      <p className="mt-1 text-sm text-slate-400">
                        {goal.description}
                      </p>
                    )}
                    {isShared && (
                      <p className="mt-1 text-sm text-slate-400">
                        {goal.participants.length > 0 ? (
                          <>
                            <span className="text-slate-500">
                              {t("goal.participantsPrefix")}
                            </span>
                            {goal.participants.map((p) => p.userName).join(", ")}
                          </>
                        ) : (
                          <span className="italic text-slate-500">
                            {t("goal.noParticipants")}
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setEditor({ mode: "edit", goal })}
                        className="rounded-md px-2 py-1 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
                      >
                        {t("action.edit")}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDelete(goal)}
                        className="rounded-md px-2 py-1 text-sm font-medium text-rose-300 transition-colors hover:bg-rose-500/10 disabled:opacity-50"
                      >
                        {t("action.delete")}
                      </button>
                    </div>
                    {!isCompleted && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleMarkCompleted(goal)}
                        className="rounded-md bg-emerald-500/15 px-2 py-1 text-sm font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
                      >
                        {t("goal.markCompleted")}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
