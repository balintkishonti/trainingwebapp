/**
 * Dashboard "Recent Activities" list: the five most recently dated completed
 * activities with their key figures (sport, date, duration or distance, RPE).
 * Reads go through {@link useActivities} (Requirement 3.3); this component is
 * read-only.
 */

import { useMemo } from "react";
import type { ActivityRecord } from "../../domain/types";
import { normalizeDateKey } from "../../domain/dates";
import { useActivities } from "../../hooks";
import { useTranslation } from "../../i18n";
import { sportLabel } from "../../i18n/sport";

/** Human-readable date, e.g. "12 Mar 2026". */
function formatDate(isoKey: string): string {
  const date = new Date(`${isoKey}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoKey;
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** The primary measure line for an activity (distance for runs, else time). */
function measure(activity: ActivityRecord): string {
  if (activity.payload.kind === "running") {
    return `${activity.payload.distanceKm} km · ${activity.durationMin} min`;
  }
  return `${activity.durationMin} min`;
}

/** Panel listing the five most recent completed activities. */
export function RecentActivities() {
  const { t } = useTranslation();
  const { data, loading, error } = useActivities();

  const recent = useMemo(() => {
    return [...(data ?? [])]
      .sort((a, b) => {
        const ak = normalizeDateKey(a.date);
        const bk = normalizeDateKey(b.date);
        if (ak !== bk) return ak < bk ? 1 : -1; // newest first
        // Break date ties by creation time so order is stable.
        return a.createdAt < b.createdAt ? 1 : -1;
      })
      .slice(0, 5);
  }, [data]);

  return (
    <section aria-labelledby="recent-activities-heading" className="space-y-3">
      <div>
        <h3
          id="recent-activities-heading"
          className="text-lg font-semibold text-slate-100"
        >
          {t("dash.recent.title")}
        </h3>
        <p className="text-sm text-slate-400">{t("dash.recent.subtitle")}</p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md bg-rose-500/10 px-3 py-2 text-sm text-rose-300"
        >
          {t("dash.recent.loadError")}
          {error.message}
        </p>
      )}

      {loading && !data ? (
        <p className="text-sm text-slate-400">{t("dash.recent.loading")}</p>
      ) : recent.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-700 px-3 py-6 text-center text-sm text-slate-400">
          {t("dash.recent.empty")}
        </p>
      ) : (
        <ul className="space-y-2">
          {recent.map((activity) => (
            <li
              key={activity.id}
              data-testid="recent-activity"
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/60 p-3"
            >
              <div className="min-w-0">
                <p className="font-medium text-slate-100">
                  {sportLabel(t, activity.sport)}
                  {activity.templateName ? ` · ${activity.templateName}` : ""}
                </p>
                <p className="mt-0.5 text-sm text-slate-400">
                  {formatDate(normalizeDateKey(activity.date))} · {measure(activity)}
                </p>
              </div>
              <span className="shrink-0 text-sm tabular-nums text-slate-300">
                {t("dash.recent.rpe")}{" "}
                {activity.rpe === null ? "—" : activity.rpe}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
