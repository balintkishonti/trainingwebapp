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
import {
  bucketByDate,
  monthGrid,
  toIsoDateKey,
  weekGrid,
} from "../../domain/dates";
import { useActivities, useGoals, usePlannedSessions } from "../../hooks";
import {
  buildCalendarEntries,
  cellKey,
  type CalendarEntry,
} from "./calendarItems";
import { ENTRY_KIND_ORDER, ENTRY_STYLES } from "./entryStyles";
import { CalendarEntryDetail } from "./CalendarEntryDetail";

/** Which grid is on screen. */
type ViewMode = "month" | "week";

/** Weekday headers, Monday-first to match the grid. */
const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * A single calendar entry rendered as a clickable coloured badge. Clicking it
 * opens the detail dialog for its source record.
 */
function EntryBadge({
  entry,
  onSelect,
}: {
  entry: CalendarEntry;
  onSelect(entry: CalendarEntry): void;
}) {
  const style = ENTRY_STYLES[entry.kind];
  return (
    <button
      type="button"
      onClick={() => onSelect(entry)}
      data-testid={`entry-${entry.kind}`}
      data-entry-id={entry.id}
      title={`${style.legendLabel}: ${entry.label}`}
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
function Legend() {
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
            {style.legendLabel}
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
}

/** One day cell: its day number and the entries falling on it. */
function DayCell({
  date,
  entries,
  inCurrentMonth,
  isToday,
  tall,
  onSelectEntry,
}: DayCellProps) {
  return (
    <div
      data-testid="day-cell"
      data-date={cellKey(date)}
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
          />
        ))}
      </div>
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
  const [mode, setMode] = useState<ViewMode>("month");
  const [anchor, setAnchor] = useState<Date>(
    () => new Date(toIsoDateKey(initialDate ?? new Date())),
  );

  const [selected, setSelected] = useState<CalendarEntry | null>(null);

  const activitiesQuery = useActivities();
  const plannedQuery = usePlannedSessions();
  const goalsQuery = useGoals();

  const activities = activitiesQuery.data ?? [];
  const planned = plannedQuery.data ?? [];
  const goals = goalsQuery.data ?? [];

  // Route a delete to the repository that owns the entry's record, then close.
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
      ? `${MONTH_LABELS[month]} ${year}`
      : weekHeading(weekGrid(anchor));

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
          aria-label="Calendar view mode"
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
              {value}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shift(-1)}
            aria-label={mode === "month" ? "Previous month" : "Previous week"}
            className="rounded-md border border-slate-700 px-2 py-1 text-sm text-slate-300 hover:bg-slate-800"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={goToday}
            className="rounded-md border border-slate-700 px-3 py-1 text-sm text-slate-300 hover:bg-slate-800"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => shift(1)}
            aria-label={mode === "month" ? "Next month" : "Next week"}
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

      <Legend />

      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error.message}
        </p>
      )}
      {loading && (
        <p role="status" className="text-sm text-slate-400">
          Loading calendar…
        </p>
      )}

      <div
        className="grid grid-cols-7 gap-1"
        role="grid"
        aria-label={mode === "month" ? "Monthly calendar" : "Weekly calendar"}
      >
        {WEEKDAY_LABELS.map((label) => (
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
              onSelectEntry={setSelected}
            />
          );
        })}
      </div>

      {selected && (
        <CalendarEntryDetail
          entry={selected}
          onClose={() => setSelected(null)}
          onDelete={deleteEntry}
        />
      )}
    </div>
  );
}

/** Format a week range like "3–9 Mar 2026" from a Monday-first week. */
function weekHeading(week: Date[]): string {
  const start = week[0];
  const end = week[week.length - 1];
  const startMonth = MONTH_LABELS[start.getUTCMonth()].slice(0, 3);
  const endMonth = MONTH_LABELS[end.getUTCMonth()].slice(0, 3);
  const startDay = start.getUTCDate();
  const endDay = end.getUTCDate();
  const year = end.getUTCFullYear();
  if (start.getUTCMonth() === end.getUTCMonth()) {
    return `${startDay}–${endDay} ${endMonth} ${year}`;
  }
  return `${startDay} ${startMonth} – ${endDay} ${endMonth} ${year}`;
}
