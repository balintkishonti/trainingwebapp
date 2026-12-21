/**
 * Detail dialog for a clicked calendar entry.
 *
 * Opened from a calendar cell badge, this modal shows the full data behind a
 * {@link CalendarEntry} — sport, date, duration, RPE, and the sets or note for
 * a completed activity; time, participants, and planned exercises for a planned
 * session; title, description, status, and participants for a goal — and offers
 * a "Delete" action gated behind a confirmation step.
 *
 * Deletion is delegated to the caller via {@link onDelete}, which routes to the
 * matching repository: {@link IActivityRepository.delete} for a completed
 * activity, {@link IPlannedSessionRepository.delete} for a planned session, and
 * {@link IGoalRepository.delete} for a goal. The dialog keeps no repository
 * reference of its own, so it stays a pure presentational component.
 */

import { useEffect, useRef, useState } from "react";
import type {
  ActivityRecord,
  CalendarGoal,
  PlannedSession,
} from "../../domain/types";
import type { CalendarEntry } from "./calendarItems";
import { ENTRY_STYLES } from "./entryStyles";

export interface CalendarEntryDetailProps {
  /** The entry whose details to show. */
  entry: CalendarEntry;
  /** Close the dialog without deleting. */
  onClose(): void;
  /** Delete the entry's source record through the matching repository. */
  onDelete(entry: CalendarEntry): Promise<void>;
}

/** Capitalize a sport label for display. */
function sportLabel(sport: string): string {
  return sport.length > 0 ? sport[0].toUpperCase() + sport.slice(1) : sport;
}

/** Human-readable date, e.g. "Thu, 12 Mar 2026", from an ISO date key. */
function formatDate(isoKey: string): string {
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

/** Details for a completed activity: duration, RPE, and sport-specific data. */
function ActivityDetails({ activity }: { activity: ActivityRecord }) {
  const { payload } = activity;
  return (
    <dl className="space-y-2">
      <DetailRow label="Sport" value={sportLabel(activity.sport)} />
      <DetailRow label="Date" value={formatDate(activity.date)} />
      <DetailRow label="Duration" value={`${activity.durationMin} min`} />
      <DetailRow
        label="RPE"
        value={activity.rpe === null ? "—" : `${activity.rpe} / 10`}
      />
      {payload.kind === "strength" && (
        <DetailRow
          label="Sets"
          value={
            payload.exercises.length === 0 ? (
              "—"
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
          <DetailRow label="Distance" value={`${payload.distanceKm} km`} />
          <DetailRow
            label="Run type"
            value={sportLabel(payload.runType)}
          />
          <DetailRow
            label="Time"
            value={`${Math.round(payload.durationSec / 60)} min`}
          />
        </>
      )}
      {payload.kind === "simple" && (
        <>
          <DetailRow label="Type" value={sportLabel(payload.nature)} />
          {payload.note && payload.note !== "" && (
            <DetailRow label="Note" value={payload.note} />
          )}
        </>
      )}
    </dl>
  );
}

/** Details for a planned session: time, participants, planned exercises. */
function PlannedDetails({ planned }: { planned: PlannedSession }) {
  return (
    <dl className="space-y-2">
      <DetailRow label="Sport" value={sportLabel(planned.sport)} />
      <DetailRow label="Date" value={formatDate(planned.date)} />
      <DetailRow label="Time" value={planned.time || "—"} />
      <DetailRow
        label="Participants"
        value={
          planned.participants.length === 0
            ? "—"
            : planned.participants.map((p) => p.userName).join(", ")
        }
      />
      {planned.plannedExercises && planned.plannedExercises.length > 0 && (
        <DetailRow
          label="Exercises"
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
function GoalDetails({ goal }: { goal: CalendarGoal }) {
  const isShared = goal.visibility === "shared";
  return (
    <dl className="space-y-2">
      <DetailRow label="Title" value={goal.title} />
      <DetailRow label="Sport" value={sportLabel(goal.sport)} />
      <DetailRow label="Target date" value={formatDate(goal.targetDate)} />
      <DetailRow
        label="Status"
        value={goal.status === "completed" ? "Completed" : "In Progress"}
      />
      <DetailRow
        label="Visibility"
        value={isShared ? "Shared" : "Private"}
      />
      {goal.description !== "" && (
        <DetailRow label="Description" value={goal.description} />
      )}
      {isShared && (
        <DetailRow
          label="Participants"
          value={
            goal.participants.length === 0
              ? "—"
              : goal.participants.map((p) => p.userName).join(", ")
          }
        />
      )}
    </dl>
  );
}

/** The appropriate details block for the entry's kind. */
function EntryDetails({ entry }: { entry: CalendarEntry }) {
  switch (entry.kind) {
    case "activity":
      return <ActivityDetails activity={entry.source} />;
    case "planned":
      return <PlannedDetails planned={entry.source} />;
    default:
      return <GoalDetails goal={entry.source} />;
  }
}

/** Short human label for the entry's category, used in confirmation text. */
function categoryNoun(entry: CalendarEntry): string {
  switch (entry.kind) {
    case "activity":
      return "completed activity";
    case "planned":
      return "planned session";
    default:
      return "goal";
  }
}

/**
 * Modal dialog showing a calendar entry's full details with a delete action.
 * Closes on Escape or a backdrop click; traps initial focus on the panel.
 */
export function CalendarEntryDetail({
  entry,
  onClose,
  onDelete,
}: CalendarEntryDetailProps) {
  const [confirming, setConfirming] = useState(false);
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

  async function handleDelete() {
    setBusy(true);
    try {
      await onDelete(entry);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  const style = ENTRY_STYLES[entry.kind];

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
        className="w-full max-w-md rounded-lg border border-slate-700 bg-slate-900 p-5 shadow-xl outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {style.legendLabel}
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
            aria-label="Close dialog"
            className="shrink-0 rounded-md px-2 py-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <div className="mt-4">
          <EntryDetails entry={entry} />
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          {confirming ? (
            <>
              <span className="mr-auto text-sm text-rose-300">
                Delete this {categoryNoun(entry)}? This cannot be undone.
              </span>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={busy}
                className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busy}
                className="rounded-md bg-rose-500/90 px-3 py-1.5 text-sm font-semibold text-rose-50 transition-colors hover:bg-rose-500 disabled:opacity-50"
              >
                {busy ? "Deleting…" : "Confirm delete"}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="rounded-md px-3 py-1.5 text-sm font-medium text-rose-300 transition-colors hover:bg-rose-500/10"
              >
                Delete
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
