/**
 * Detail dialog for a clicked calendar entry.
 *
 * Opened from a calendar cell badge, this modal shows the full data behind a
 * {@link CalendarEntry} and the actions available for its kind:
 *
 * - Completed activity: view its data, Edit it (duration, RPE, note, sets, or
 *   distance), or Delete it (confirmed).
 * - Planned session: Start it in the logger, Mark it as Completed in one click,
 *   Edit it, or Delete it (confirmed).
 * - Calendar goal: toggle its status between In Progress and Completed, Edit it,
 *   or Delete it (confirmed).
 *
 * Every mutation is delegated to the caller through the {@link actions} object,
 * which routes to the matching repository ({@link IActivityRepository},
 * {@link IPlannedSessionRepository}, {@link IGoalRepository}). The dialog keeps
 * no repository reference of its own.
 */

import { useEffect, useRef, useState } from "react";
import type {
  ActivityRecord,
  CalendarGoal,
  PlannedSession,
} from "../../domain/types";
import type { CalendarEntry } from "./calendarItems";
import { entryKindLabelKey } from "./entryStyles";
import { ActivityEditForm } from "./ActivityEditForm";
import { useTranslation } from "../../i18n";
import type { TranslateFn, TranslationKey } from "../../i18n";
import { sportLabel } from "../../i18n/sport";

/** Mutations the dialog can request, routed to the right repository. */
export interface CalendarEntryActions {
  deleteEntry(entry: CalendarEntry): Promise<void>;
  updateActivity(id: string, patch: Partial<ActivityRecord>): Promise<void>;
  setGoalStatus(id: string, status: CalendarGoal["status"]): Promise<void>;
  /** Open the full planned-session editor (handled by the parent view). */
  editPlanned(planned: PlannedSession): void;
  /** Start the planned session in the logger (handled by the parent view). */
  startPlanned(planned: PlannedSession): void;
  /** Mark a planned session complete: create the activity and drop the plan. */
  completePlanned(planned: PlannedSession): Promise<void>;
  /** Open the full goal editor (handled by the parent view). */
  editGoal(goal: CalendarGoal): void;
}

export interface CalendarEntryDetailProps {
  entry: CalendarEntry;
  actions: CalendarEntryActions;
  onClose(): void;
}

/** Human-readable date, e.g. "Thu, 12 Mar 2026", from an ISO date key. */
function formatDate(isoKey: string): string {
  const date = new Date(`${isoKey.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoKey;
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** One labelled row in the details list. */
function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <dt className="shrink-0 text-sm font-medium text-slate-400 sm:w-28">
        {label}
      </dt>
      <dd className="text-sm text-slate-100">{value}</dd>
    </div>
  );
}

/** Translation key for a run type. */
const RUN_TYPE_KEYS: Record<string, TranslationKey> = {
  base: "runType.base",
  tempo: "runType.tempo",
  interval: "runType.interval",
};

/** Details for a completed activity: duration, RPE, and sport-specific data. */
function ActivityDetails({
  activity,
  t,
}: {
  activity: ActivityRecord;
  t: TranslateFn;
}) {
  const { payload } = activity;
  return (
    <dl className="space-y-2">
      <DetailRow label={t("detail.sport")} value={sportLabel(t, activity.sport)} />
      <DetailRow label={t("detail.date")} value={formatDate(activity.date)} />
      <DetailRow
        label={t("detail.duration")}
        value={`${activity.durationMin} min`}
      />
      <DetailRow
        label={t("detail.rpe")}
        value={activity.rpe === null ? t("common.none") : `${activity.rpe} / 10`}
      />
      {payload.kind === "strength" && (
        <DetailRow
          label={t("detail.sets")}
          value={
            payload.exercises.length === 0 ? (
              t("common.none")
            ) : (
              <ul className="space-y-1">
                {payload.exercises.map((ex, i) => (
                  <li key={`${ex.exercise}-${i}`}>
                    <span className="font-medium text-slate-200">
                      {ex.exercise}
                    </span>
                    {ex.sets.length > 0 && (
                      <span className="text-slate-400">
                        {": "}
                        {ex.sets
                          .map((s) => `${s.weightKg}kg × ${s.reps}`)
                          .join(", ")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )
          }
        />
      )}
      {payload.kind === "running" && (
        <>
          <DetailRow
            label={t("detail.distance")}
            value={`${payload.distanceKm} km`}
          />
          <DetailRow
            label={t("detail.runType")}
            value={t(RUN_TYPE_KEYS[payload.runType] ?? "runType.base")}
          />
          <DetailRow
            label={t("detail.time")}
            value={`${Math.round(payload.durationSec / 60)} min`}
          />
        </>
      )}
      {payload.kind === "simple" && (
        <>
          <DetailRow
            label={t("detail.type")}
            value={
              payload.nature === "match" ? t("nature.match") : t("nature.training")
            }
          />
          {payload.note && payload.note !== "" && (
            <DetailRow label={t("detail.note")} value={payload.note} />
          )}
        </>
      )}
    </dl>
  );
}

/** Details for a planned session: time, participants, planned exercises. */
function PlannedDetails({
  planned,
  t,
}: {
  planned: PlannedSession;
  t: TranslateFn;
}) {
  return (
    <dl className="space-y-2">
      <DetailRow label={t("detail.sport")} value={sportLabel(t, planned.sport)} />
      <DetailRow label={t("detail.date")} value={formatDate(planned.date)} />
      <DetailRow label={t("detail.time")} value={planned.time || t("common.none")} />
      <DetailRow
        label={t("common.participants")}
        value={
          planned.participants.length === 0
            ? t("common.none")
            : planned.participants.map((p) => p.userName).join(", ")
        }
      />
      {planned.plannedExercises && planned.plannedExercises.length > 0 && (
        <DetailRow
          label={t("detail.exercises")}
          value={
            <ul className="space-y-0.5">
              {planned.plannedExercises.map((ex, i) => (
                <li key={`${ex.exercise}-${i}`}>
                  {ex.exercise} — {ex.plannedSets}×{ex.plannedReps}
                </li>
              ))}
            </ul>
          }
        />
      )}
    </dl>
  );
}

/** Details for a calendar goal: description, status, participants. */
function GoalDetails({ goal, t }: { goal: CalendarGoal; t: TranslateFn }) {
  const isShared = goal.visibility === "shared";
  return (
    <dl className="space-y-2">
      <DetailRow label={t("detail.title")} value={goal.title} />
      <DetailRow label={t("detail.sport")} value={sportLabel(t, goal.sport)} />
      <DetailRow label={t("detail.targetDate")} value={formatDate(goal.targetDate)} />
      <DetailRow
        label={t("detail.status")}
        value={
          goal.status === "completed"
            ? t("status.completed")
            : t("status.in_progress")
        }
      />
      <DetailRow
        label={t("detail.visibility")}
        value={isShared ? t("status.shared") : t("status.private")}
      />
      {goal.description !== "" && (
        <DetailRow label={t("detail.description")} value={goal.description} />
      )}
      {isShared && (
        <DetailRow
          label={t("common.participants")}
          value={
            goal.participants.length === 0
              ? t("common.none")
              : goal.participants.map((p) => p.userName).join(", ")
          }
        />
      )}
    </dl>
  );
}

/** The appropriate details block for the entry's kind. */
function EntryDetails({ entry, t }: { entry: CalendarEntry; t: TranslateFn }) {
  switch (entry.kind) {
    case "activity":
      return <ActivityDetails activity={entry.source} t={t} />;
    case "planned":
      return <PlannedDetails planned={entry.source} t={t} />;
    default:
      return <GoalDetails goal={entry.source} t={t} />;
  }
}

/** Confirmation text for deleting an entry of the given kind. */
function confirmDeleteText(t: TranslateFn, entry: CalendarEntry): string {
  switch (entry.kind) {
    case "activity":
      return t("detail.confirmActivity");
    case "planned":
      return t("detail.confirmPlanned");
    default:
      return t("detail.confirmGoal");
  }
}

/**
 * Modal dialog showing a calendar entry's full details and its actions. Closes
 * on Escape or a backdrop click (while idle); traps initial focus on the panel.
 */
export function CalendarEntryDetail({
  entry,
  actions,
  onClose,
}: CalendarEntryDetailProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"view" | "edit" | "confirmDelete">("view");
  const [busy, setBusy] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, busy]);

  async function run(action: () => Promise<void>, close = true) {
    setBusy(true);
    try {
      await action();
      if (close) onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="entry-detail-title"
        tabIndex={-1}
        data-testid="entry-detail"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-700 bg-slate-900 p-5 shadow-xl outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {t(entryKindLabelKey[entry.kind])}
            </p>
            <h2
              id="entry-detail-title"
              className="truncate text-lg font-semibold text-slate-100"
            >
              {entry.label}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={t("action.close")}
            className="shrink-0 rounded-md px-2 py-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <div className="mt-4">
          {mode === "edit" && entry.kind === "activity" ? (
            <ActivityEditForm
              activity={entry.source}
              submitting={busy}
              onCancel={() => setMode("view")}
              onSubmit={(patch) =>
                run(() => actions.updateActivity(entry.id, patch))
              }
            />
          ) : (
            <EntryDetails entry={entry} t={t} />
          )}
        </div>

        {mode === "view" && (
          <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
            {entry.kind === "planned" && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => actions.startPlanned(entry.source)}
                  className="mr-auto rounded-md bg-emerald-500/90 px-3 py-1.5 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
                >
                  {t("action.startWorkout")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => actions.completePlanned(entry.source))}
                  className="rounded-md bg-emerald-500/15 px-3 py-1.5 text-sm font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  {t("action.markCompleted")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => actions.editPlanned(entry.source)}
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
                >
                  {t("action.edit")}
                </button>
              </>
            )}

            {entry.kind === "activity" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setMode("edit")}
                className="mr-auto rounded-md px-3 py-1.5 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
              >
                {t("action.edit")}
              </button>
            )}

            {(entry.kind === "goal-private" || entry.kind === "goal-shared") && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () =>
                        actions.setGoalStatus(
                          entry.id,
                          entry.source.status === "completed"
                            ? "in_progress"
                            : "completed",
                        ),
                      false,
                    )
                  }
                  className="mr-auto rounded-md bg-emerald-500/15 px-3 py-1.5 text-sm font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  {entry.source.status === "completed"
                    ? t("action.markInProgress")
                    : t("action.markCompleted")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => actions.editGoal(entry.source)}
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
                >
                  {t("action.edit")}
                </button>
              </>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => setMode("confirmDelete")}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-rose-300 transition-colors hover:bg-rose-500/10 disabled:opacity-50"
            >
              {t("action.delete")}
            </button>
          </div>
        )}

        {mode === "confirmDelete" && (
          <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
            <span className="mr-auto text-sm text-rose-300">
              {confirmDeleteText(t, entry)}
            </span>
            <button
              type="button"
              onClick={() => setMode("view")}
              disabled={busy}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
            >
              {t("action.cancel")}
            </button>
            <button
              type="button"
              onClick={() => run(() => actions.deleteEntry(entry))}
              disabled={busy}
              className="rounded-md bg-rose-500/90 px-3 py-1.5 text-sm font-semibold text-rose-50 transition-colors hover:bg-rose-500 disabled:opacity-50"
            >
              {busy ? t("action.deleting") : t("action.confirmDelete")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
