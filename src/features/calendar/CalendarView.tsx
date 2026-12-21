/**
 * Monthly and weekly calendar views.
 *
 * Renders Monday-first grids produced by the pure domain helpers
 * {@link monthGrid} and {@link weekGrid}, and places completed activities,
 * planned sessions, and calendar goals on their dates by grouping them with
 * {@link bucketByDate} (Requirements 6.1, 6.2). The four entry categories —
 * completed activity, planned session, private goal, and shared goal — are
 * drawn with distinct colours so they are visually distinguishable, with
 * shared goals set apart from private ones (Requirements 6.3, 6.4).
 *
 * All data is read through the {@link useActivities}, {@link usePlannedSessions},
 * and {@link useGoals} data-access hooks; the view never touches Dexie
 * directly.
 */

import { useCallback, useMemo, useState } from "react";
import type { CalendarGoal, PlannedSession } from "../../domain/types";
import {
  bucketByDate,
  monthGrid,
  toIsoDateKey,
  weekGrid,
} from "../../domain/dates";
import { plannedToCompleted } from "../../domain/plannedToCompleted";
import { useActivities, useGoals, usePlannedSessions } from "../../hooks";
import {
  PlannedSessionForm,
  type PlannedSessionFormValues,
  StartFromCalendar,
} from "../planner";
import { CalendarGoalForm, type CalendarGoalFormValues } from "./CalendarGoalForm";
import {
  buildCalendarEntries,
  cellKey,
  type CalendarEntry,
} from "./calendarItems";
import {
  ENTRY_KIND_ORDER,
  ENTRY_STYLES,
  entryKindLabelKey,
} from "./entryStyles";
import {
  CalendarEntryDetail,
  type CalendarEntryActions,
} from "./CalendarEntryDetail";
import { ModalShell } from "../../ui/ModalShell";
import { useTranslation } from "../../i18n";
import type { TranslateFn } from "../../i18n";

/** Which grid is on screen. */
type ViewMode = "month" | "week";

/** What the calendar is showing over the grid, if anything. */
type Overlay =
  | { kind: "none" }
  | { kind: "detail"; entry: CalendarEntry }
  | { kind: "quickAdd"; date: string }
  | { kind: "newPlanned"; date: string }
  | { kind: "newGoal"; date: string }
  | { kind: "editPlanned"; session: PlannedSession }
  | { kind: "editGoal"; goal: CalendarGoal }
  | { kind: "startPlanned"; session: PlannedSession };



/**
 * A single calendar entry rendered as a clickable coloured badge. Clicking it
 * opens the detail dialog for its source record.
 */
function EntryBadge({
  entry,
  onSelect,
  t,
}: {
  entry: CalendarEntry;
  onSelect(entry: CalendarEntry): void;
  t: TranslateFn;
}) {
  const style = ENTRY_STYLES[entry.kind];
  return (
    <button
      type="button"
      onClick={() => onSelect(entry)}
      data-testid={`entry-${entry.kind}`}
      data-entry-id={entry.id}
      title={`${t(entryKindLabelKey[entry.kind])}: ${entry.label}`}
      className={[
        "block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium transition-colors hover:brightness-125 focus:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400",
        style.badgeClass,
      ].join(" ")}
    >
      {entry.label}
    </button>
  );
}

/** A legend explaining the four entry colours (Requirements 6.3, 6.4). */
function Legend({ t }: { t: TranslateFn }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-400">
      {ENTRY_KIND_ORDER.map((kind) => {
        const style = ENTRY_STYLES[kind];
        return (
          <li key={kind} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={["h-2.5 w-2.5 rounded-sm", style.swatchClass].join(" ")}
            />
            {t(entryKindLabelKey[kind])}
          </li>
        );
      })}
    </ul>
  );
}

interface DayCellProps {
  date: Date;
  entries: CalendarEntry[];
  inCurrentMonth: boolean;
  isToday: boolean;
  tall?: boolean;
  onSelectEntry(entry: CalendarEntry): void;
  onAddOnDate(dateKey: string): void;
  t: TranslateFn;
}

/** One day cell: its day number and the entries falling on it. */
function DayCell({
  date,
  entries,
  inCurrentMonth,
  isToday,
  tall,
  onSelectEntry,
  onAddOnDate,
  t,
}: DayCellProps) {
  const dateKey = cellKey(date);
  return (
    <div
      data-testid="day-cell"
      data-date={dateKey}
      className={[
        "flex flex-col gap-1 rounded-md border p-1.5",
        tall ? "min-h-32" : "min-h-20",
        inCurrentMonth
          ? "border-slate-800 bg-slate-900/40"
          : "border-slate-900 bg-slate-950 text-slate-600",
        isToday ? "ring-1 ring-emerald-500" : "",
      ].join(" ")}
    >
      <span
        className={[
          "text-right text-xs font-semibold",
          inCurrentMonth ? "text-slate-300" : "text-slate-600",
          isToday ? "text-emerald-300" : "",
        ].join(" ")}
      >
        {date.getUTCDate()}
      </span>
      <div className="flex flex-col gap-0.5">
        {entries.map((entry) => (
          <EntryBadge
            key={`${entry.kind}-${entry.id}`}
            entry={entry}
            onSelect={onSelectEntry}
            t={t}
          />
        ))}
      </div>
      {/* Clickable empty area: adds a plan or goal on this date (Req. part 2). */}
      <button
        type="button"
        onClick={() => onAddOnDate(dateKey)}
        aria-label={t("calendar.addOn", { date: dateKey })}
        className="mt-auto min-h-6 flex-1 rounded text-left text-[11px] text-transparent transition-colors hover:bg-slate-800/50 hover:text-slate-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400"
      >
        {t("common.add")}
      </button>
    </div>
  );
}

export interface CalendarViewProps {
  /** Anchor date the view opens on; defaults to today (UTC). */
  initialDate?: Date;
}

/**
 * The calendar screen: a month/week toggle, navigation, a legend, and the
 * date grid with entries bucketed onto each day.
 */
export function CalendarView({ initialDate }: CalendarViewProps) {
  const { t } = useTranslation();
  const weekdayLabels = t("calendar.weekdays").split(",");
  const monthLabels = t("calendar.months").split(",");
  const [mode, setMode] = useState<ViewMode>("month");
  const [anchor, setAnchor] = useState<Date>(
    () => new Date(toIsoDateKey(initialDate ?? new Date())),
  );

  const [overlay, setOverlay] = useState<Overlay>({ kind: "none" });
  const [busy, setBusy] = useState(false);

  const activitiesQuery = useActivities();
  const plannedQuery = usePlannedSessions();
  const goalsQuery = useGoals();

  const activities = activitiesQuery.data ?? [];
  const planned = plannedQuery.data ?? [];
  const goals = goalsQuery.data ?? [];

  const closeOverlay = useCallback(() => setOverlay({ kind: "none" }), []);

  // Route a delete to the repository that owns the entry's record.
  const deleteEntry = useCallback(
    async (entry: CalendarEntry) => {
      switch (entry.kind) {
        case "activity":
          await activitiesQuery.remove(entry.id);
          break;
        case "planned":
          await plannedQuery.remove(entry.id);
          break;
        default:
          await goalsQuery.remove(entry.id);
      }
    },
    [activitiesQuery, plannedQuery, goalsQuery],
  );

  /**
   * Mark a planned session complete: create a completed activity seeded from
   * the plan, then remove the plan so the calendar shows one green entry
   * instead of both the plan and the activity.
   */
  const completePlanned = useCallback(
    async (session: PlannedSession) => {
      await activitiesQuery.create(plannedToCompleted(session));
      await plannedQuery.remove(session.id);
    },
    [activitiesQuery, plannedQuery],
  );

  // Actions handed to the detail dialog. View-switching actions move the
  // overlay to a form/logger; persisting actions call the repositories.
  const entryActions = useMemo<CalendarEntryActions>(
    () => ({
      deleteEntry,
      updateActivity: async (id, patch) => {
        await activitiesQuery.update(id, patch);
      },
      setGoalStatus: async (id, status) => {
        await goalsQuery.update(id, { status });
      },
      completePlanned,
      editPlanned: (session) => setOverlay({ kind: "editPlanned", session }),
      startPlanned: (session) => setOverlay({ kind: "startPlanned", session }),
      editGoal: (goal) => setOverlay({ kind: "editGoal", goal }),
    }),
    [deleteEntry, activitiesQuery, goalsQuery, completePlanned],
  );

  async function submitPlanned(values: PlannedSessionFormValues) {
    setBusy(true);
    try {
      if (overlay.kind === "editPlanned") {
        await plannedQuery.update(overlay.session.id, {
          date: values.date,
          time: values.time,
          sport: values.sport,
          participants: values.participants,
          plannedExercises: values.plannedExercises,
        });
      } else {
        await plannedQuery.create({
          date: values.date,
          time: values.time,
          sport: values.sport,
          participants: values.participants,
          ...(values.plannedExercises
            ? { plannedExercises: values.plannedExercises }
            : {}),
        });
      }
      closeOverlay();
    } finally {
      setBusy(false);
    }
  }

  async function submitGoal(values: CalendarGoalFormValues) {
    setBusy(true);
    try {
      if (overlay.kind === "editGoal") {
        await goalsQuery.update(overlay.goal.id, { ...values });
      } else {
        await goalsQuery.create({ ...values });
      }
      closeOverlay();
    } finally {
      setBusy(false);
    }
  }

  const loading =
    activitiesQuery.loading || plannedQuery.loading || goalsQuery.loading;
  const error =
    activitiesQuery.error ?? plannedQuery.error ?? goalsQuery.error ?? null;

  // Group every entry by its ISO date key once; cells read their bucket back.
  const buckets = useMemo(
    () => bucketByDate(buildCalendarEntries(activities, planned, goals)),
    [activities, planned, goals],
  );

  const year = anchor.getUTCFullYear();
  const month = anchor.getUTCMonth();

  const rows = useMemo<Date[][]>(
    () => (mode === "month" ? monthGrid(year, month) : [weekGrid(anchor)]),
    [mode, year, month, anchor],
  );

  const todayKey = toIsoDateKey(new Date());

  const heading =
    mode === "month"
      ? `${monthLabels[month]} ${year}`
      : weekHeading(weekGrid(anchor), monthLabels);

  function shift(step: number) {
    setAnchor((current) => {
      const next = new Date(current.getTime());
      if (mode === "month") {
        next.setUTCMonth(next.getUTCMonth() + step);
      } else {
        next.setUTCDate(next.getUTCDate() + step * 7);
      }
      return next;
    });
  }

  function goToday() {
    setAnchor(new Date(toIsoDateKey(new Date())));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-md border border-slate-700 p-0.5"
          role="group"
          aria-label={t("calendar.viewMode")}
        >
          {(["month", "week"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              className={[
                "rounded px-3 py-1 text-sm font-medium capitalize transition-colors",
                mode === value
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "text-slate-400 hover:text-slate-100",
              ].join(" ")}
            >
              {value === "month" ? t("calendar.month") : t("calendar.week")}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shift(-1)}
            aria-label={
              mode === "month"
                ? t("calendar.prevMonth")
                : t("calendar.prevWeek")
            }
            className="rounded-md border border-slate-700 px-2 py-1 text-sm text-slate-300 hover:bg-slate-800"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={goToday}
            className="rounded-md border border-slate-700 px-3 py-1 text-sm text-slate-300 hover:bg-slate-800"
          >
            {t("calendar.today")}
          </button>
          <button
            type="button"
            onClick={() => shift(1)}
            aria-label={
              mode === "month"
                ? t("calendar.nextMonth")
                : t("calendar.nextWeek")
            }
            className="rounded-md border border-slate-700 px-2 py-1 text-sm text-slate-300 hover:bg-slate-800"
          >
            ›
          </button>
        </div>
      </div>

      <h3
        className="text-lg font-semibold text-slate-100"
        data-testid="calendar-heading"
      >
        {heading}
      </h3>

      <Legend t={t} />

      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error.message}
        </p>
      )}
      {loading && (
        <p role="status" className="text-sm text-slate-400">
          {t("calendar.loading")}
        </p>
      )}

      <div
        className="grid grid-cols-7 gap-1"
        role="grid"
        aria-label={
          mode === "month"
            ? t("calendar.monthlyGrid")
            : t("calendar.weeklyGrid")
        }
      >
        {weekdayLabels.map((label) => (
          <div
            key={label}
            role="columnheader"
            className="px-1 pb-1 text-center text-xs font-medium uppercase tracking-wide text-slate-500"
          >
            {label}
          </div>
        ))}
        {rows.flat().map((date) => {
          const key = cellKey(date);
          return (
            <DayCell
              key={key}
              date={date}
              entries={buckets.get(key) ?? []}
              inCurrentMonth={mode === "week" || date.getUTCMonth() === month}
              isToday={key === todayKey}
              tall={mode === "week"}
              onSelectEntry={(entry) => setOverlay({ kind: "detail", entry })}
              onAddOnDate={(dateKey) =>
                setOverlay({ kind: "quickAdd", date: dateKey })
              }
              t={t}
            />
          );
        })}
      </div>

      {overlay.kind === "detail" && (
        <CalendarEntryDetail
          entry={overlay.entry}
          actions={entryActions}
          onClose={closeOverlay}
        />
      )}

      {overlay.kind === "quickAdd" && (
        <ModalShell
          title={`${t("calendar.quickAddTitlePrefix")}${overlay.date}`}
          onClose={closeOverlay}
        >
          <p className="mb-4 text-sm text-slate-400">
            {t("calendar.quickAddPrompt", { date: overlay.date })}
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() =>
                setOverlay({ kind: "newPlanned", date: overlay.date })
              }
              className="rounded-md bg-sky-500/90 px-3 py-2 text-sm font-semibold text-sky-950 transition-colors hover:bg-sky-400"
            >
              {t("calendar.addPlanned")}
            </button>
            <button
              type="button"
              onClick={() => setOverlay({ kind: "newGoal", date: overlay.date })}
              className="rounded-md bg-amber-500/90 px-3 py-2 text-sm font-semibold text-amber-950 transition-colors hover:bg-amber-400"
            >
              {t("calendar.addGoal")}
            </button>
          </div>
        </ModalShell>
      )}

      {(overlay.kind === "newPlanned" || overlay.kind === "editPlanned") && (
        <ModalShell
          title={
            overlay.kind === "editPlanned"
              ? t("calendar.editPlanned")
              : t("calendar.newPlanned")
          }
          onClose={closeOverlay}
          wide
        >
          <PlannedSessionForm
            initial={
              overlay.kind === "editPlanned" ? overlay.session : undefined
            }
            initialDate={overlay.kind === "newPlanned" ? overlay.date : undefined}
            submitting={busy}
            onSubmit={submitPlanned}
            onCancel={closeOverlay}
          />
        </ModalShell>
      )}

      {(overlay.kind === "newGoal" || overlay.kind === "editGoal") && (
        <ModalShell
          title={
            overlay.kind === "editGoal"
              ? t("calendar.editGoalModal")
              : t("calendar.newGoalModal")
          }
          onClose={closeOverlay}
          wide
        >
          <CalendarGoalForm
            initial={overlay.kind === "editGoal" ? overlay.goal : undefined}
            initialDate={overlay.kind === "newGoal" ? overlay.date : undefined}
            submitting={busy}
            onSubmit={submitGoal}
            onCancel={closeOverlay}
          />
        </ModalShell>
      )}

      {overlay.kind === "startPlanned" && (
        <ModalShell title={t("calendar.startTitle")} onClose={closeOverlay} wide>
          <StartFromCalendar
            planned={overlay.session}
            onSaved={async () => {
              // The logger saved a completed activity carrying sourcePlannedId;
              // remove the plan so the day shows one green completed entry.
              await plannedQuery.remove(overlay.session.id);
              closeOverlay();
            }}
            onCancel={closeOverlay}
          />
        </ModalShell>
      )}
    </div>
  );
}

/** Format a week range like "3–9 Mar 2026" from a Monday-first week. */
function weekHeading(week: Date[], monthLabels: string[]): string {
  const start = week[0];
  const end = week[week.length - 1];
  const startMonth = monthLabels[start.getUTCMonth()].slice(0, 3);
  const endMonth = monthLabels[end.getUTCMonth()].slice(0, 3);
  const startDay = start.getUTCDate();
  const endDay = end.getUTCDate();
  const year = end.getUTCFullYear();
  if (start.getUTCMonth() === end.getUTCMonth()) {
    return `${startDay}–${endDay} ${endMonth} ${year}`;
  }
  return `${startDay} ${startMonth} – ${endDay} ${endMonth} ${year}`;
}
