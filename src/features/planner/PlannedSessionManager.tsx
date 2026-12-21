/**
 * Planned-session management UI (Requirements 8.1, 8.2, 8.3, 8.4).
 *
 * Lets the user create, edit, and delete {@link PlannedSession} records with a
 * date, time, sport, participant list, and — for strength training — a planned
 * exercise list (Requirements 8.1–8.3). Sessions are grouped by their scheduled
 * date with {@link bucketByDate} and listed date-first, so each planned session
 * appears on its scheduled date (Requirement 8.4); the same bucketing feeds the
 * calendar view (task 11.1) when it renders. All reads and writes flow through
 * the {@link usePlannedSessions} data-access hook, which talks only to the
 * {@link IPlannedSessionRepository} interface — the UI never touches Dexie
 * directly (Requirement 3.3).
 */

import { useCallback, useMemo, useState } from "react";
import type { PlannedSession } from "../../domain/types";
import type { NewPlannedSession } from "../../data/contracts";
import { bucketByDate } from "../../domain/dates";
import { expandRecurringSessions } from "../../domain/recurrence";
import { usePlannedSessions } from "../../hooks";
import { useTranslation } from "../../i18n";
import { sportLabel } from "../../i18n/sport";
import {
  PlannedSessionForm,
  type PlannedSessionFormValues,
} from "./PlannedSessionForm";
import { StartFromCalendar } from "./StartFromCalendar";

/**
 * Local editor state: creating a new session, editing an existing one, or
 * starting one from the calendar into the pre-populated logger (Req. 9.1).
 */
type EditorState =
  | { mode: "closed" }
  | { mode: "create" }
  | { mode: "edit"; session: PlannedSession }
  | { mode: "start"; session: PlannedSession };

/** Human-readable label for a bucket's ISO date key, e.g. "Thu, 12 Mar 2026". */
function formatDateHeading(isoKey: string): string {
  const date = new Date(`${isoKey}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoKey;
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function PlannedSessionManager() {
  const { t } = useTranslation();
  const { data, loading, error, create, update, remove } = usePlannedSessions();
  const [editor, setEditor] = useState<EditorState>({ mode: "closed" });
  const [busy, setBusy] = useState(false);

  // Group sessions by scheduled date (Requirement 8.4), then order dates
  // ascending and sessions within a date by start time.
  const groups = useMemo(() => {
    const buckets = bucketByDate(data ?? []);
    return [...buckets.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([dateKey, sessions]) => ({
        dateKey,
        sessions: [...sessions].sort((a, b) =>
          a.time < b.time ? -1 : a.time > b.time ? 1 : 0,
        ),
      }));
  }, [data]);

  const closeEditor = useCallback(() => setEditor({ mode: "closed" }), []);

  const handleSubmit = useCallback(
    async (values: PlannedSessionFormValues) => {
      setBusy(true);
      try {
        if (editor.mode === "edit") {
          await update(editor.session.id, {
            date: values.date,
            time: values.time,
            sport: values.sport,
            participants: values.participants,
            plannedExercises: values.plannedExercises,
            templateId: values.templateId,
            templateName: values.templateName,
          });
        } else {
          // Expand weekly recurrence into one occurrence per week (a count of
          // 1, the default, yields exactly the single base session). Each
          // occurrence becomes its own PlannedSession record, independently
          // editable, startable, and deletable afterwards.
          const occurrences = expandRecurringSessions(
            values.date,
            {
              time: values.time,
              sport: values.sport,
              participants: values.participants,
              ...(values.plannedExercises
                ? { plannedExercises: values.plannedExercises }
                : {}),
              ...(values.templateId ? { templateId: values.templateId } : {}),
              ...(values.templateName
                ? { templateName: values.templateName }
                : {}),
            },
            values.repeatWeeks ?? 1,
          );
          for (const occurrence of occurrences) {
            const input: NewPlannedSession = occurrence;
            await create(input);
          }
        }
        setEditor({ mode: "closed" });
      } finally {
        setBusy(false);
      }
    },
    [editor, create, update],
  );

  const handleDelete = useCallback(
    async (session: PlannedSession) => {
      const confirmed = window.confirm(
        t("planned.confirmDelete", {
          sport: sportLabel(t, session.sport),
          date: formatDateHeading(session.date),
        }),
      );
      if (!confirmed) return;
      setBusy(true);
      try {
        await remove(session.id);
        setEditor((current) =>
          current.mode === "edit" && current.session.id === session.id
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
    <section aria-labelledby="planner-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 id="planner-heading" className="text-lg font-semibold text-slate-100">
            {t("planned.title")}
          </h3>
          <p className="text-sm text-slate-400">{t("planned.subtitle")}</p>
        </div>
        {editor.mode === "closed" && (
          <button
            type="button"
            onClick={() => setEditor({ mode: "create" })}
            className="whitespace-nowrap rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
          >
            {t("planned.new")}
          </button>
        )}
      </div>

      {editor.mode === "start" ? (
        <StartFromCalendar
          key={`start-${editor.session.id}`}
          planned={editor.session}
          onSaved={closeEditor}
          onCancel={closeEditor}
        />
      ) : (
        editor.mode !== "closed" && (
          <PlannedSessionForm
            key={editor.mode === "edit" ? editor.session.id : "create"}
            initial={editor.mode === "edit" ? editor.session : undefined}
            submitting={busy}
            onSubmit={handleSubmit}
            onCancel={closeEditor}
          />
        )
      )}

      {error && (
        <p role="alert" className="rounded-md bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
          {t("planned.loadError")}
          {error.message}
        </p>
      )}

      {loading && !data ? (
        <p className="text-sm text-slate-400">{t("planned.loading")}</p>
      ) : groups.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-700 px-3 py-6 text-center text-sm text-slate-400">
          {t("planned.empty")}
        </p>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <div key={group.dateKey} className="space-y-2">
              <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
                {formatDateHeading(group.dateKey)}
              </h4>
              <ul className="space-y-2">
                {group.sessions.map((session) => (
                  <li
                    key={session.id}
                    className="rounded-lg border border-slate-800 bg-slate-900/60 p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-100">
                          <span className="tabular-nums text-slate-300">
                            {session.time}
                          </span>{" "}
                          · {sportLabel(t, session.sport)}
                          {session.templateName
                            ? ` · ${session.templateName}`
                            : ""}
                        </p>
                        {session.participants.length > 0 && (
                          <p className="mt-1 text-sm text-slate-400">
                            {t("planned.withPrefix")}
                            {session.participants
                              .map((p) => p.userName)
                              .join(", ")}
                          </p>
                        )}
                        {session.plannedExercises &&
                          session.plannedExercises.length > 0 && (
                            <ul className="mt-2 space-y-0.5 text-sm text-slate-400">
                              {session.plannedExercises.map((ex, i) => (
                                <li key={`${ex.exercise}-${i}`}>
                                  {ex.exercise} — {ex.plannedSets}×
                                  {ex.plannedReps}
                                </li>
                              ))}
                            </ul>
                          )}
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setEditor({ mode: "start", session })
                          }
                          className="rounded-md bg-indigo-600 px-2 py-1 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {t("action.start")}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setEditor({ mode: "edit", session })
                          }
                          className="rounded-md px-2 py-1 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
                        >
                          {t("action.edit")}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDelete(session)}
                          className="rounded-md px-2 py-1 text-sm font-medium text-rose-300 transition-colors hover:bg-rose-500/10 disabled:opacity-50"
                        >
                          {t("action.delete")}
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
