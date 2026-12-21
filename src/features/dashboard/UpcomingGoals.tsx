/**
 * Dashboard upcoming-goals list (Requirements 5.1–5.3).
 *
 * Shows the user's not-yet-completed Calendar Goals ordered by non-decreasing
 * target date (Requirement 5.1, via the {@link upcomingGoals} domain selector),
 * each with a whole-day countdown (Requirement 5.2, via {@link goalCountdownDays})
 * and its Status. Goals whose target date has passed while still not Completed
 * are flagged overdue (Requirement 5.3, via {@link isOverdue}).
 *
 * Reads go through the {@link useGoals} data-access hook, which talks only to
 * the {@link IGoalRepository} interface — this component never touches Dexie
 * (Requirement 3.3). It is self-contained so it can be dropped into the
 * dashboard page alongside the weekly planner without sharing scaffolding.
 */

import { useMemo } from "react";
import type { CalendarGoal } from "../../domain/types";
import { useGoals } from "../../hooks";
import { upcomingGoals } from "../../domain/upcomingGoals";
import { goalCountdownDays, isOverdue } from "../../domain/goalCountdown";
import { useTranslation } from "../../i18n";
import type { TranslateFn } from "../../i18n";
import { sportLabel } from "../../i18n/sport";

/** Human-readable label for a goal status. */
function statusLabel(t: TranslateFn, status: CalendarGoal["status"]): string {
  return status === "completed" ? t("status.completed") : t("status.in_progress");
}

/**
 * Describe a whole-day countdown in plain words.
 *
 * @param days - Whole-day difference from now to the target (negative = past).
 * @returns A short phrase such as "in 3 days", "today", or "2 days ago".
 */
function countdownLabel(t: TranslateFn, days: number): string {
  if (days === 0) return t("dash.upcoming.today");
  if (days === 1) return t("dash.upcoming.in1Day");
  if (days > 1) return t("dash.upcoming.inDays", { n: days });
  const overdueBy = Math.abs(days);
  return overdueBy === 1
    ? t("dash.upcoming.dayAgo")
    : t("dash.upcoming.daysAgo", { n: overdueBy });
}

/** Panel listing upcoming calendar goals with countdowns and overdue flags. */
export function UpcomingGoals({ now = new Date() }: { now?: Date } = {}) {
  const { t } = useTranslation();
  const { data, loading, error } = useGoals();

  // Only surface goals that are still open, ordered by target date (5.1).
  const goals = useMemo(() => {
    const open = (data ?? []).filter((goal) => goal.status !== "completed");
    return upcomingGoals(open);
  }, [data]);

  return (
    <section aria-labelledby="upcoming-goals-heading" className="space-y-3">
      <div>
        <h3
          id="upcoming-goals-heading"
          className="text-lg font-semibold text-slate-100"
        >
          {t("dash.upcoming.title")}
        </h3>
        <p className="text-sm text-slate-400">{t("dash.upcoming.subtitle")}</p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md bg-rose-500/10 px-3 py-2 text-sm text-rose-300"
        >
          {t("dash.upcoming.loadError")}
          {error.message}
        </p>
      )}

      {loading && !data ? (
        <p className="text-sm text-slate-400">{t("dash.upcoming.loading")}</p>
      ) : goals.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-700 px-3 py-6 text-center text-sm text-slate-400">
          {t("dash.upcoming.empty")}
        </p>
      ) : (
        <ul className="space-y-2">
          {goals.map((goal) => {
            const days = goalCountdownDays(goal.targetDate, now);
            const overdue = isOverdue(goal, now);
            return (
              <li
                key={goal.id}
                className="rounded-lg border border-slate-800 bg-slate-900/60 p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-slate-100">{goal.title}</p>
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-300">
                        {statusLabel(t, goal.status)}
                      </span>
                      {overdue && (
                        <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-xs font-medium text-rose-300">
                          {t("status.overdue")}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-slate-400">
                      {sportLabel(t, goal.sport)} · {t("goal.dueLabel")}{" "}
                      {goal.targetDate}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={[
                        "text-sm font-semibold tabular-nums",
                        overdue ? "text-rose-300" : "text-slate-200",
                      ].join(" ")}
                    >
                      {days}{" "}
                      {Math.abs(days) === 1
                        ? t("dash.upcoming.day")
                        : t("dash.upcoming.days")}
                    </p>
                    <p className="text-xs text-slate-500">
                      {countdownLabel(t, days)}
                    </p>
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
