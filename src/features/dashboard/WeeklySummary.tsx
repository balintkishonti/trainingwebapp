/**
 * Dashboard weekly summary (Requirement 5.4).
 *
 * Displays totals for the current ISO Week: total sport hours, total distance
 * run in kilometres, total completed session count, and total Session RPE Load.
 * All figures come from the {@link weeklySummary} domain aggregation applied to
 * the week identified by {@link isoWeekOf} for the current date.
 *
 * Reads go through the {@link useActivities} data-access hook, which talks only
 * to the {@link IActivityRepository} interface — this component never touches
 * Dexie (Requirement 3.3). It is self-contained so it can sit on the dashboard
 * alongside the weekly planner without sharing scaffolding.
 */

import { useMemo } from "react";
import { useActivities } from "../../hooks";
import { weeklySummary } from "../../domain/aggregations";
import { isoWeekOf } from "../../domain/dates";

/** A single labelled metric tile. */
function Metric({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p
        aria-label={label}
        className="mt-1 text-2xl font-semibold tabular-nums text-slate-100"
      >
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-slate-400">{unit}</span>}
      </p>
    </div>
  );
}

/** Panel showing this week's training totals. */
export function WeeklySummary({ now = new Date() }: { now?: Date } = {}) {
  const { data, loading, error } = useActivities();

  const week = useMemo(() => isoWeekOf(now), [now]);
  const summary = useMemo(
    () => weeklySummary(data ?? [], week),
    [data, week],
  );

  return (
    <section aria-labelledby="weekly-summary-heading" className="space-y-3">
      <div>
        <h3
          id="weekly-summary-heading"
          className="text-lg font-semibold text-slate-100"
        >
          This Week
        </h3>
        <p className="text-sm text-slate-400">
          Totals for ISO week {week.year}-W{String(week.week).padStart(2, "0")}.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md bg-rose-500/10 px-3 py-2 text-sm text-rose-300"
        >
          Could not load activities: {error.message}
        </p>
      )}

      {loading && !data ? (
        <p className="text-sm text-slate-400">Loading summary…</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric label="Sport hours" value={summary.sportHours.toFixed(1)} unit="h" />
          <Metric label="Distance run" value={summary.distanceKm.toFixed(1)} unit="km" />
          <Metric label="Sessions" value={String(summary.sessionCount)} />
          <Metric label="RPE load" value={String(Math.round(summary.rpeLoad))} />
        </div>
      )}
    </section>
  );
}
