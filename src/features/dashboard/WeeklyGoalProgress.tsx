/**
 * Compact, read-only weekly-goal progress for the dashboard.
 *
 * Shows one slim progress bar per sport that has a target this ISO week, each
 * labelled "completed / target done". Editing targets lives behind the
 * "Edit weekly goals" button, which the parent wires to a modal, so the
 * dashboard stays free of input fields. Completed counts come from the pure
 * {@link countCompletedBySport}; reads go through {@link useWeeklyGoals} and
 * {@link useActivities} (Requirement 3.3).
 */

import { useMemo } from "react";
import { formatIsoWeek, isoWeekOf } from "../../domain/dates";
import { countCompletedBySport, weeklyProgress } from "../../domain/weeklyProgress";
import { useActivities, useWeeklyGoals } from "../../hooks";
import { useTranslation } from "../../i18n";
import { sportLabel } from "../../i18n/sport";

export interface WeeklyGoalProgressProps {
  /** Reference date whose ISO week is shown; defaults to now. */
  now?: Date;
  /** Open the weekly-goal editor (wired by the parent to a modal). */
  onEdit(): void;
}

/** Read-only progress bars for this week's per-sport targets. */
export function WeeklyGoalProgress({ now = new Date(), onEdit }: WeeklyGoalProgressProps) {
  const { t } = useTranslation();
  const isoWeek = useMemo(() => isoWeekOf(now), [now]);
  const isoWeekKey = useMemo(() => formatIsoWeek(isoWeek), [isoWeek]);

  const goals = useWeeklyGoals({ isoWeek: isoWeekKey });
  const activities = useActivities();

  const targetsBySport = goals.data?.[0]?.targetsBySport ?? {};
  const activityRecords = activities.data ?? [];

  const rows = useMemo(() => {
    return Object.keys(targetsBySport)
      .sort((a, b) => sportLabel(t, a).localeCompare(sportLabel(t, b)))
      .map((sport) => {
        const target = targetsBySport[sport] ?? 0;
        const completed = countCompletedBySport(activityRecords, isoWeek, sport);
        const { met } = weeklyProgress(completed, target);
        const pct = target > 0 ? Math.min(100, (completed / target) * 100) : 0;
        return { sport, target, completed, met, pct };
      });
  }, [targetsBySport, activityRecords, isoWeek, t]);

  return (
    <section aria-label={t("dash.goals.title")} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          {t("dash.goals.title")}
        </h4>
        <button
          type="button"
          onClick={onEdit}
          className="rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100"
        >
          {t("dash.goals.edit")}
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">{t("dash.goals.empty")}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.sport} data-testid={`goal-progress-${row.sport}`} className="space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-200">
                  {sportLabel(t, row.sport)}
                </span>
                <span
                  className="tabular-nums text-slate-400"
                  aria-label={`${sportLabel(t, row.sport)} progress`}
                >
                  {row.completed} / {row.target}
                  {t("dash.goals.progressSuffix")}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={[
                    "h-full rounded-full transition-[width]",
                    row.met ? "bg-emerald-500" : "bg-sky-500",
                  ].join(" ")}
                  style={{ width: `${row.pct}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
